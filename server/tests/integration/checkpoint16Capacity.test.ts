import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readConfig } from '../../src/config';
import { PostgresBatch } from '../../src/infrastructure/persistence/postgresBatch';
import { createDatabaseService } from '../../src/services/database';
import { startTempPostgres } from '../helpers/tempPostgres';

test('a full collection window flushes immediately and closing drains a partial window', async () => {
  const groups: number[][] = [];
  const queue = new PostgresBatch<number, number>(String, async rows => {
    groups.push(rows);
    return rows;
  }, undefined, 60_000);
  const requests = Array.from({ length: 65 }, (_, n) => queue.enqueue(n));
  assert.equal(groups.length, 1);
  assert.equal(groups[0].length, 64);
  await queue.close();
  assert.deepEqual(groups[1], [64]);
  assert.deepEqual(await Promise.all(requests), Array.from({ length: 65 }, (_, n) => n));
  await assert.rejects(queue.enqueue(66), /closing/);
});

test('an in-flight read group never serves a later caller from an earlier snapshot', async () => {
  let unblock!: () => void;
  const wait = new Promise<void>(resolve => { unblock = resolve; });
  let started!: () => void;
  const dispatched = new Promise<void>(resolve => { started = resolve; });
  let calls = 0;
  const queue = new PostgresBatch<string, number>(null, async rows => {
    const revision = ++calls;
    if (revision === 1) { started(); await wait; }
    return rows.map(() => revision);
  });
  const a = queue.enqueue('same');
  await dispatched;
  try { assert.equal(await queue.enqueue('same'), 2); }
  finally { unblock(); await queue.close(); }
  assert.equal(await a, 1);
  assert.equal(calls, 2);
});

test('CP16 PostgreSQL reads preserve ordering, isolation, fresh controls and settlement', async t => {
  const pg = await startTempPostgres('hot_cp16');
  assert.ok(pg, 'A disposable test database is required');
  const config = readConfig({ STORE_DRIVER: 'postgres', DATABASE_URL: pg.url, NODE_ENV: 'test',
    JWT_SECRET: 'cp16-local-synthetic-secret', HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/',
    PG_PREPARED_LEDGER_QUERIES: 'true' });
  const db = createDatabaseService(config);
  const peer = createDatabaseService(config);
  t.after(async () => {
    try { await Promise.all([db.store.close(), peer.store.close()]); }
    finally { await pg.close(); }
  });
  const a = await db.registerUser('Local A', '0770001601', 'a16@example.invalid', '246810');
  const b = await db.registerUser('Local B', '0770001602', 'b16@example.invalid', '246810');
  const key = 'recharge:cp16-a';
  const expiresAt = Date.now() + 3_600_000;
  await db.claimIdempotency(key, a.id, 'hash-a', Date.now(), 3_600_000);
  const instrumentation = db.store as unknown as {
    hotQuery(client: unknown, name: string, sql: string, args: unknown[]): Promise<unknown>
  };
  const original = instrumentation.hotQuery.bind(db.store);
  const seen: string[] = [];
  instrumentation.hotQuery = async (...args) => { seen.push(args[1]); return original(...args); };

  await t.test('one SELECT for repeated and missing IDs returns distinct user objects', async () => {
    seen.length = 0;
    const users = await Promise.all([b.id, 'missing', a.id, b.id].map(id => db.getUserById(id)));
    assert.deepEqual(users.map(user => user?.id), [b.id, undefined, a.id, b.id]);
    assert.equal(seen.filter(id => id === 'session_users').length, 1);
    users[0]!.stockBalances![2] = -1;
    assert.equal(users[3]!.stockBalances![2], b.walletBalanceUsd);
    assert.ok(await peer.depositUserBalance(b.id, 1, 'USD'));
    assert.equal((await db.getUserById(b.id))?.walletBalanceUsd, b.walletBalanceUsd + 1);
  });

  await t.test('a committed receipt becomes visible on the next read and duplicate results are detached', async () => {
    const initial = await db.store.lookupIdempotency(key);
    assert.equal(initial?.response, undefined);
    await peer.commitIdempotency(key, a.id, 'hash-a', expiresAt, { success: true, data: { count: 1 } });
    seen.length = 0;
    const claims = await Promise.all([key, 'missing', key].map(k => db.store.lookupIdempotency(k)));
    assert.equal(seen.filter(id => id === 'lookup_claims').length, 1);
    assert.equal(claims[1], undefined);
    assert.equal(claims[0]?.owner, a.id);
    claims[0]!.response!.data.count = 20;
    assert.equal(claims[2]?.response?.data.count, 1);
  });

  await t.test('pause is seen by new readers and blocks an order before any balance change', async () => {
    await peer.setSystemControls({ purchasesPaused: false });
    assert.equal((await db.getSystemControls()).purchasesPaused, false);
    await peer.setSystemControls({ purchasesPaused: true, pauseReason: 'Fixture pause' });
    seen.length = 0;
    const group = await Promise.all(Array.from({ length: 12 }, () => db.getSystemControls()));
    assert.equal(seen.filter(id => id === 'controls').length, 1);
    assert.ok(group.every(row => row.purchasesPaused));
    group[0].purchasesPaused = false;
    assert.ok(group[1].purchasesPaused);
    const at = new Date().toISOString();
    const purchase = () => db.debitWalletAndCreateOrder({ checkNotPaused: true,
      claim: { key: 'recharge:cp16-order', hash: 'order', owner: b.id, expiresAt },
      order: { userId: b.id, orderId: 'ORD-cp16-order', agentReference: 'cp16-order', paymentMethod: 'Wallet',
        purpose: 'recharge', currency: 'USD', amount: 1, accountTypeId: 3, target: b.phone, productId: 100,
        walletDebited: true, walletRefunded: false, createdAt: at, updatedAt: at, status: 'WALLET_DEBITED' } });
    assert.equal((await purchase()).kind, 'paused');
    assert.equal(await peer.store.lookupIdempotency('recharge:cp16-order'), undefined);
    assert.equal((await peer.getUserById(b.id))?.walletBalanceUsd, b.walletBalanceUsd + 1);
    await peer.setSystemControls({ purchasesPaused: false });
    seen.length = 0;
    assert.equal((await purchase()).kind, 'created');
    assert.equal((await purchase()).kind, 'duplicate_reference');
    assert.equal(seen.filter(id => id === 'lock_stock').length, 0);
    assert.equal((await peer.getUserById(b.id))?.walletBalanceUsd, b.walletBalanceUsd);
  });
});
