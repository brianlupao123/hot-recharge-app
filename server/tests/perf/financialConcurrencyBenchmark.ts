import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import type { RechargeRequest, RechargeResponse } from '../../src/domain/entities/hotV3';
import { Money } from '../../src/domain/value-objects/Money';
import { PostgresLedgerStore } from '../../src/infrastructure/persistence/postgresLedgerStore';
import { generateToken } from '../../src/modules/auth/service';
import { RechargeRecoveryWorker } from '../../src/modules/recharges/recoveryWorker';
import { createDatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';
import { tokenUntil } from '../helpers/mockV3';
import { startTempPostgres } from '../helpers/tempPostgres';

const JWT_SECRET = 'c5-financial-bench-jwt-secret';
const ECO_SECRET = 'c5-financial-bench-eco-secret';

function pct(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

function sign(body: unknown, secret: string) {
  return createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');
}

async function runBenchmark() {
  assert.ok(!process.env.TEST_POSTGRES_URL, 'A disposable local PostgreSQL instance is required.');
  const pg = await startTempPostgres('hot_c5_fin_bench', {
    pgOptions: '-c fsync=on -c synchronous_commit=on -c full_page_writes=on -c shared_buffers=64MB'
  });
  assert.ok(pg, 'Isolated PostgreSQL 16 instance is required for financialConcurrencyBenchmark.ts');

  assert.ok(pg.rootDir && !pg.isExternal && new URL(pg.url).hostname === '127.0.0.1');
  const { Pool, Client } = require('pg');
  const { certificates } = require('../../../scripts/locked-capacity/fixture.cjs');
  const keys = await certificates(pg, Client).catch(async (error: Error) => { await pg.close(); throw error; });
  const inspector = new Pool({ connectionString: pg.url, max: 4, ssl: { ca: keys.db.ca, rejectUnauthorized: true } });

  const cfg = readConfig({
    NODE_ENV: 'test',
    STORE_DRIVER: 'postgres',
    PG_PREPARED_LEDGER_QUERIES: process.env.PG_PREPARED_LEDGER_QUERIES === 'true' ? 'true' : 'false',
    DATABASE_URL: pg.url,
    DATABASE_SSL: 'true', DATABASE_SSL_REJECT_UNAUTHORIZED: 'true', DATABASE_SSL_CA: keys.db.ca,
    JWT_SECRET,
    ECOCASH_WEBHOOK_SECRET: ECO_SECRET,
    HOT_RECHARGE_API_TOKEN: tokenUntil(Date.now() + 3_600_000)
  });

  const db = createDatabaseService(cfg);
  const dispatches = new Map<string, number>();
  const responses = new Map<string, { status: number; phase?: string; correlation: string | null }[]>();
  const readFailures: Record<number, number> = {};
  const pendingTimeouts: RechargeResponse[] = [];
  const checkMap = new Map<string, RechargeResponse>();
  const gateway = {
    getAuthStatus: () => ({ mode: 'LIVE_HOT_V3' as const }),
    getStockAccounts: async () => [],
    getProducts: async (productId?: number) => {
      const list = [
        { productId: 100, accountTypeId: 3, currency: 'USD' as const, name: 'USD Airtime', minAmount: 0.5, maxAmount: 500 },
        { productId: 200, accountTypeId: 1, currency: 'ZiG' as const, name: 'ZiG Airtime', minAmount: 1, maxAmount: 5000 }
      ];
      return productId ? list.filter(p => p.productId === productId) : list;
    },
    recharge: async (req: RechargeRequest) => {
      dispatches.set(req.agentReference, (dispatches.get(req.agentReference) ?? 0) + 1);
      if (req.agentReference.includes('DECLINE')) {
        return {
          reference: 'HOT-' + req.agentReference,
          agentReference: req.agentReference,
          status: 'FAILED' as const,
          message: 'Declined',
          amount: req.amount,
          currency: req.currency,
          target: req.target,
          timestamp: new Date().toISOString()
        };
      }
      if (req.agentReference.includes('TIMEOUT')) {
        pendingTimeouts.push({
          reference: 'HOT-' + req.agentReference,
          agentReference: req.agentReference,
          status: 'FAILED',
          message: 'Resolved failed after timeout',
          amount: req.amount,
          currency: req.currency,
          target: req.target,
          timestamp: new Date().toISOString()
        });
        const err: any = new Error('Simulated timeout');
        err.code = 'ETIMEDOUT';
        throw err;
      }
      return {
        reference: 'HOT-' + req.agentReference,
        agentReference: req.agentReference,
        status: 'SUCCESS' as const,
        message: 'Delivered',
        amount: req.amount,
        currency: req.currency,
        target: req.target,
        receiptNumber: 'REC-' + req.agentReference,
        timestamp: new Date().toISOString()
      };
    },
    checkTransaction: async (ref: string) => checkMap.get(ref)
  } as any;

  const http = await startHttp(createApp({ config: cfg, database: db, gateway }));
  try {
    const tls = (await inspector.query("SELECT version FROM pg_stat_ssl WHERE pid=pg_backend_pid() AND ssl")).rows[0]?.version;
    assert.ok(tls);
    const userCount = 12;
    const workers = 24;
    const users: Array<{
      id: string;
      token: string;
      openUsdCents: number;
      openZigCents: number;
      depUsdCents: number;
      depZigCents: number;
      debitedUsdCents: number;
      refundedUsdCents: number;
    }> = [];

    for (let i = 0; i < userCount; i++) {
      const created = await db.registerUser(
        `Bench User ${i}`,
        `077900${String(1000 + i)}`,
        `bench${i}@example.invalid`,
        '4821',
        { accountType: 'Individuals', nationalId: `63-9000${String(i).padStart(3, '0')}-B-10` }
      );
      const id = created.id;
      cfg.liveOperatorUsers.add(id);
      await db.depositUserBalance(id, 50, 'USD');
      await db.depositUserBalance(id, 200, 'ZiG');
      users.push({
        id,
        token: generateToken(id, JWT_SECRET),
        openUsdCents: 5000,
        openZigCents: 20000,
        depUsdCents: 0,
        depZigCents: 0,
        debitedUsdCents: 0,
        refundedUsdCents: 0
      });
    }

    const dbStatsBefore = await inspector.query('SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()');
    const deadlocksBefore = Number(dbStatsBefore.rows[0]?.deadlocks ?? 0);
    let maxLockWaits = 0;
    const lockSampler = setInterval(() => {
      inspector
        .query("SELECT COUNT(*)::int AS cnt FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'")
        .then((res: any) => {
          const cnt = Number(res.rows[0]?.cnt ?? 0);
          if (cnt > maxLockWaits) maxLockWaits = cnt;
        })
        .catch(() => undefined);
    }, 20);
    lockSampler.unref?.();

    // 1. Read workload (24 concurrent workers, 120 reads)
    const readLatencies: number[] = [];
    let readErrors = 0;
    const readStart = performance.now();
    await Promise.all(
      Array.from({ length: workers }, async (_, w) => {
        for (let j = 0; j < 5; j++) {
          const u = users[(w + j) % users.length];
          const path = j % 2 === 0 ? '/api/v3/transactions?limit=20' : '/api/v3/account/balance/0';
          const t0 = performance.now();
          const res = await http.request(path, undefined, { Authorization: 'Bearer ' + u.token });
          readLatencies.push(performance.now() - t0);
          if (res.status !== 200) {
            readErrors++;
            readFailures[res.status] = (readFailures[res.status] ?? 0) + 1;
          }
        }
      })
    );
    const readElapsedSec = (performance.now() - readStart) / 1000;

    // 2. Recharge submission workload (24 concurrent workers, 120 requests incl. duplicates, declines, timeouts, insufficient funds)
    const submitLatencies: number[] = [];
    let http5xx = 0;
    let businessFailures = 0;
    let submittedOps = 0;
    const uniqueRefsSettledExpected = new Map<string, { userIdx: number; cents: number }>();
    const expectedOrders = new Map<string, { userId: string; outcome: string }>();
    const submitStart = performance.now();
    await Promise.all(
      Array.from({ length: workers }, async (_, w) => {
        for (let j = 0; j < 5; j++) {
          const userIdx = w % users.length;
          const u = users[userIdx];
          const globalIdx = w * 5 + j;
          // Pair each second-wave first request with the same customer's original reference.
          const isDup = w >= 12 && j === 0;
          const targetIdx = isDup ? w - 12 : w;
          const scenario = isDup ? targetIdx * 5 : globalIdx;
          const kind = scenario % 15 === 0 ? 'TIMEOUT' : scenario % 10 === 0 ? 'DECLINE' : 'OK';
          const ref = `BENCH-${kind}-${targetIdx}-${j}`;
          expectedOrders.set(ref, { userId: u.id, outcome: kind === 'OK' ? 'DELIVERED' : 'REFUNDED' });
          const amount = 2;

          submittedOps++;
          const t0 = performance.now();
          const res = await http.request(
            '/api/v3/recharge',
            { productId: 100, target: `077900${String(1000 + userIdx)}`, amount, currency: 'USD', paymentMethod: 'Wallet', agentReference: ref },
            { Authorization: 'Bearer ' + u.token }
          );
          submitLatencies.push(performance.now() - t0);
          const history = responses.get(ref) ?? [];
          history.push({ status: res.status, phase: res.data?.phase, correlation: res.headers.get('x-correlation-id') });
          responses.set(ref, history);

          if (res.status === 200 && res.data?.recharge?.status === 'SUCCESS') {
            if (!uniqueRefsSettledExpected.has(ref)) {
              uniqueRefsSettledExpected.set(ref, { userIdx, cents: amount * 100 });
              u.debitedUsdCents += amount * 100;
            }
          } else if (res.status === 200 && res.data?.recharge?.status === 'FAILED') {
            businessFailures++;
            u.debitedUsdCents += amount * 100;
            u.refundedUsdCents += amount * 100;
          } else if (res.status === 409) {
            businessFailures++;
          } else if (res.status >= 500 && kind === 'TIMEOUT') {
            u.debitedUsdCents += amount * 100;
          } else if (res.status >= 500) {
            http5xx++;
          }
        }
      })
    );
    const submitElapsedSec = (performance.now() - submitStart) / 1000;

    // 3. Webhook deposit burst with concurrent duplicates
    const whLatencies: number[] = [];
    let whErrors = 0;
    const whStart = performance.now();
    await Promise.all(
      users.flatMap(u => {
        const body = { referenceCode: `BENCH-DEP-${u.id}`, transactionStatus: 'COMPLETED', amount: 5, currency: 'USD', userId: u.id };
        const sig = { 'X-EcoCash-Signature': sign(body, ECO_SECRET) };
        u.depUsdCents += 500;
        return [0, 1].map(async () => {
          const t0 = performance.now();
          const r = await http.request('/api/webhooks/ecocash', body, sig);
          whLatencies.push(performance.now() - t0);
          if (r.status !== 200 && r.status !== 503) whErrors++;
        });
      })
    );
    const whElapsedSec = (performance.now() - whStart) / 1000;

    clearInterval(lockSampler);

    // 4. Reveal upstream outcomes for timed-out orders & drain via RecoveryWorker
    for (const resolved of pendingTimeouts) {
      checkMap.set(resolved.agentReference, resolved);
    }
    const worker = new RechargeRecoveryWorker(db, gateway, { config: cfg, requiredWebhookSignature: true });
    const drain = await worker.runCycle();
    // Re-run once to ensure idempotency on zero leftover work
    const drain2 = await worker.runCycle();
    const metrics = await db.getOperationalMetrics();

    const dbStatsAfter = await inspector.query('SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()');
    const deadlocksAfter = Number(dbStatsAfter.rows[0]?.deadlocks ?? 0);

    const settledDbRows = await inspector.query("SELECT COUNT(*)::int AS cnt FROM hot_ledger.transactions WHERE status = 'SUCCESS' AND agent_reference LIKE 'BENCH-%'");
    const settledOrderRows = await inspector.query("SELECT COUNT(*)::int AS cnt FROM hot_ledger.payment_orders WHERE status = 'DELIVERED' AND agent_reference LIKE 'BENCH-%'");
    const refundedOrderRows = await inspector.query("SELECT COUNT(*)::int AS cnt FROM hot_ledger.payment_orders WHERE status = 'REFUNDED' AND agent_reference LIKE 'BENCH-%'");

    const actualOrders = await inspector.query(
      "SELECT agent_reference, user_id, status, wallet_debited, wallet_refunded, amount_cents FROM hot_ledger.payment_orders WHERE agent_reference LIKE 'BENCH-%'"
    );
    const remaining = new Map(expectedOrders);
    let orderMismatches = 0;
    for (const order of actualOrders.rows) {
      const expected = remaining.get(order.agent_reference);
      if (!expected || expected.userId !== order.user_id || expected.outcome !== order.status ||
          !order.wallet_debited || Number(order.amount_cents) !== 200 ||
          order.wallet_refunded !== (expected.outcome === 'REFUNDED')) orderMismatches++;
      remaining.delete(order.agent_reference);
    }
    orderMismatches += remaining.size;
    let duplicateDebits = 0;
    let missingCredits = 0;
    let balanceInvariantViolations = 0;

    for (const u of users) {
      // Count actual debited orders vs expected
      const ordSum = await inspector.query(
        `SELECT
           COALESCE(SUM(amount_cents) FILTER (WHERE wallet_debited = true AND currency = 'USD'), 0)::bigint AS debited,
           COALESCE(SUM(amount_cents) FILTER (WHERE wallet_refunded = true AND currency = 'USD'), 0)::bigint AS refunded
         FROM hot_ledger.payment_orders WHERE user_id = $1`,
        [u.id]
      );
      const actualDebited = Number(ordSum.rows[0].debited);
      const actualRefunded = Number(ordSum.rows[0].refunded);
      const row = (await db.getUserById(u.id))!;
      const expectedClosingUsd = u.openUsdCents + u.depUsdCents + actualRefunded - actualDebited;
      const actualClosingUsd = Money.minorUnits(row.walletBalanceUsd);
      const actualClosingZig = Money.minorUnits(row.walletBalanceZig);

      if (actualClosingUsd !== expectedClosingUsd || actualClosingZig !== u.openZigCents) {
        balanceInvariantViolations++;
      }
      if (actualClosingUsd < expectedClosingUsd) duplicateDebits++;
      if (actualClosingUsd > expectedClosingUsd) missingCredits++;
      if (actualClosingUsd < 0 || actualClosingZig < 0) balanceInvariantViolations++;
    }

    const heldDuringTimeout = pendingTimeouts.length;
    // Only synthetic BENCH references and response metadata. A missing
    // order must be distinguishable from a failed write after dispatch.
    const diagnostics = [...expectedOrders.keys()].flatMap(ref => {
      const calls = dispatches.get(ref) ?? 0;
      const attempts = responses.get(ref) ?? [];
      const missing = remaining.has(ref);
      if (!missing && calls === 1 && !attempts.some(r => r.status >= 500)) return [];
      return [{ ref, missing, calls, attempts }];
    });
    const report = {
      tls, simulated: true, uniqueOrders: expectedOrders.size, orderMismatches,
      prepared: cfg.preparedLedgerQueries, simulatedDispatches: dispatches.size, diagnostics, readFailures,
      concurrentWorkers: workers,
      accounts: userCount,
      totalOperations: readLatencies.length + submittedOps + whLatencies.length,
      reads: {
        count: readLatencies.length,
        errors: readErrors,
        tps: Math.round((readLatencies.length / readElapsedSec) * 100) / 100,
        p50Ms: pct(readLatencies, 50),
        p95Ms: pct(readLatencies, 95),
        p99Ms: pct(readLatencies, 99)
      },
      rechargeSubmissions: {
        count: submittedOps,
        submissionTps: Math.round((submittedOps / submitElapsedSec) * 100) / 100,
        confirmedSettledTransactions: Number(settledDbRows.rows[0].cnt),
        confirmedDeliveredOrders: Number(settledOrderRows.rows[0].cnt),
        confirmedSettlementTps: Math.round((Number(settledOrderRows.rows[0].cnt) / submitElapsedSec) * 100) / 100,
        heldPendingTimeouts: heldDuringTimeout,
        refundedOrders: Number(refundedOrderRows.rows[0].cnt),
        http5xxUnexpected: http5xx,
        businessLevelFailures: businessFailures,
        p50Ms: pct(submitLatencies, 50),
        p95Ms: pct(submitLatencies, 95),
        p99Ms: pct(submitLatencies, 99)
      },
      webhookDeposits: {
        count: whLatencies.length,
        errors: whErrors,
        tps: Math.round((whLatencies.length / whElapsedSec) * 100) / 100,
        p50Ms: pct(whLatencies, 50),
        p95Ms: pct(whLatencies, 95),
        p99Ms: pct(whLatencies, 99)
      },
      recovery: {
        firstCycle: drain,
        secondCycleIdempotent: drain2,
        outstandingPendingTransactions: metrics.pendingTransactions,
        outstandingPendingProviderEvents: metrics.pendingProviderEvents ?? 0,
        unresolvedRecoveryExceptions: metrics.unresolvedRecoveryExceptions
      },
      integrity: {
        duplicateDebits,
        missingCredits,
        balanceInvariantViolations,
        fullLoadCount: db.store instanceof PostgresLedgerStore ? db.store.getFullLoadCount() : -1,
        maxObservedLockWaits: maxLockWaits,
        deadlocksDelta: deadlocksAfter - deadlocksBefore
      }
    };

    console.log(JSON.stringify(report, null, 2));
    assert.equal(expectedOrders.size, 108);
    assert.equal(orderMismatches, 0);
    assert.equal(dispatches.size, expectedOrders.size);
    for (const ref of expectedOrders.keys()) assert.equal(dispatches.get(ref), 1, ref);
    assert.equal(metrics.unresolvedRecoveryExceptions, 0);
    assert.equal(http5xx, 0);
    assert.equal(readErrors, 0);
    assert.equal(whErrors, 0);
    assert.equal(duplicateDebits, 0);
    assert.equal(missingCredits, 0);
    assert.equal(balanceInvariantViolations, 0);
    assert.equal(report.integrity.fullLoadCount, 0);
    assert.equal(report.integrity.deadlocksDelta, 0);
    assert.equal(metrics.pendingTransactions, 0);
    assert.equal(metrics.pendingProviderEvents ?? 0, 0);
  } finally {
    await inspector.end().catch(() => undefined);
    await http.close().catch(() => undefined);
    await pg.close();
  }
}

runBenchmark().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
