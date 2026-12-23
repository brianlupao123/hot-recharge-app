import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import { RechargeRecoveryWorker } from '../../src/modules/recharges/recoveryWorker';
import { createDatabaseService, type DatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';
import { startTempPostgres } from '../helpers/tempPostgres';

const ECO_SECRET = 'batch14-eco-secret-only-local';
const ONE_SECRET = 'batch14-one-secret-only-local';
const JWT_SECRET = 'batch14-jwt-secret-only-local';

function sign(body: unknown, secret: string) {
  return createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');
}

async function withDriver(
  driver: 'json' | 'postgres',
  name: string,
  fn: (ctx: {
    db: DatabaseService;
    reopen: () => DatabaseService;
    cfg: ReturnType<typeof readConfig>;
    pgUrl?: string;
  }) => Promise<void>
) {
  if (driver === 'json') {
    const dir = await mkdtemp(join(tmpdir(), `hot-b14-${name}-`));
    const ledgerPath = join(dir, 'ledger.json');
    const cfg = readConfig({
      NODE_ENV: 'test',
      STORE_DRIVER: 'json',
      LEDGER_PATH: ledgerPath,
      JWT_SECRET,
      ECOCASH_WEBHOOK_SECRET: ECO_SECRET,
      ONEMONEY_WEBHOOK_SECRET: ONE_SECRET,
      HOT_RECHARGE_API_TOKEN: 'synthetic-local-only'
    });
    const reopen = () => createDatabaseService(cfg);
    const db = reopen();
    try {
      await fn({ db, reopen, cfg });
    } finally {
      await db.store.close();
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
    return;
  }

  const pg = await startTempPostgres(`hot_b14_${name.replace(/[^a-z0-9]/gi, '_')}`);
  assert.ok(pg, 'PostgreSQL 16 must be available for BATCH-14 callback recovery tests (never skip).');
  const cfg = readConfig({
    NODE_ENV: 'test',
    STORE_DRIVER: 'postgres',
    DATABASE_URL: pg.url,
    DATABASE_SSL: 'false',
    JWT_SECRET,
    ECOCASH_WEBHOOK_SECRET: ECO_SECRET,
    ONEMONEY_WEBHOOK_SECRET: ONE_SECRET,
    HOT_RECHARGE_API_TOKEN: 'synthetic-local-only'
  });
  const reopen = () => createDatabaseService(cfg);
  const db = reopen();
  try {
    await fn({ db, reopen, cfg, pgUrl: pg.url });
  } finally {
    await db.store.close().catch(() => undefined);
    await pg.close().catch(() => undefined);
  }
}

for (const driver of ['json', 'postgres'] as const) {
  test(`BATCH-14 [${driver}] FIN-002 transient lookup, credit failure, replay, restart recovery, and duplicate safety`, async () => {
    await withDriver(driver, 'fin002', async ({ db, reopen, cfg }) => {
      const user = await db.registerUser('Callback User', '0770002001', 'cb001@example.invalid', '654321');
      await db.depositUserBalance(user.id, 4, 'USD');

      let completeCalls = 0;
      const gateway = {
        getAuthStatus: () => ({ mode: 'LIVE_HOT_V3' as const }),
        getProducts: async () => [{ productId: 41, accountTypeId: 4, currency: 'USD' as const, name: 'ZETDC USD' }],
        completeReservedRecharge: async (ref: string) => {
          completeCalls++;
          return {
            reference: 'HOT-COMP-' + ref,
            agentReference: ref,
            status: 'SUCCESS' as const,
            message: 'Fulfilled',
            amount: 3,
            currency: 'USD' as const,
            target: '04192837461',
            token: '1111-2222-3333-4444-5555',
            timestamp: new Date().toISOString()
          };
        },
        checkTransaction: async () => undefined
      } as any;

      const http = await startHttp(createApp({ config: cfg, database: db, gateway }));
      try {
        // 1. Exact Codex FIN-002 reproduction: transient lookup failure after event claim -> 500 -> replay credits USD 2 -> $6!
        const evt1 = { referenceCode: 'B14-RETRY-ONE', transactionStatus: 'COMPLETED', amount: 2, currency: 'USD', userId: user.id };
        const sig1 = { 'X-EcoCash-Signature': sign(evt1, ECO_SECRET) };
        const origGetUser = db.getUserById.bind(db);
        db.getUserById = async () => {
          throw new Error('synthetic temporary lookup outage');
        };
        const first = await http.request('/api/webhooks/ecocash', evt1, sig1);
        db.getUserById = origGetUser;
        assert.equal(first.status, 500);
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 4);

        const metricsDuringOutage = await db.getOperationalMetrics();
        assert.ok((metricsDuringOutage.pendingProviderEvents ?? 0) >= 1, 'Incomplete event must surface in operational metrics');

        const replay = await http.request('/api/webhooks/ecocash', evt1, sig1);
        assert.equal(replay.status, 200);
        assert.equal(Boolean(replay.data.duplicate), false);
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 6, 'Replay must apply missing USD 2 deposit');

        // Exact duplicate after PROCESSED leaves balance at $6.00
        const dup = await http.request('/api/webhooks/ecocash', evt1, sig1);
        assert.equal(dup.status, 200);
        assert.equal(dup.data.duplicate, true);
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 6);

        // 2. Failure during wallet credit leaves event RETRY_PENDING; recovery worker applies credit once after restart -> $8
        const evt2 = { referenceCode: 'B14-CREDIT-FAIL', transactionStatus: 'COMPLETED', amount: 2, currency: 'USD', userId: user.id };
        const sig2 = { 'X-EcoCash-Signature': sign(evt2, ECO_SECRET) };
        const origComplete = db.completeProviderEventWithEffects.bind(db);
        db.completeProviderEventWithEffects = async () => {
          throw new Error('synthetic failure during atomic wallet credit');
        };
        const failCredit = await http.request('/api/webhooks/ecocash', evt2, sig2);
        db.completeProviderEventWithEffects = origComplete;
        assert.equal(failCredit.status, 500);
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 6);

        const restartedDb = reopen();
        try {
          const worker = new RechargeRecoveryWorker(restartedDb, gateway, { config: cfg, requiredWebhookSignature: true });
          const rec = await worker.runCycle();
          assert.equal(rec.eventsRecovered, 1);
          assert.equal((await restartedDb.getUserById(user.id))?.walletBalanceUsd, 8);
          assert.equal((await restartedDb.getOperationalMetrics()).pendingProviderEvents, 0);

          // 3. Abandoned PROCESSING lease (simulating crash mid-handler) recovered after lease expiry without double credit
          const staleEvt = {
            eventKey: 'ecocash:B14-ABANDONED:PAID',
            provider: 'ecocash' as const,
            providerReference: 'B14-ABANDONED',
            userId: user.id,
            amount: 1,
            currency: 'USD' as const,
            receivedAt: new Date(Date.now() - 120_000).toISOString(),
            outcome: 'PAID',
            payloadSummary: { rawStatus: 'COMPLETED', amount: 1, currency: 'USD', userId: user.id }
          };
          await restartedDb.claimProviderEvent(staleEvt, 'DEAD-GW-1', 1000, new Date(Date.now() - 120_000).toISOString());
          const recAbandoned = await worker.runCycle(new Date().toISOString());
          assert.equal(recAbandoned.eventsRecovered, 1);
          assert.equal((await restartedDb.getUserById(user.id))?.walletBalanceUsd, 9);

          // 4. Failure immediately after event receipt (status RECEIVED) recovered cleanly
          await restartedDb.recordProviderEvent({
            eventKey: 'onemoney:B14-RECEIVED-ONLY:PAID',
            provider: 'onemoney',
            providerReference: 'B14-RECEIVED-ONLY',
            userId: user.id,
            amount: 1,
            currency: 'USD',
            receivedAt: new Date().toISOString(),
            outcome: 'PAID',
            payloadSummary: { rawStatus: 'SUCCESS', amount: 1, currency: 'USD', userId: user.id }
          });
          const recRecv = await worker.runCycle();
          assert.equal(recRecv.eventsRecovered, 1);
          assert.equal((await restartedDb.getUserById(user.id))?.walletBalanceUsd, 10);
        } finally {
          if (restartedDb.store !== db.store) await restartedDb.store.close().catch(() => undefined);
        }

        // 5. Reservation settlement NEVER credits spendable wallet balance alongside fulfillment
        const resRef = 'B14-LIVE-RES';
        const nowIso = new Date().toISOString();
        await db.saveTransaction({
          id: 'TXN-' + resRef,
          userId: user.id,
          reference: resRef,
          agentReference: resRef,
          productId: 41,
          productName: 'ZETDC USD',
          target: '04192837461',
          amount: 3,
          currency: 'USD',
          accountTypeId: 4,
          receiptNumber: 'REC-' + resRef,
          status: 'RESERVED',
          vatRate: 0,
          vatAmount: 0,
          timestamp: nowIso
        });
        await db.saveReservation({
          reference: resRef,
          productId: 41,
          target: '04192837461',
          amount: 3,
          currency: 'USD',
          reservedAt: nowIso,
          expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
          status: 'RESERVED'
        });
        await db.upsertPaymentOrder({
          orderId: 'PAY-' + resRef,
          agentReference: 'PAY-' + resRef,
          userId: user.id,
          purpose: 'recharge_settlement',
          paymentMethod: 'EcoCash',
          amount: 3,
          currency: 'USD',
          accountTypeId: 3,
          status: 'COLLECTION_PENDING',
          rechargeReference: resRef,
          walletDebited: false,
          walletRefunded: false,
          createdAt: nowIso,
          updatedAt: nowIso
        });
        const setEvt = { referenceCode: 'B14-SETTLE-ECO', clientCorrelator: 'PAY-' + resRef, transactionStatus: 'COMPLETED', amount: 3, currency: 'USD' };
        const setRes = await http.request('/api/webhooks/ecocash', setEvt, { 'X-EcoCash-Signature': sign(setEvt, ECO_SECRET) });
        assert.equal(setRes.status, 200);
        assert.equal(completeCalls, 1);
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 10, 'Settlement must NOT credit wallet balance on top of fulfillment');
        assert.equal((await db.getTransactionByReference(resRef))?.status, 'SUCCESS');
      } finally {
        await http.close();
      }
    });
  });

  test(`BATCH-14 [${driver}] concurrent callbacks, two instances, conflicts, unknown user, bad sig, and out-of-order transitions`, async () => {
    await withDriver(driver, 'edges', async ({ db, reopen, cfg }) => {
      const user = await db.registerUser('Edge User', '0770002002', 'edge@example.invalid', '654321');
      await db.depositUserBalance(user.id, 10, 'USD');

      const gateway = {
        getAuthStatus: () => ({ mode: 'LIVE_HOT_V3' as const }),
        getProducts: async () => [],
        checkTransaction: async () => undefined
      } as any;

      const dbB = reopen();
      const httpA = await startHttp(createApp({ config: cfg, database: db, gateway }));
      const httpB = await startHttp(createApp({ config: cfg, database: dbB, gateway }));

      try {
        // 1. Bad signature rejected (401) before any event write
        const bad = { referenceCode: 'B14-BAD-SIG', transactionStatus: 'COMPLETED', amount: 5, currency: 'USD', userId: user.id };
        const badRes = await httpA.request('/api/webhooks/ecocash', bad, { 'X-EcoCash-Signature': '0'.repeat(64) });
        assert.equal(badRes.status, 401);

        // 2. Concurrent duplicate callbacks across two gateway instances -> credited EXACTLY once ($10 -> $13)
        const shared = { referenceCode: 'B14-TWO-GW', transactionStatus: 'COMPLETED', amount: 3, currency: 'USD', userId: user.id };
        const sigShared = { 'X-EcoCash-Signature': sign(shared, ECO_SECRET) };
        const burst = await Promise.all([
          httpA.request('/api/webhooks/ecocash', shared, sigShared),
          httpB.request('/api/webhooks/ecocash', shared, sigShared),
          httpA.request('/api/webhooks/ecocash', shared, sigShared),
          httpB.request('/api/webhooks/ecocash', shared, sigShared)
        ]);
        assert.ok(burst.every(r => r.status === 200 || r.status === 503));
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 13);

        // 3. Out-of-order: PENDING then PAID then FAILED -> balance stays $16, FAILED routed to MANUAL_REVIEW
        const baseRef = 'B14-OOO-1';
        const pEvt = { referenceCode: baseRef, transactionStatus: 'PENDING', amount: 3, currency: 'USD', userId: user.id };
        await httpA.request('/api/webhooks/ecocash', pEvt, { 'X-EcoCash-Signature': sign(pEvt, ECO_SECRET) });
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 13);

        const okEvt = { referenceCode: baseRef, transactionStatus: 'COMPLETED', amount: 3, currency: 'USD', userId: user.id };
        const okRes = await httpA.request('/api/webhooks/ecocash', okEvt, { 'X-EcoCash-Signature': sign(okEvt, ECO_SECRET) });
        assert.equal(okRes.status, 200);
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 16);

        const failEvt = { referenceCode: baseRef, transactionStatus: 'FAILED', amount: 3, currency: 'USD', userId: user.id };
        await httpA.request('/api/webhooks/ecocash', failEvt, { 'X-EcoCash-Signature': sign(failEvt, ECO_SECRET) });
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 16);
        assert.ok((await db.getOperationalMetrics()).manualReviewProviderEvents! >= 1);

        // 4. Conflicting amount on existing event -> 400 + MANUAL_REVIEW (no credit)
        await db.recordProviderEvent({
          eventKey: 'ecocash:B14-CONFLICT-AMT:PAID',
          provider: 'ecocash',
          providerReference: 'B14-CONFLICT-AMT',
          userId: user.id,
          amount: 5,
          currency: 'USD',
          receivedAt: new Date().toISOString(),
          outcome: 'PAID',
          status: 'RETRY_PENDING'
        });
        const conflictBody = { referenceCode: 'B14-CONFLICT-AMT', transactionStatus: 'COMPLETED', amount: 9, currency: 'USD', userId: user.id };
        const confRes = await httpA.request('/api/webhooks/ecocash', conflictBody, { 'X-EcoCash-Signature': sign(conflictBody, ECO_SECRET) });
        assert.equal(confRes.status, 400);
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 16);

        // 5. Unknown customer -> 400 + MANUAL_REVIEW (never silently drops or retries forever)
        const unk = { referenceCode: 'B14-UNKNOWN-USER', transactionStatus: 'COMPLETED', amount: 2, currency: 'USD', userId: 'USR-DOES-NOT-EXIST' };
        const unkRes = await httpA.request('/api/webhooks/ecocash', unk, { 'X-EcoCash-Signature': sign(unk, ECO_SECRET) });
        assert.equal(unkRes.status, 400);
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 16);
        assert.ok((await db.listRecoverableProviderEvents()).every(e => e.providerReference !== 'B14-UNKNOWN-USER'));

        // 6. Duplicate PAID callback after order was already REFUNDED -> audited without double credit
        const refOrdId = 'ORD-B14-REFUNDED';
        const nowIso = new Date().toISOString();
        await db.upsertPaymentOrder({
          orderId: refOrdId,
          agentReference: refOrdId,
          userId: user.id,
          purpose: 'deposit',
          paymentMethod: 'OneMoney',
          amount: 4,
          currency: 'USD',
          accountTypeId: 3,
          status: 'REFUNDED',
          walletDebited: true,
          walletRefunded: true,
          createdAt: nowIso,
          updatedAt: nowIso
        });
        const afterRef = { reference: 'B14-AFTER-REF', agentReference: refOrdId, status: 'SUCCESS', amount: 4, currency: 'USD', userId: user.id };
        await httpA.request('/api/webhooks/onemoney', afterRef, { 'X-OneMoney-Signature': sign(afterRef, ONE_SECRET) });
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 16);

        const excs = await db.listRecoveryExceptions(50);
        assert.ok(excs.some(e => e.category === 'CONFLICTING_PROVIDER_CALLBACK'));
        assert.ok(excs.some(e => e.category === 'PROVIDER_EVENT_MANUAL_REVIEW'));

        // 7. Delayed callback after reservation expiry -> wallet refund once, never fulfills expired order
        const expRef = 'B14-EXP-RES';
        await db.saveTransaction({
          id: 'TXN-' + expRef,
          userId: user.id,
          reference: expRef,
          agentReference: expRef,
          productId: 41,
          productName: 'ZETDC USD',
          target: '04192837461',
          amount: 2,
          currency: 'USD',
          accountTypeId: 4,
          receiptNumber: 'REC-' + expRef,
          status: 'RESERVED',
          vatRate: 0,
          vatAmount: 0,
          timestamp: nowIso
        });
        await db.saveReservation({
          reference: expRef,
          productId: 41,
          target: '04192837461',
          amount: 2,
          currency: 'USD',
          reservedAt: nowIso,
          expiresAt: new Date(Date.now() - 60_000).toISOString(),
          status: 'RESERVED'
        });
        const late = { referenceCode: 'B14-LATE-EXP', clientCorrelator: expRef, transactionStatus: 'COMPLETED', amount: 2, currency: 'USD' };
        const lateRes = await httpA.request('/api/webhooks/ecocash', late, { 'X-EcoCash-Signature': sign(late, ECO_SECRET) });
        assert.equal(lateRes.status, 200);
        assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 18);
      } finally {
        await httpA.close();
        await httpB.close();
      }
    });
  });
}

test('BATCH-14 migration 005 reversible rollback and re-apply on PostgreSQL 16', async () => {
  const pg = await startTempPostgres('hot_b14_mig005');
  assert.ok(pg, 'PostgreSQL 16 must be available for migration 005 rollback verification.');
  const cfg = readConfig({
    NODE_ENV: 'test',
    STORE_DRIVER: 'postgres',
    DATABASE_URL: pg.url,
    DATABASE_SSL: 'false',
    JWT_SECRET
  });
  const db = createDatabaseService(cfg);
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: pg.url, max: 2 });
  try {
    await db.getOperationalMetrics();
    const downSql = await readFile(resolve(__dirname, '../../migrations/005_provider_event_lifecycle_and_recovery.down.sql'), 'utf8');
    const upSql = await readFile(resolve(__dirname, '../../migrations/005_provider_event_lifecycle_and_recovery.sql'), 'utf8');
    await pool.query('BEGIN');
    await pool.query(downSql);
    await pool.query('COMMIT');
    const gone = await pool.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema='hot_ledger' AND table_name='provider_events' AND column_name='lease_owner'`
    );
    assert.equal(gone.rows.length, 0);
    await pool.query('BEGIN');
    await pool.query(upSql);
    await pool.query('COMMIT');
    const back = await pool.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema='hot_ledger' AND table_name='provider_events' AND column_name='lease_owner'`
    );
    assert.equal(back.rows.length, 1);
  } finally {
    await pool.end().catch(() => undefined);
    await db.store.close().catch(() => undefined);
    await pg.close().catch(() => undefined);
  }
});
