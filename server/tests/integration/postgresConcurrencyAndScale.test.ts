import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import { PostgresLedgerStore } from '../../src/infrastructure/persistence/postgresLedgerStore';
import { getPinWorkerMetrics, hashPinAsync, verifyPinAsync } from '../../src/infrastructure/security/pinCrypto';
import { createDatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';
import { startTempPostgres } from '../helpers/tempPostgres';

const JWT_SECRET = 'test-shared-jwt-secret-for-multi-instance-pg16-suite';

function pgConfig(url: string) {
  return readConfig({
    NODE_ENV: 'test',
    STORE_DRIVER: 'postgres',
    DATABASE_URL: url,
    DATABASE_SSL: 'false',
    JWT_SECRET
  });
}

test('Async PIN worker pool enforces bounded concurrency across parallel calls', async () => {
  const jobs = Array.from({ length: 24 }, (_, idx) => hashPinAsync(String(1000 + idx)));
  const metricsMid = getPinWorkerMetrics();
  assert.ok(metricsMid.active <= metricsMid.maxConcurrent);
  assert.equal(metricsMid.maxConcurrent, 16);
  const digests = await Promise.all(jobs);
  assert.equal(digests.length, 24);
  const ok = await verifyPinAsync('1000', digests[0].salt, digests[0].pinHash, digests[0].pinIterations);
  assert.equal(ok, true);
  assert.equal(getPinWorkerMetrics().active, 0);
});

test('PostgreSQL 16 scoped queries, rollback, multi-instance idempotency, balance row locking, and carrier-IP fairness', async t => {
  const pg = await startTempPostgres('hot_batch9_test');
  if (!pg) {
    t.skip('No TEST_POSTGRES_URL or local PostgreSQL 16 binaries found.');
    return;
  }

  const config = pgConfig(pg.url);
  const dbA = createDatabaseService(config);
  const dbB = createDatabaseService(config);
  const storeA = dbA.store as PostgresLedgerStore;
  const storeB = dbB.store as PostgresLedgerStore;

  const appA = createApp({ config, database: dbA });
  const appB = createApp({ config, database: dbB });
  const httpA = await startHttp(appA);
  const httpB = await startHttp(appB);

  const { Pool } = require('pg');
  const inspector = new Pool({ connectionString: pg.url, max: 4 });

  try {
    // 1. Liveness & Readiness checks
    const health = await httpA.request('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'HEALTHY');
    const ready = await httpA.request('/api/ready');
    assert.equal(ready.status, 200);
    assert.equal(ready.data.status, 'READY');
    assert.equal(ready.data.database.driver, 'postgres');

    // 2. Register two independent users across two independent gateway instances
    const regA = await httpA.request('/api/auth/register', {
      name: 'Customer Alpha',
      phone: '0771112233',
      email: 'alpha.pg@africau.edu',
      pin: '4821',
      accountType: 'Retail',
      nationalId: '63-1111111-A-11',
      termsAccepted: true,
      captchaAnswer: '7'
    });
    assert.equal(regA.status, 201);
    const tokenA = { Authorization: 'Bearer ' + regA.data.token };

    const regB = await httpB.request('/api/auth/register', {
      name: 'Customer Beta',
      phone: '0774445566',
      email: 'beta.pg@africau.edu',
      pin: '9341',
      accountType: 'Individuals',
      nationalId: '63-2222222-B-22',
      termsAccepted: true,
      captchaAnswer: '7'
    });
    assert.equal(regB.status, 201);
    const tokenB = { Authorization: 'Bearer ' + regB.data.token };

    // 3. Cross-instance login works immediately & proves no local memory dependency
    const loginAOnB = await httpB.request('/api/auth/login', { identifier: 'alpha.pg@africau.edu', pin: '4821' });
    assert.equal(loginAOnB.status, 200);
    assert.equal(loginAOnB.data.user.id, regA.data.user.id);

    // 4. Multi-instance concurrent duplicate agentReference MUST produce exactly 1 DB transaction row
    const sameRef = 'PG16-MULTI-REF-1';
    const [rA, rB] = await Promise.all([
      httpA.request('/api/v3/recharge', { productId: 100, target: '0784529134', amount: 1, currency: 'USD', agentReference: sameRef }, tokenA),
      httpB.request('/api/v3/recharge', { productId: 100, target: '0784529134', amount: 1, currency: 'USD', agentReference: sameRef }, tokenA)
    ]);
    const statuses = [rA.status, rB.status].sort((a, b) => a - b);
    assert.ok(statuses[0] === 200 && (statuses[1] === 200 || statuses[1] === 409), `Unexpected statuses: ${statuses}`);
    const dupCheck = await inspector.query('SELECT COUNT(*)::int AS cnt FROM hot_ledger.transactions WHERE agent_reference = $1', [sameRef]);
    assert.equal(dupCheck.rows[0].cnt, 1);

    // 5. Concurrent balance withdrawals row-lock (user_id, account_type_id) and NEVER go negative
    const userIdA = regA.data.user.id as string;
    const withdrawAttempts = await Promise.all(
      Array.from({ length: 10 }, () => dbA.deductUserBalance(userIdA, 15, 'USD'))
    );
    const succeededWithdrawals = withdrawAttempts.filter(Boolean).length;
    assert.equal(succeededWithdrawals, 3, 'Initial $50 minus $1 recharge ($49) allows exactly three $15 debits');
    const balRow = await inspector.query(
      'SELECT balance_cents FROM hot_ledger.stock_accounts WHERE user_id = $1 AND account_type_id = 3',
      [userIdA]
    );
    assert.equal(Number(balRow.rows[0].balance_cents), 400);

    // 6. Seed 105 historical settled transactions & verify pagination + SQL aggregation beyond 100 rows
    const now = Date.now();
    for (let i = 0; i < 105; i++) {
      const ts = new Date(now - i * 60_000).toISOString();
      await dbA.saveTransaction({
        id: `TX-PG-HIST-${i}`,
        userId: userIdA,
        reference: `HOT-HIST-${i}`,
        agentReference: `PG-HIST-${i}`,
        productId: 100,
        productName: 'Airtime USD (Universal Pinless)',
        target: '0771112233',
        customerName: 'Customer Alpha',
        receiptNumber: `REC-HIST-${i}`,
        amount: 2,
        currency: 'USD',
        status: 'SUCCESS',
        timestamp: ts,
        accountTypeId: 3,
        vatRate: 0.15,
        vatAmount: 0.26
      });
    }

    const page1 = await httpA.request('/api/v3/transactions?limit=50&offset=0', undefined, tokenA);
    const page2 = await httpB.request('/api/v3/transactions?limit=50&offset=50', undefined, tokenA);
    const page3 = await httpA.request('/api/v3/transactions?limit=50&offset=100', undefined, tokenA);
    assert.equal(page1.data.transactions.length, 50);
    assert.equal(page2.data.transactions.length, 50);
    assert.equal(page3.data.transactions.length, 6, '105 seeded + 1 multi-instance tx = 106 total');

    const analytics = await httpB.request('/api/v3/analytics', undefined, tokenA);
    assert.equal(analytics.status, 200);
    assert.equal(analytics.data.analytics.successCount, 106);
    assert.equal(analytics.data.analytics.totalSpentUsd, 211, '105 * $2 + 1 * $1 = $211 across all history');

    // 7. Fiscal invoice sequence, stats, reconciliation, and EXPLAIN index usage
    const fiscal = await httpA.request('/api/v3/fiscal/invoice', { transactionId: 'PG-HIST-0' }, tokenA);
    assert.equal(fiscal.status, 200);
    assert.ok(fiscal.data.fiscal.invoiceNumber);

    const stats = await dbB.getStats();
    assert.equal(stats.totalTransactions, 108, '105 seeded + 1 multi-instance + 2 non-prod preview seed rows');
    assert.equal(stats.totalUsers, 3, '2 registered users + 1 non-prod preview seed user');

    const recon = await dbA.getReconciliationSummary();
    assert.equal(recon.counts.SUCCESS, 108);

    await inspector.query('ANALYZE hot_ledger.transactions');
    const explain = await inspector.query(
      "EXPLAIN (FORMAT JSON) SELECT data FROM hot_ledger.transactions WHERE agent_reference = 'PG-HIST-5'"
    );
    const planText = JSON.stringify(explain.rows[0]['QUERY PLAN']);
    assert.match(planText, /Index Scan|Index Only Scan/, `Expected index scan for agent_reference lookup, got: ${planText}`);

    // 8. Verify ZERO full-ledger loads occurred on either PostgreSQL store instance!
    assert.equal(storeA.getFullLoadCount(), 0, 'Postgres storeA must never load full ledger snapshot');
    assert.equal(storeB.getFullLoadCount(), 0, 'Postgres storeB must never load full ledger snapshot');

    // 9. Multi-instance shared rate limiting + carrier-IP isolation for User B
    let userAThrottled = false;
    for (let i = 0; i < 130; i++) {
      const targetHttp = i % 2 === 0 ? httpA : httpB;
      const res = await targetHttp.request('/api/v3/account/balance/0', undefined, tokenA);
      if (res.status === 429) {
        userAThrottled = true;
        break;
      }
    }
    assert.equal(userAThrottled, true, 'User A flooding across instances should be rate-limited cleanly');
    const userBStillAllowed = await httpA.request('/api/v3/account/balance/0', undefined, tokenB);
    assert.equal(userBStillAllowed.status, 200, 'User B behind the same carrier IP must not be starved');

    // 10. Reversible rollback check for migration 002 on disposable DB
    const downSql = await readFile(resolve(__dirname, '../../migrations/002_scoped_concurrency_and_orders.down.sql'), 'utf8');
    const upSql = await readFile(resolve(__dirname, '../../migrations/002_scoped_concurrency_and_orders.sql'), 'utf8');
    const migClient = await inspector.connect();
    try {
      await migClient.query('BEGIN');
      await migClient.query(downSql);
      await migClient.query('COMMIT');
      const dropped = await migClient.query(
        "SELECT to_regclass('hot_ledger.rate_limit_buckets') AS tbl, to_regclass('hot_ledger.fiscal_invoice_seq') AS seq"
      );
      assert.equal(dropped.rows[0].tbl, null);
      assert.equal(dropped.rows[0].seq, null);
      await migClient.query('BEGIN');
      await migClient.query(upSql);
      await migClient.query('COMMIT');
      const restored = await migClient.query(
        "SELECT to_regclass('hot_ledger.rate_limit_buckets') AS tbl, to_regclass('hot_ledger.fiscal_invoice_seq') AS seq"
      );
      assert.ok(restored.rows[0].tbl);
      assert.ok(restored.rows[0].seq);
    } finally {
      migClient.release();
    }
  } finally {
    await inspector.end().catch(() => undefined);
    await httpA.close().catch(() => undefined);
    await httpB.close().catch(() => undefined);
    await pg.close().catch(() => undefined);
  }
});
