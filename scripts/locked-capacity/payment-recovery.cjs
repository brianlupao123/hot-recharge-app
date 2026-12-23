// Run from the repository root after building server. No input URL, provider,
// caller-supplied archive or existing ledger can be used by this drill.
const assert = require('node:assert/strict');
const { copyFile, mkdtemp, readFile, rm } = require('node:fs/promises');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
const { resolve, join } = require('node:path');
const { randomUUID } = require('node:crypto');
const { certificates } = require('./fixture.cjs');
const { archiveTool, inventory, localOnly } = require('./resilience.cjs');
const local = createRequire(resolve('server/package.json'));
assert.equal(process.argv.length, 2);
assert.ok(!process.env.TEST_POSTGRES_URL);
process.env.DOTENV_CONFIG_PATH = process.platform === 'win32' ? 'NUL' : '/dev/null';
local('./tests/setup.cjs');
local('ts-node').register({ transpileOnly: true, project: resolve('server/tests/tsconfig.json') });
const { startTempPostgres } = local('./tests/helpers/tempPostgres');
const { Client } = local('pg');
const { readConfig } = local('./dist/config');
const { createDatabaseService } = local('./dist/services/database');
const { RechargeService } = local('./dist/modules/recharges/service');
const { RechargeRecoveryWorker } = local('./dist/modules/recharges/recoveryWorker');

async function cluster(name, open) {
  const pg = await startTempPostgres(name, {
    pgOptions: '-c fsync=on -c synchronous_commit=on -c full_page_writes=on -c shared_buffers=64MB'
  });
  localOnly(pg);
  open.add(pg);
  const { db } = await certificates(pg, Client);
  return { pg, ca: db.ca };
}

async function inspect({ pg, ca }) {
  const client = new Client({ connectionString: pg.url, ssl: { ca, rejectUnauthorized: true } });
  try {
    await client.connect();
    const result = await client.query(`SELECT ssl, current_setting('fsync') AS durable,
      current_setting('synchronous_commit') AS sync, current_setting('full_page_writes') AS full_pages
      FROM pg_stat_ssl WHERE pid=pg_backend_pid()`);
    assert.deepEqual(result.rows[0], { ssl: true, durable: 'on', sync: 'on', full_pages: 'on' });
    return await inventory(client);
  } finally { await client.end(); }
}

async function drill(driver) {
  const root = await mkdtemp(join(tmpdir(), 'hot-cp15-restore-'));
  const archive = join(root, 'snapshot');
  const primary = join(root, 'primary.json');
  const standby = join(root, 'restored.json');
  const open = new Set();
  const secret = randomUUID();
  const configFor = (entry, file) => readConfig({
    NODE_ENV: 'test', JWT_SECRET: secret, STORE_DRIVER: driver, LEDGER_PATH: file,
    HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/', HOT_RECHARGE_API_TOKEN: 'synthetic-only',
    DATABASE_URL: entry?.pg.url, DATABASE_SSL: 'true', DATABASE_SSL_REJECT_UNAUTHORIZED: 'true',
    DATABASE_SSL_CA: entry?.ca, PG_PREPARED_LEDGER_QUERIES: 'true'
  });
  const calls = new Map();
  const delayed = new Map();
  let restored = false;
  const provider = {
    getProducts: async () => [{ productId: 100, accountTypeId: 3, currency: 'USD', name: 'Synthetic' }],
    recharge: async request => {
      const ref = request.agentReference;
      calls.set(ref, (calls.get(ref) ?? 0) + 1);
      const reply = { ...request, reference: ref, timestamp: new Date().toISOString(),
        status: ref.includes('FAIL') ? 'FAILED' : 'SUCCESS', message: 'Synthetic result' };
      if (ref.includes('LATE')) {
        delayed.set(ref, reply);
        throw new Error('Synthetic response lost');
      }
      return reply;
    },
    checkTransaction: async ref => restored ? delayed.get(ref) : undefined
  };
  let db;
  try {
    const source = driver === 'postgres' ? await cluster('hot_primary', open) : undefined;
    db = createDatabaseService(configFor(source, primary));
    const users = [];
    for (let i = 0; i < 12; i++) {
      const user = await db.registerUser('Restore', '07700015' + String(i).padStart(2, '0'), 'restore' + i + '@example.invalid', '246810');
      assert.equal(user.walletBalanceUsd, 0);
      assert.ok(await db.depositUserBalance(user.id, 10, 'USD'));
      users.push(user);
    }
    const arm = db.transitionOrderToDispatching.bind(db);
    db.transitionOrderToDispatching = async (id, now) => {
      if (id.includes('CRASH')) throw new Error('Simulated stop before dispatch');
      return arm(id, now);
    };
    const operations = [];
    const submit = ({ user, request }) => new RechargeService(db, provider, user.id).submit(request);
    for (const group of [['OK', 'FAIL'], ['LATE-OK', 'LATE-FAIL'], ['CRASH']]) {
      const wave = users.flatMap((user, i) => group.map(kind => ({
        user, kind, request: { agentReference: 'CP15-' + kind + '-' + i, productId: 100,
          target: user.phone, amount: 1, currency: 'USD', paymentMethod: 'Wallet' }
      })));
      operations.push(...wave);
      const results = await Promise.allSettled(wave.map(submit));
      results.forEach((result, i) => {
        const kind = wave[i].kind;
        if (kind === 'CRASH' || kind.startsWith('LATE')) {
          assert.equal(result.status, 'rejected');
          if (kind === 'CRASH') assert.match(result.reason.message, /Simulated stop/);
          else assert.equal(result.reason.phase, 'EXTERNAL_UNCERTAIN');
        } else {
          assert.equal(result.status, 'fulfilled');
          assert.equal(result.value.success, kind === 'OK');
        }
      });
    }
    assert.equal(calls.size, 48);
    assert.equal(delayed.size, 24);
    await db.setSystemControls({ purchasesPaused: true, pauseReason: 'Local recovery drill' });
    await db.store.close();
    db = undefined;

    const start = performance.now();
    let target, tables;
    if (source) {
      const before = await inspect(source);
      await archiveTool(source.pg, 'pg_dump', archive);
      await source.pg.close();
      open.delete(source.pg);
      target = await cluster('hot_standby', open);
      await archiveTool(target.pg, 'pg_restore', archive);
      assert.deepEqual(await inspect(target), before);
      tables = Object.keys(before).length;
    } else {
      await copyFile(primary, archive);
      await copyFile(archive, standby);
      assert.ok((await readFile(primary)).equals(await readFile(standby)));
    }
    const restoreMs = Math.round(performance.now() - start);
    const cfg = configFor(target, standby);
    db = createDatabaseService(cfg);
    assert.equal((await db.getSystemControls()).purchasesPaused, true);
    const initialJournal = await db.verifyLedgerJournal();
    assert.equal(initialJournal.discrepancyCount, 0);
    assert.equal(initialJournal.postingCount, initialJournal.journalEntries * 2);
    for (const user of users) assert.equal((await db.getUserById(user.id)).walletBalanceUsd, 6);
    const now = new Date(Date.now() + 180_000).toISOString();
    const worker = new RechargeRecoveryWorker(db, provider, { config: cfg, requiredWebhookSignature: true });
    const unknown = await worker.runCycle(now);
    // The provider cannot yet confirm the 24 acknowledgement losses.
    assert.equal(unknown.refunded, 12);
    assert.equal(unknown.stillPending, 24);
    for (const user of users) assert.equal((await db.getUserById(user.id)).walletBalanceUsd, 7);
    restored = true;
    const recovered = await worker.runCycle(now);
    assert.equal(recovered.settled, 12);
    assert.equal(recovered.refunded, 12);
    const empty = await worker.runCycle(now);
    assert.ok(Object.values(empty).every(n => n === 0));
    await db.store.close();
    db = createDatabaseService(cfg);
    const replayStart = performance.now();
    for (const operation of operations) {
      const { request, kind, user } = operation;
      const success = kind.endsWith('OK');
      const replay = await submit(operation);
      assert.equal(replay.idempotent, true);
      assert.equal(replay.success, success);
      const order = await db.getPaymentOrder(request.agentReference);
      assert.equal(order.userId, user.id);
      assert.equal(order.status, success ? 'DELIVERED' : 'REFUNDED');
      assert.equal(order.walletRefunded, !success);
      assert.equal(calls.get(request.agentReference) ?? 0, kind === 'CRASH' ? 0 : 1);
    }
    const replayMs = Math.round(performance.now() - replayStart);
    for (const user of users) assert.equal((await db.getUserById(user.id)).walletBalanceUsd, 8);
    const metrics = await db.getOperationalMetrics();
    assert.equal(metrics.pendingTransactions, 0);
    assert.equal(metrics.unresolvedRecoveryExceptions, 0);
    assert.equal((await db.getSystemControls()).purchasesPaused, true);
    assert.equal(calls.size, 48);
    const journal = await db.verifyLedgerJournal();
    assert.equal(journal.discrepancyCount, 0);
    assert.equal(journal.postingCount, journal.journalEntries * 2);
    return { driver, tables, restoreMs, replayMs, accounts: users.length, replayed: operations.length,
      entries: journal.journalEntries, postings: journal.postingCount, discrepancies: journal.discrepancyCount,
      dispatches: calls.size, undispatchedRefunds: unknown.refunded, held: unknown.stillPending,
      confirmedLater: recovered.settled, refundedLater: recovered.refunded, outstanding: 0, finalUsdEach: 8 };
  } finally {
    try { await db?.store.close(); }
    finally {
      await Promise.all([...open].map(pg => pg.close()));
      await rm(root, { recursive: true, force: true });
    }
  }
}

(async () => {
  for (const driver of ['json', 'postgres']) console.log(JSON.stringify(await drill(driver)));
})().catch(error => {
  console.error('Local payment restore failed', error.code ?? error.name, error.stack?.split('\n').filter(l => l.includes('payment-recovery.cjs')).slice(0, 2));
  process.exitCode = 1;
});
