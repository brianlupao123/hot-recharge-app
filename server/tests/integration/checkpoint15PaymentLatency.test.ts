import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readConfig } from '../../src/config';
import type { DbProviderEvent, DbTransaction } from '../../src/domain/entities/ledger';
import { createDatabaseService } from '../../src/services/database';
import { startTempPostgres } from '../helpers/tempPostgres';

for (const driver of ['json', 'postgres'] as const) {
  test(`CP15 [${driver}] ordered payment writes and recovery`, async t => {
    const pg = driver === 'postgres' ? await startTempPostgres('hot_cp15') : undefined;
    assert.ok(driver === 'json' || pg);
    const root = await mkdtemp(join(tmpdir(), 'hot-cp15-'));
    const file = join(root, 'ledger.json');
    const config = readConfig({ STORE_DRIVER: driver, DATABASE_URL: pg?.url, LEDGER_PATH: file,
      PG_PREPARED_LEDGER_QUERIES: 'true', NODE_ENV: 'test', JWT_SECRET: 'cp15-synthetic-fixture',
      HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/' });
    const db = createDatabaseService(config);
    const peer = createDatabaseService(config);
    const inspector = pg && new (require('pg').Client)({ connectionString: pg.url });
    t.after(async () => {
      try { await Promise.all([db.store.close(), peer.store.close(), inspector?.end()]); }
      finally {
        await pg?.close();
        await rm(root, { recursive: true, force: true });
      }
    });
    await inspector?.connect();
    const now = new Date().toISOString();
    const expiry = Date.now() + 3_600_000;
    const user = await db.registerUser('CP15 Local', '0770001501', 'local15@example.invalid', '123456');
    const owner = user.id;
    const debit = (ref: string, amount = 1, store = db) => store.debitWalletAndCreateOrder({
      checkNotPaused: true,
      claim: { key: 'recharge:' + ref, hash: ref, owner, expiresAt: expiry },
      order: { orderId: 'ORD-' + ref, agentReference: ref, userId: owner, purpose: 'recharge', paymentMethod: 'Wallet',
        productId: 100, target: user.phone, amount, currency: 'USD', accountTypeId: 3,
        status: 'WALLET_DEBITED', walletDebited: true, walletRefunded: false, createdAt: now, updatedAt: now }
    });
    const settle = (ref: string, amount = 1) => {
      const tx: DbTransaction = { id: 'TXN-' + ref, userId: owner, agentReference: ref, reference: ref,
        productId: 100, productName: 'Synthetic', amount, currency: 'USD', target: user.phone,
        receiptNumber: ref, status: 'SUCCESS', vatRate: 0, vatAmount: 0, message: 'Delivered',
        accountTypeId: 3, timestamp: now, paymentRail: 'Wallet' };
      return db.commitIdempotency('recharge:' + ref, owner, ref, expiry, { success: true, recharge: tx },
        { transaction: tx, orderStatusUpdate: { orderId: 'ORD-' + ref, status: 'DELIVERED' } });
    };
    const balance = async () => (await peer.getUserById(owner))!.walletBalanceUsd;
    const arm = (ref: string) => db.transitionOrderToDispatching('ORD-' + ref, now);

    await t.test('cross-currency writes preserve all balance mirrors and prohibit overspending', async () => {
      const start = (await db.getUserById(owner))!;
      assert.ok(start.walletBalanceUsd > 0);
      const outcomes = await Promise.all(Array.from({ length: 12 }, (_, i) =>
        i % 2 ? peer.depositUserBalance(owner, 0.25, 'ZiG') : debit('RACE-' + i, start.walletBalanceUsd)));
      assert.equal(outcomes.filter(o => o === true).length, 6);
      assert.equal(outcomes.filter(o => typeof o === 'object' && o.kind === 'created').length, 1);
      assert.equal(outcomes.filter(o => typeof o === 'object' && o.kind === 'insufficient_funds').length, 5);
      const persisted = inspector
        ? (await inspector.query('SELECT data FROM hot_ledger.users WHERE id = $1', [owner])).rows[0].data
        : JSON.parse(await readFile(file, 'utf8')).users.find((u: any) => u.id === owner);
      assert.equal(persisted.walletBalanceUsd, 0);
      assert.equal(persisted.walletBalanceZig, start.walletBalanceZig + 1.5);
      assert.deepEqual(persisted.stockBalances, [start.walletBalanceZig + 1.5, 0, 0, 0]);
      assert.equal(await balance(), 0);
      assert.ok(await db.depositUserBalance(owner, start.walletBalanceUsd, 'USD'));
    });

    await t.test('unaligned receipt or missing dispatch cannot settle a debit', async () => {
      const ref = 'CP15-RECEIPT';
      const before = await balance();
      assert.equal((await debit(ref)).kind, 'created');
      await assert.rejects(settle(ref), /reconciliation/);
      assert.equal(await arm(ref), true);
      await assert.rejects(settle(ref, 2), /reconciliation/);
      assert.ok(!await db.getTransactionByReference(ref));
      assert.equal((await db.getPaymentOrder(ref))?.status, 'FULFILLMENT_PENDING');
      assert.equal((await settle(ref)).success, true);
      assert.equal((await settle(ref)).idempotent, true);
      assert.equal((await peer.getPaymentOrder(ref))?.status, 'DELIVERED');
      assert.equal(await balance(), before - 1);
    });

    await t.test('a late success after refund cannot replace the final order or create a success receipt', async () => {
      const ref = 'CP15-REFUND';
      const before = await balance();
      assert.equal((await debit(ref)).kind, 'created');
      assert.ok(await arm(ref));
      const result = await peer.finalizeOrderRecovery({ orderId: 'ORD-' + ref, agentReference: ref,
        outcome: 'FAILED', nowIso: now, reason: 'Simulated decline' });
      assert.equal(result.refunded, true);
      await assert.rejects(settle(ref), /reconciliation/);
      assert.equal((await peer.getPaymentOrder(ref))?.status, 'REFUNDED');
      assert.notEqual((await peer.getTransactionByReference(ref))?.status, 'SUCCESS');
      assert.equal(await balance(), before);
      assert.ok((await peer.store.listRecoveryExceptions()).some(e => e.agentReference === ref &&
        e.category === 'PROVIDER_EVENT_MANUAL_REVIEW' && !e.resolved));
    });

    await t.test('empty callback sweeps skip persistence and a due reservation expires once with its order', async () => {
      const at = new Date(Date.parse(now) + 60_000).toISOString();
      const ref = 'CP15-EXPIRE';
      await db.store.upsertReservation({ reference: ref, productId: 100, target: user.phone, amount: 1,
        currency: 'USD', reservedAt: now, expiresAt: at, status: 'RESERVED' });
      await db.store.upsertPaymentOrder({ orderId: 'ORD-' + ref, agentReference: ref, userId: owner,
        purpose: 'recharge_settlement', paymentMethod: 'EcoCash', amount: 1, currency: 'USD', accountTypeId: 3,
        status: 'COLLECTION_PENDING', rechargeReference: ref, walletDebited: false, walletRefunded: false,
        createdAt: now, updatedAt: now });
      const store = db.store as unknown as { persist(state: unknown): Promise<void> };
      const original = store.persist;
      let writes = 0;
      if (!inspector) store.persist = async state => { writes++; await original.call(store, state); };
      try {
        const before = new Date(Date.parse(at) - 1).toISOString();
        assert.equal(await db.expireStaleReservations(before), 0);
        assert.equal(writes, 0);
        assert.equal((await peer.store.getReservation(ref))?.status, 'RESERVED');
        assert.equal((await peer.getPaymentOrder(ref))?.status, 'COLLECTION_PENDING');
        const counts = await Promise.all([db.expireStaleReservations(at), peer.expireStaleReservations(at)]);
        assert.deepEqual(counts.sort(), [0, 1]);
        const afterExpiry = writes;
        assert.equal(await db.expireStaleReservations(at), 0);
        assert.equal(writes, afterExpiry);
        assert.equal((await db.store.getReservation(ref))?.status, 'EXPIRED');
        const expired = await peer.getPaymentOrder(ref);
        assert.equal(expired?.status, 'EXPIRED');
        assert.equal(expired?.updatedAt, at);
      } finally { if (!inspector) store.persist = original; }
    });

    await t.test('a stale deposit lease cannot disturb another credit or credit the wallet twice', async () => {
      const before = await balance();
      const at = new Date().toISOString();
      const claim = (key: string) => db.store.claimProviderEvent({ eventKey: key, provider: 'ecocash',
        providerReference: key, userId: owner, amount: 1, currency: 'USD', receivedAt: at,
        outcome: 'COMPLETED' }, 'lease-' + key, 60_000, at);
      const deposit = (key: string, lease = 'lease-' + key) => db.store.completeProviderEventWithEffects({
        eventKey: key, claimId: lease, userId: owner, amount: 1, currency: 'USD', purpose: 'deposit',
        nowIso: at, balanceAdjustment: { userId: owner, currency: 'USD', delta: 1, accountTypeId: 3 }
      });
      await Promise.all([claim('cp15-a'), claim('cp15-b')]);
      const [first, stale] = await Promise.allSettled([deposit('cp15-a'), deposit('cp15-b', 'stale')]);
      assert.equal(first.status, 'fulfilled');
      assert.equal(stale.status, 'rejected');
      assert.equal(await balance(), before + 1);
      await assert.rejects(deposit('cp15-a'), /expired or superseded/);
      assert.ok((await deposit('cp15-b')).applied);
      assert.equal(await balance(), before + 2);
    });

    if (inspector) {
      await t.test('failure of the final receipt write rolls back the entire SQL statement', async () => {
        const ref = 'CP15-FAIL';
        const before = await balance();
        assert.equal((await debit(ref)).kind, 'created');
        assert.ok(await arm(ref));
        await inspector.query(`ALTER TABLE hot_ledger.idempotency ADD CONSTRAINT cp15_injected
          CHECK (key <> 'recharge:CP15-FAIL' OR NOT (data ? 'response'))`);
        try {
          await assert.rejects(settle(ref), /cp15_injected/);
          assert.ok(!await peer.getTransactionByReference(ref));
          assert.equal((await peer.getPaymentOrder(ref))?.status, 'FULFILLMENT_PENDING');
          assert.equal((await peer.store.lookupIdempotency('recharge:' + ref))?.response, undefined);
        } finally { await inspector.query('ALTER TABLE hot_ledger.idempotency DROP CONSTRAINT cp15_injected'); }
        assert.equal((await settle(ref)).success, true);
        assert.equal(await balance(), before - 1);
      });

      await t.test('two pools charge each quota once including duplicate buckets and window boundaries', async () => {
        const at = Date.now();
        const buckets = ['global:user:cp15', 'recharge:user:cp15', 'recharge:user:cp15-peer'];
        const results = await Promise.all(Array.from({ length: 48 }, (_, i) =>
          (i % 2 ? peer : db).consumeRateLimit(buckets[i % 3], 7, 60_000, at)));
        for (const [i, bucket] of buckets.entries()) {
          const set = results.filter((_, j) => j % 3 === i);
          assert.deepEqual(set.map(x => x.count).sort((a, b) => a - b), Array.from({ length: 16 }, (_, k) => k + 1));
          assert.equal(set.filter(x => x.allowed).length, 7);
          assert.equal((await db.consumeRateLimit(bucket, 7, 60_000, at + 59999)).allowed, false);
          assert.equal((await peer.consumeRateLimit(bucket, 7, 60_000, at + 60000)).count, 1);
        }
      });
    } else {
      await t.test('an ordered snapshot preserves read positions and callback leases without exposing a failed group', async () => {
        const ref = 'CP15-ORDERED';
        const before = await balance();
        const store = db.store as unknown as { persist(state: unknown): Promise<void> };
        const persist = store.persist.bind(store);
        const event: DbProviderEvent = { eventKey: 'ecocash:cp15', provider: 'ecocash',
          providerReference: 'cp15', receivedAt: now, outcome: 'COMPLETED', amount: 1, currency: 'USD' };
        const group = () => [
          db.getUserById(owner), debit(ref), db.getUserById(owner), db.store.lookupIdempotency('recharge:' + ref),
          db.store.claimProviderEvent(event, 'A', 60000, now), db.store.claimProviderEvent(event, 'B', 60000, now)
        ] as const;
        const original = await readFile(file, 'utf8');
        store.persist = async () => { throw new Error('cp15 simulated disk failure'); };
        const failed = await Promise.allSettled(group());
        assert.ok(failed.every(x => x.status === 'rejected'));
        assert.equal(await readFile(file, 'utf8'), original);
        let writes = 0;
        store.persist = async state => { writes++; await persist(state); };
        const [prior, result, after, claim, a, b] = await Promise.all(group());
        assert.equal(writes, 1);
        assert.equal(prior?.walletBalanceUsd, before);
        assert.equal(result.kind, 'created');
        assert.equal(after?.walletBalanceUsd, before - 1);
        assert.equal(claim?.owner, owner);
        assert.deepEqual([a.kind, b.kind], ['claimed', 'in_progress']);
        assert.equal(await balance(), before - 1);
        assert.ok(await arm(ref));
        assert.equal(writes, 2);
        assert.ok((await settle(ref)).success);
        assert.equal(writes, 3);
      });
    }
  });
}
