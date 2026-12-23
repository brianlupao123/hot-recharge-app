import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { LedgerState } from '../../src/infrastructure/persistence/ledgerStore';
import { performance } from 'node:perf_hooks';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import type { RechargeRequest, RechargeResponse } from '../../src/domain/entities/hotV3';
import { Money } from '../../src/domain/value-objects/Money';
import { PostgresLedgerStore, type SqlClient } from '../../src/infrastructure/persistence/postgresLedgerStore';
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
  const json = process.argv.includes('--json');
  const pg = json ? null : await startTempPostgres('hot_c5_fin_bench', {
    pgOptions: '-c fsync=on -c synchronous_commit=on -c full_page_writes=on -c shared_buffers=64MB'
  });
  assert.ok(json || (pg?.rootDir && !pg.isExternal && new URL(pg.url).hostname === '127.0.0.1'));
  const scratch = json ? await mkdtemp(join(tmpdir(), 'hot-financial-bench-')) : undefined;
  const ledger = scratch ? join(scratch, 'ledger.json') : undefined;
  const { Pool, Client } = require('pg');
  const { certificates } = require('../../../scripts/locked-capacity/fixture.cjs');
  const keys = pg && await certificates(pg, Client).catch(async (error: Error) => { await pg.close(); throw error; });
  const inspector = pg && new Pool({ connectionString: pg.url, max: 4, ssl: { ca: keys.db.ca, rejectUnauthorized: true } });

  const cfg = readConfig({
    NODE_ENV: 'test',
    STORE_DRIVER: json ? 'json' : 'postgres', LEDGER_PATH: ledger,
    PG_PREPARED_LEDGER_QUERIES: process.env.PG_PREPARED_LEDGER_QUERIES === 'true' ? 'true' : 'false',
    DATABASE_URL: pg?.url,
    DATABASE_SSL: 'true', DATABASE_SSL_REJECT_UNAUTHORIZED: 'true', DATABASE_SSL_CA: keys?.db.ca,
    JWT_SECRET,
    ECOCASH_WEBHOOK_SECRET: ECO_SECRET,
    HOT_RECHARGE_API_TOKEN: tokenUntil(Date.now() + 3_600_000)
  });

  const db = createDatabaseService(cfg);
  const dispatches = new Map<string, number>();
  const responses = new Map<string, { status: number; code?: string; phase?: string; correlation: string | null }[]>();
  const readFailures: Record<number, number> = {};
  const pendingTimeouts: RechargeResponse[] = [];
  const checkMap = new Map<string, RechargeResponse>();
  const gateway = {
    getAuthStatus: () => ({ mode: 'LIVE_HOT_V3' as const }),
    getStockAccounts: async () => [1, 2, 3, 4].map(accountTypeId => ({ accountTypeId, balance: 100 + accountTypeId })),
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
    const tls = inspector && (await inspector.query("SELECT version FROM pg_stat_ssl WHERE pid=pg_backend_pid() AND ssl")).rows[0]?.version;
    if (!json) assert.ok(tls);
    const userCount = 12;
    const workers = 24;
    const users: Array<{
      id: string;
      token: string;
      openUsdCents: number;
      openZigCents: number;
      depUsdCents: number;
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
        depUsdCents: 0
      });
    }

    const dbStatsBefore = await inspector?.query('SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()');
    const deadlocksBefore = Number(dbStatsBefore?.rows[0]?.deadlocks ?? 0);
    let maxLockWaits = 0;
    const lockSampler = inspector && setInterval(() => {
      inspector
        .query("SELECT COUNT(*)::int AS cnt FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'")
        .then((res: any) => {
          const cnt = Number(res.rows[0]?.cnt ?? 0);
          if (cnt > maxLockWaits) maxLockWaits = cnt;
        })
        .catch(() => undefined);
    }, 20);
    lockSampler?.unref?.();

    // Count physical snapshot replacements after seeding. No business data is logged.
    const writes = { reads: 0, submissions: 0, deposits: 0, recovery: 0 };
    const statements = { ...writes };
    let stage: keyof typeof writes = 'reads';
    // Instrument only this disposable store. Record counts and timings, never SQL or inputs.
    const samples: Record<string, number[]> = {};
    for (const method of ['lookupIdempotency', 'getSystemControls', 'debitWalletAndCreateOrder',
      'transitionOrderToDispatching', 'commitIdempotency', 'appendAuditLog', 'consumeRateLimit']) {
      const target = db.store as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
      const original = target[method]?.bind(db.store);
      if (!original) continue;
      target[method] = async (...args) => {
        const start = performance.now();
        const phase = stage;
        try { return await original(...args); }
        finally {
          if (phase === 'submissions') (samples[method] ??= []).push(performance.now() - start);
        }
      };
    }
    if (json) {
      const store = db.store as unknown as { persist(state: LedgerState): Promise<void> };
      const persist = store.persist.bind(store);
      store.persist = async state => {
        const start = stage;
        await persist(state);
        writes[start]++;
      };
    } else {
      type Work = (client: SqlClient) => Promise<unknown>;
      const store = db.store as unknown as { withClient(work: Work): Promise<unknown> };
      const run = store.withClient.bind(store);
      store.withClient = work => run(client => work({
        query(sql, params) {
          statements[stage]++;
          return client.query(sql, params);
        }
      }));
    }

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
          const valid = j % 2 === 0
            ? Array.isArray(res.data?.transactions) && res.data.transactions.every((tx: any) => tx.userId === u.id)
            : res.data?.balanceSource === 'HOT_OPERATOR_FLOAT' && res.data.accounts?.length === 4
              && res.data.accounts.every((a: any, i: number) => a.accountTypeId === i + 1 && a.balance === 101 + i);
          if (res.status !== 200 || !valid) {
            readErrors++;
            readFailures[res.status] = (readFailures[res.status] ?? 0) + 1;
          }
        }
      })
    );
    const readElapsedSec = (performance.now() - readStart) / 1000;

    // 2. Recharge submission workload (24 concurrent workers, 120 requests incl. duplicates, declines and timeouts)
    stage = 'submissions';
    const submitLatencies: number[] = [];
    let http5xx = 0;
    let businessFailures = 0;
    let submittedOps = 0;
    const unexpected = new Set<string>();
    const acknowledged = new Set<string>();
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
          history.push({ status: res.status, code: res.data?.code, phase: res.data?.phase, correlation: res.headers.get('x-correlation-id') });
          responses.set(ref, history);

          const delivered = res.status === 200 && kind === 'OK' && res.data?.recharge?.status === 'SUCCESS';
          const declined = res.status === 200 && kind === 'DECLINE' && res.data?.recharge?.status === 'FAILED';
          const timeout = res.status === 502 && kind === 'TIMEOUT' && res.data?.code === 'UPSTREAM_UNCERTAIN'
            && res.data?.phase === 'EXTERNAL_UNCERTAIN';
          // Either request in the pair can win. Require a real outcome for every pair below.
          const duplicate = res.status === 409 && j === 0 && targetIdx < 12;
          if (delivered || declined || timeout) acknowledged.add(ref);
          else if (!duplicate) {
            unexpected.add(ref);
            if (res.status >= 500) http5xx++;
          }
          if (declined || duplicate) businessFailures++;
        }
      })
    );
    const submitElapsedSec = (performance.now() - submitStart) / 1000;

    // 3. Webhook deposit burst with concurrent duplicates
    stage = 'deposits';
    const whLatencies: number[] = [];
    let whErrors = 0;
    let duplicateInProgress = 0;
    const deposits = new Set<string>();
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
          if (r.status === 200 && r.data?.responseCode === '00') deposits.add(u.id);
          else if (r.status === 503 && r.data?.responseCode === '01'
            && r.data?.message === 'Callback processing in progress; retry shortly.') duplicateInProgress++;
          else whErrors++;
        });
      })
    );
    const whElapsedSec = (performance.now() - whStart) / 1000;

    clearInterval(lockSampler);

    stage = 'recovery';
    // 4. Reveal upstream outcomes for timed-out orders & drain via RecoveryWorker
    for (const resolved of pendingTimeouts) {
      checkMap.set(resolved.agentReference, resolved);
    }
    const worker = new RechargeRecoveryWorker(db, gateway, { config: cfg, requiredWebhookSignature: true });
    const drain = await worker.runCycle();
    // Re-run once to ensure idempotency on zero leftover work
    const drain2 = await worker.runCycle();
    const metrics = await db.getOperationalMetrics();
    const recordedStatements = { ...statements };
    const recordedWrites = { ...writes };
    const journal = await db.verifyLedgerJournal();

    const dbStatsAfter = await inspector?.query('SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()');
    const deadlocksAfter = Number(dbStatsAfter?.rows[0]?.deadlocks ?? 0);

    // Inspect persisted data independently of the gateway's responses and in-memory caches.
    const state: LedgerState | undefined = ledger ? JSON.parse(await readFile(ledger, 'utf8')) : undefined;
    type FinancialRow = {
      agent_reference: string; user_id?: string; status: string; amount_cents: number; currency: string;
      wallet_debited?: boolean; wallet_refunded?: boolean;
    };
    const orders: FinancialRow[] = state
      ? Object.values(state.paymentOrders ?? {}).filter(o => o.agentReference.startsWith('BENCH-')).map(o => ({
          agent_reference: o.agentReference, user_id: o.userId, status: o.status, currency: o.currency,
          wallet_debited: o.walletDebited, wallet_refunded: o.walletRefunded, amount_cents: Money.minorUnits(o.amount)
        }))
      : (await inspector.query(
          "SELECT agent_reference, user_id, status, wallet_debited, wallet_refunded, amount_cents, currency FROM hot_ledger.payment_orders WHERE agent_reference LIKE 'BENCH-%'"
        )).rows;
    const transactions: FinancialRow[] = state
      ? state.transactions.filter(tx => tx.agentReference.startsWith('BENCH-')).map(tx => ({
          agent_reference: tx.agentReference, user_id: tx.userId, status: tx.status, currency: tx.currency,
          amount_cents: Money.minorUnits(tx.amount)
        }))
      : (await inspector.query(
          "SELECT agent_reference, user_id, status, amount_cents, currency FROM hot_ledger.transactions WHERE agent_reference LIKE 'BENCH-%'"
        )).rows;
    const delivered = orders.filter(o => o.status === 'DELIVERED').length;
    const refunded = orders.filter(o => o.status === 'REFUNDED').length;
    const settled = transactions.filter(t => t.status === 'SUCCESS').length;
    const mismatched = new Set<string>();
    function compare(rows: FinancialRow[], wallet: boolean) {
      const remaining = new Map(expectedOrders);
      for (const row of rows) {
        const expected = remaining.get(row.agent_reference);
        const refund = expected?.outcome === 'REFUNDED';
        if (!expected || expected.userId !== row.user_id || Number(row.amount_cents) !== 200 || row.currency !== 'USD'
          || (wallet ? row.status !== expected.outcome || !row.wallet_debited || row.wallet_refunded !== refund
                     : row.status !== (refund ? 'FAILED' : 'SUCCESS'))) mismatched.add(row.agent_reference);
        remaining.delete(row.agent_reference);
      }
      for (const ref of remaining.keys()) mismatched.add(ref);
      return remaining;
    }
    const missingOrders = compare(orders, true);
    const orderMismatches = mismatched.size;
    const missingTransactions = compare(transactions, false);
    let balanceInvariantViolations = 0;
    let workloadBalanceViolations = 0;
    for (const u of users) {
      const net = orders.filter(o => o.user_id === u.id).reduce((sum, o) =>
        sum + Number(o.amount_cents) * (Number(o.wallet_debited) - Number(o.wallet_refunded)), 0);
      const planned = [...expectedOrders.values()].filter(o => o.userId === u.id && o.outcome === 'DELIVERED').length;
      const row = state ? state.users.find(r => r.id === u.id)! : (await db.getUserById(u.id))!;
      const usd = Money.minorUnits(row.walletBalanceUsd);
      const zig = Money.minorUnits(row.walletBalanceZig);
      const funded = u.openUsdCents + u.depUsdCents;
      if (usd !== funded - net || zig !== u.openZigCents || usd < 0 || zig < 0) balanceInvariantViolations++;
      // A missing order and a missing debit can cancel out in the ledger check.
      if (usd !== funded - planned * 200 || zig !== u.openZigCents) workloadBalanceViolations++;
    }

    const heldDuringTimeout = pendingTimeouts.length;
    const diagnostics = [...new Set([...expectedOrders.keys(), ...mismatched])].flatMap(ref => {
      const calls = dispatches.get(ref) ?? 0;
      const attempts = responses.get(ref) ?? [];
      const missing = missingOrders.has(ref);
      const badResponse = unexpected.has(ref) || !acknowledged.has(ref);
      if (!mismatched.has(ref) && calls === 1 && !badResponse && !attempts.some(r => r.status >= 500)) return [];
      return [{ ref, missing, missingTransaction: missingTransactions.has(ref), badResponse, calls, attempts,
        orderStatus: orders.find(o => o.agent_reference === ref)?.status ?? null,
        transactionStatus: transactions.find(t => t.agent_reference === ref)?.status ?? null }];
    });
    const report = {
      phases: Object.fromEntries(Object.entries(samples).map(([name, ms]) =>
        [name, { count: ms.length, p95: pct(ms, 95) }])),
      statements: json ? undefined : recordedStatements,
      snapshotWrites: json ? recordedWrites : undefined,
      store: db.store.driver, tls, simulated: true, uniqueOrders: expectedOrders.size, orderMismatches,
      pool: pg ? Number(process.env.PG_POOL_MAX ?? 20) : null,
      checkout: (db.store as any).checkouts?.metrics, prepared: cfg.preparedLedgerQueries, simulatedDispatches: dispatches.size, diagnostics, readFailures,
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
        confirmedSettledTransactions: settled,
        confirmedDeliveredOrders: delivered,
        confirmedSettlementTps: Math.round((delivered / submitElapsedSec) * 100) / 100,
        heldPendingTimeouts: heldDuringTimeout,
        refundedOrders: refunded,
        http5xxUnexpected: http5xx,
        businessLevelFailures: businessFailures,
        p50Ms: pct(submitLatencies, 50),
        p95Ms: pct(submitLatencies, 95),
        p99Ms: pct(submitLatencies, 99)
      },
      webhookDeposits: {
        count: whLatencies.length,
        errors: whErrors, creditedAccounts: deposits.size, duplicateInProgress,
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
        missingOrders: missingOrders.size, missingTransactions: missingTransactions.size,
        mismatchedReferences: mismatched.size, unexpectedResponses: unexpected.size,
        acknowledged: acknowledged.size, workloadBalanceViolations,
        balanceInvariantViolations,
        journalDiscrepancies: journal.discrepancyCount,
        journalEntries: journal.journalEntries,
        postingCount: journal.postingCount,
        fullLoadCount: db.store instanceof PostgresLedgerStore ? db.store.getFullLoadCount() : null,
        maxObservedLockWaits: pg ? maxLockWaits : null,
        deadlocksDelta: pg ? deadlocksAfter - deadlocksBefore : null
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
    assert.equal(deposits.size, userCount);
    assert.equal(mismatched.size, 0);
    assert.equal(acknowledged.size, 108);
    assert.equal(unexpected.size, 0);
    assert.equal(delivered, 100);
    assert.equal(settled, 100);
    assert.equal(refunded, 8);
    assert.equal(heldDuringTimeout, 4);
    assert.equal(drain.refunded, 4);
    for (const n of Object.values(drain2)) assert.equal(n, 0);
    assert.equal(balanceInvariantViolations, 0);
    assert.equal(workloadBalanceViolations, 0);
    assert.equal(journal.discrepancyCount, 0);
    assert.equal(journal.journalEntries, 154);
    assert.equal(journal.postingCount, 308);
    if (pg) {
      assert.equal(report.integrity.fullLoadCount, 0);
      assert.equal(report.integrity.deadlocksDelta, 0);
    }
    assert.equal(metrics.pendingTransactions, 0);
    assert.equal(metrics.pendingProviderEvents ?? 0, 0);
  } finally {
    await inspector?.end().catch(() => undefined);
    try { await http.close(); }
    finally {
      await pg?.close();
      if (scratch) await rm(scratch, { recursive: true, force: true });
    }
  }
}

runBenchmark().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
