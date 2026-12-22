import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import type { RechargeRequest } from '../../src/domain/entities/hotV3';
import { LedgerCheckoutError } from '../../src/infrastructure/persistence/ledgerStore';
import { generateToken } from '../../src/modules/auth/service';
import { RechargeRecoveryWorker } from '../../src/modules/recharges/recoveryWorker';
import { createDatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';
import { startTempPostgres } from '../helpers/tempPostgres';

for (const driver of ['json', 'postgres'] as const) {
  test(`CP14 [${driver}] wallet claim, order and debit have one commit boundary`, async t => {
    const pg = driver === 'postgres' ? await startTempPostgres('hot_atomic_retry') : undefined;
    assert.ok(driver === 'json' || pg);
    const root = await mkdtemp(join(tmpdir(), 'hot-cp14-'));
    // Close listeners and drain any queued audit writes before removing the database.
    const servers: Awaited<ReturnType<typeof startHttp>>[] = [];
    t.after(async () => {
      try { await Promise.all(servers.map(server => server.close())); }
      finally {
        await pg?.close();
        await rm(root, { recursive: true, force: true });
      }
    });
    const secret = 'synthetic-cp14-test-signing-secret';
    const config = readConfig({
      NODE_ENV: 'test', STORE_DRIVER: driver, LEDGER_PATH: join(root, 'ledger.json'),
      DATABASE_URL: pg?.url, JWT_SECRET: secret, HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/'
    });
    const db = createDatabaseService(config);
    const peer = createDatabaseService(config);
    let calls = 0;
    const gateway = {
      getAuthStatus: () => ({ mode: 'LIVE_HOT_V3' }),
      getProducts: async () => [{ productId: 100, currency: 'USD', accountTypeId: 3, name: 'Fixture' }],
      recharge: async (req: RechargeRequest) => {
        calls++;
        return { ...req, reference: req.agentReference, status: 'SUCCESS', timestamp: new Date().toISOString(), message: 'Fixture' };
      },
      checkTransaction: async () => undefined
    } as any;
    const a = await startHttp(createApp({ config, database: db, gateway }));
    servers.push(a);
    const b = await startHttp(createApp({ config, database: peer, gateway }));
    servers.push(b);
    const user = await db.registerUser('Synthetic', '0770001401', 'cp14@example.invalid', '246810');
    config.liveOperatorUsers.add(user.id);
    const auth = { Authorization: 'Bearer ' + generateToken(user.id, secret, 900) };
    const submit = (ref: string, http = a, amount = 2) => http.request('/api/v3/recharge', {
      productId: 100, agentReference: ref, target: user.phone, amount, currency: 'USD', paymentMethod: 'Wallet'
    }, auth);
    const delta = async () => (await peer.getUserById(user.id))!.walletBalanceUsd - user.walletBalanceUsd;
    const debit = db.debitWalletAndCreateOrder.bind(db);

    await t.test('unavailable before debit leaves no orphan, including when cleanup is unavailable', async () => {
      const ref = 'CP14-PRESSURE';
      let releases = 0;
      const release = db.releaseIdempotency.bind(db);
      db.releaseIdempotency = async () => { releases++; throw new LedgerCheckoutError(); };
      db.debitWalletAndCreateOrder = async () => { throw new LedgerCheckoutError(); };
      try {
        const first = await submit(ref);
        assert.equal(first.status, 503);
        assert.equal(first.data.phase, 'PRE_DISPATCH');
        assert.equal(first.data.code, 'LEDGER_BUSY');
        assert.equal(first.data.retryable, true);
      } finally {
        db.debitWalletAndCreateOrder = debit;
        db.releaseIdempotency = release;
      }
      assert.equal(releases, 0);
      assert.equal(await peer.hasIdempotencyKey('recharge:' + ref), false);
      assert.ok(!await peer.getPaymentOrder(ref));
      assert.equal(calls, 0);
      assert.equal(await delta(), 0);
      const burst = await Promise.all(Array.from({ length: 12 }, (_, i) => submit(ref, i % 2 ? a : b)));
      assert.ok(burst.every(r => r.status === 409 || (r.status === 200 && r.data.recharge.status === 'SUCCESS')));
      assert.equal(burst.filter(r => r.status === 200 && !r.data.idempotent).length, 1);
      assert.equal((await submit(ref, b)).data.idempotent, true);
      assert.equal((await submit(ref, a, 3)).status, 409);
      assert.equal(calls, 1);
      assert.equal(await delta(), -2);
      assert.equal((await peer.getPaymentOrder(ref))?.status, 'DELIVERED');
    });

    await t.test('a competing claim won after the replay lookup rolls back the losing debit', async () => {
      const ref = 'CP14-RACE';
      const before = await delta();
      const count = calls;
      db.debitWalletAndCreateOrder = async args => {
        await peer.claimIdempotency('recharge:' + ref, user.id, 'competing', Date.now(), 60_000);
        return debit(args);
      };
      try {
        assert.equal((await submit(ref)).status, 409);
      } finally {
        db.debitWalletAndCreateOrder = debit;
      }
      assert.equal((await db.store.lookupIdempotency('recharge:' + ref))?.hash, 'competing');
      assert.ok(!await peer.getPaymentOrder(ref));
      assert.equal(await delta(), before);
      assert.equal(calls, count);
    });

    await t.test('lost commit acknowledgement retains the hold until recovery refunds exactly once', async () => {
      const ref = 'CP14-ACK';
      const before = await delta();
      const count = calls;
      db.debitWalletAndCreateOrder = async args => {
        assert.equal((await debit(args)).kind, 'created');
        throw new Error('Simulated lost COMMIT acknowledgement');
      };
      try {
        assert.equal((await submit(ref)).status, 500);
      } finally {
        db.debitWalletAndCreateOrder = debit;
      }
      assert.equal(await peer.hasIdempotencyKey('recharge:' + ref), true);
      assert.equal((await peer.getPaymentOrder(ref))?.status, 'WALLET_DEBITED');
      assert.equal(await delta(), before - 2);
      assert.equal((await submit(ref, b)).status, 409);
      const worker = new RechargeRecoveryWorker(peer, gateway, { config, requiredWebhookSignature: true });
      const later = new Date(Date.now() + 180_000).toISOString();
      assert.equal((await worker.runCycle(later)).refunded, 1);
      assert.equal((await worker.runCycle(later)).refunded, 0);
      assert.equal((await db.getPaymentOrder(ref))?.status, 'REFUNDED');
      const replay = await submit(ref);
      assert.equal(replay.status, 200);
      assert.equal(replay.data.idempotent, true);
      assert.equal(replay.data.recharge.status, 'FAILED');
      assert.equal(await delta(), before);
      assert.equal(calls, count);
    });

    await t.test('provider acceptance followed by unavailable settlement recovers without redispatch', async () => {
      const ref = 'CP14-SETTLE';
      const before = await delta();
      const count = calls;
      const commit = db.commitIdempotency.bind(db);
      db.commitIdempotency = async () => { throw new LedgerCheckoutError(); };
      try {
        const uncertain = await submit(ref);
        assert.equal(uncertain.status, 503);
        assert.notEqual(uncertain.data.phase, 'PRE_DISPATCH');
        assert.notEqual(uncertain.data.retryable, true);
      } finally {
        db.commitIdempotency = commit;
      }
      assert.equal((await peer.getPaymentOrder(ref))?.status, 'FULFILLMENT_PENDING');
      assert.equal((await submit(ref, b)).status, 409);
      const worker = new RechargeRecoveryWorker(peer, gateway, { config, requiredWebhookSignature: true });
      const later = new Date(Date.now() + 180_000).toISOString();
      await worker.runCycle(later);
      assert.equal(await delta(), before - 2);
      assert.equal((await db.getPaymentOrder(ref))?.status, 'FULFILLMENT_PENDING');
      gateway.checkTransaction = async (id: string) => id === ref ? {
        reference: ref, agentReference: ref, status: 'SUCCESS', amount: 2, currency: 'USD',
        target: user.phone, timestamp: later, message: 'Accepted'
      } : undefined;
      assert.equal((await worker.runCycle(later)).settled, 1);
      assert.equal((await worker.runCycle(later)).settled, 0);
      const replay = await submit(ref);
      assert.equal(replay.status, 200);
      assert.equal(replay.data.idempotent, true);
      assert.equal(replay.data.recharge.status, 'SUCCESS');
      assert.equal((await db.getPaymentOrder(ref))?.status, 'DELIVERED');
      assert.equal(await delta(), before - 2);
      assert.equal(calls, count + 1);
    });
  });
}

test('CP14 a damaged JSON ledger cannot be replaced with seeded balances', async t => {
  const root = await mkdtemp(join(tmpdir(), 'hot-cp14-corrupt-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, 'ledger.json');
  const broken = '{"users":[';
  await writeFile(file, broken);
  const db = createDatabaseService(readConfig({ NODE_ENV: 'test', STORE_DRIVER: 'json', LEDGER_PATH: file }));
  t.after(() => db.store.close());
  await assert.rejects(db.getUserById('missing'), SyntaxError);
  assert.equal(await readFile(file, 'utf8'), broken);
  await writeFile(file, '{}');
  await assert.rejects(db.getUserById('missing'), /Missing JSON ledger/);
  assert.equal(await readFile(file, 'utf8'), '{}');
});

test('CP14 JSON groups adjacent debits, respects peer reads and publishes nothing on a failed write', async t => {
  const root = await mkdtemp(join(tmpdir(), 'hot-cp14-group-'));
  const file = join(root, 'ledger.json');
  const config = readConfig({ NODE_ENV: 'test', STORE_DRIVER: 'json', LEDGER_PATH: file });
  const db = createDatabaseService(config);
  const peer = createDatabaseService(config);
  t.after(async () => {
    await Promise.all([db.store.close(), peer.store.close()]);
    await rm(root, { recursive: true, force: true });
  });
  const user = await db.registerUser('Batch', '0770001402', 'group@example.invalid', '123456');
  const now = new Date().toISOString();
  const debit = (ref: string) => db.debitWalletAndCreateOrder({
    claim: { key: 'recharge:' + ref, owner: user.id, hash: ref, expiresAt: Date.now() + 60_000 },
    order: { orderId: 'ORD-' + ref, agentReference: ref, userId: user.id, purpose: 'recharge',
      paymentMethod: 'Wallet', productId: 100, target: user.phone, amount: 1, currency: 'USD',
      accountTypeId: 3, status: 'WALLET_DEBITED', rechargeReference: ref, walletDebited: true,
      walletRefunded: false, createdAt: now, updatedAt: now }
  });
  const store = db.store as unknown as { persist(state: unknown): Promise<void> };
  const persist = store.persist.bind(store);
  let writes = 0;
  store.persist = async snapshot => { writes++; await persist(snapshot); };
  const [a, b, dup, view, c] = await Promise.all([
    debit('ONE'), debit('TWO'), debit('ONE'), peer.getUserById(user.id), debit('THREE')
  ]);
  assert.deepEqual([a.kind, b.kind, dup.kind, c.kind], ['created', 'created', 'duplicate_reference', 'created']);
  assert.equal(view!.walletBalanceUsd, user.walletBalanceUsd - 2);
  assert.equal(writes, 2);
  const previous = await readFile(file, 'utf8');
  store.persist = async () => { throw new Error('Simulated disk error'); };
  const failed = await Promise.allSettled([debit('FOUR'), debit('FIVE')]);
  assert.ok(failed.every(x => x.status === 'rejected'));
  assert.equal(await readFile(file, 'utf8'), previous);
  assert.equal((await db.getUserById(user.id))!.walletBalanceUsd, user.walletBalanceUsd - 3);
  assert.equal(await peer.hasIdempotencyKey('recharge:FOUR'), false);
  assert.ok(!await db.getPaymentOrder('FIVE'));
  store.persist = persist;
  assert.equal((await debit('FOUR')).kind, 'created');
  assert.equal((await peer.getUserById(user.id))!.walletBalanceUsd, user.walletBalanceUsd - 4);
});
