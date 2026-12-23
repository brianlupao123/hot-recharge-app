import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import type { RechargeRequest, RechargeResponse } from '../../src/domain/entities/hotV3';
import { HttpError } from '../../src/middleware/errorHandler';
import { RechargeRecoveryWorker } from '../../src/modules/recharges/recoveryWorker';
import { RechargeService } from '../../src/modules/recharges/service';
import { createDatabaseService, type DatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';
import { startTempPostgres } from '../helpers/tempPostgres';

const JWT_SECRET = 'batch15-pause-jwt-secret';
const ECO_SECRET = 'batch15-eco-secret';

function sign(body: unknown, secret: string) {
  return createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');
}

async function withDriver(
  driver: 'json' | 'postgres',
  name: string,
  fn: (ctx: { db: DatabaseService; reopen: () => DatabaseService; cfg: ReturnType<typeof readConfig> }) => Promise<void>
) {
  if (driver === 'json') {
    const dir = await mkdtemp(join(tmpdir(), `hot-b15-${name}-`));
    const ledgerPath = join(dir, 'ledger.json');
    const cfg = readConfig({
      NODE_ENV: 'test',
      STORE_DRIVER: 'json',
      LEDGER_PATH: ledgerPath,
      JWT_SECRET,
      ECOCASH_WEBHOOK_SECRET: ECO_SECRET,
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

  const pg = await startTempPostgres(`hot_b15_${name.replace(/[^a-z0-9]/gi, '_')}`);
  assert.ok(pg, 'PostgreSQL 16 must be available for BATCH-15 pause/idempotency tests (never skip).');
  const cfg = readConfig({
    NODE_ENV: 'test',
    STORE_DRIVER: 'postgres',
    DATABASE_URL: pg.url,
    DATABASE_SSL: 'false',
    JWT_SECRET,
    ECOCASH_WEBHOOK_SECRET: ECO_SECRET,
    HOT_RECHARGE_API_TOKEN: 'synthetic-local-only'
  });
  const reopen = () => createDatabaseService(cfg);
  const db = reopen();
  try {
    await fn({ db, reopen, cfg });
  } finally {
    await db.store.close().catch(() => undefined);
    await pg.close().catch(() => undefined);
  }
}

for (const driver of ['json', 'postgres'] as const) {
  test(`BATCH-15 [${driver}] FIN-003 pre-dispatch pause retryability, restart, cycles, and simultaneous pause race`, async () => {
    await withDriver(driver, 'fin003', async ({ db, reopen, cfg }) => {
      const user = await db.registerUser('Pause User', '0770003001', 'pause001@example.invalid', '654321');
      await db.depositUserBalance(user.id, 20, 'USD');

      let carrierCalls = 0;
      let carrierMode: 'OK' | 'TIMEOUT' | 'UPSTREAM_503' = 'OK';
      let checkOutcome: RechargeResponse | undefined;
      const gateway = {
        getAuthStatus: () => ({ mode: 'LIVE_HOT_V3' as const }),
        getProducts: async () => [{ productId: 100, accountTypeId: 3, currency: 'USD' as const, name: 'USD Airtime', minAmount: 0.5, maxAmount: 500 }],
        recharge: async (req: RechargeRequest) => {
          carrierCalls++;
          if (carrierMode === 'TIMEOUT') {
            const err: any = new Error('Gateway read timeout');
            err.code = 'ETIMEDOUT';
            throw err;
          }
          if (carrierMode === 'UPSTREAM_503') {
            throw new HttpError(503, 'Upstream carrier temporarily unavailable after dispatch');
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
        checkTransaction: async () => checkOutcome
      } as any;

      const svc = new RechargeService(db, gateway, user.id);

      // 1. Exact Codex FIN-003 reproduction: pause -> 503 PURCHASES_PAUSED -> resume -> same ref succeeds!
      const ref1 = 'B15-PAUSE-RETRY';
      const req1 = { agentReference: ref1, productId: 100, currency: 'USD' as const, amount: 2, target: '0770003001', paymentMethod: 'Wallet' as const };
      await db.setSystemControls({ purchasesPaused: true, pauseReason: 'Temporary test pause' });
      await assert.rejects(
        () => svc.submit(req1),
        (err: any) => err instanceof HttpError && err.status === 503 && err.code === 'PURCHASES_PAUSED' && err.retryable === true
      );
      // Duplicate requests while paused also return 503 with zero debit and zero carrier calls
      await assert.rejects(
        () => svc.submit(req1),
        (err: any) => err instanceof HttpError && err.status === 503 && err.code === 'PURCHASES_PAUSED'
      );
      assert.equal(carrierCalls, 0);
      assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 20);
      assert.equal(await db.getPaymentOrder(ref1), undefined);

      // Resume -> retry SAME reference after restart succeeds once (1 debit, 1 carrier call)
      await db.setSystemControls({ purchasesPaused: false });
      const restarted = reopen();
      try {
        const svc2 = new RechargeService(restarted, gateway, user.id);
        const resumed = await svc2.submit(req1);
        assert.equal(resumed.success, true);
        assert.equal(carrierCalls, 1);
        assert.equal((await restarted.getUserById(user.id))?.walletBalanceUsd, 18);

        // 2. Existing confirmed transaction replays 200 idempotent EVEN WHILE PAUSED!
        await restarted.setSystemControls({ purchasesPaused: true, pauseReason: 'Maintenance pause #2' });
        const replayPaused = await svc2.submit(req1);
        assert.equal(replayPaused.idempotent, true);
        assert.equal(carrierCalls, 1);
        assert.equal((await restarted.getUserById(user.id))?.walletBalanceUsd, 18);

        // 3. Repeated pause/resume cycles with same reference
        const refCycle = 'B15-MULTI-CYCLE';
        const reqCycle = { ...req1, agentReference: refCycle, amount: 1 };
        await assert.rejects(() => svc2.submit(reqCycle), (e: any) => e.status === 503);
        await restarted.setSystemControls({ purchasesPaused: false });
        await restarted.setSystemControls({ purchasesPaused: true, pauseReason: 'Second pause' });
        await assert.rejects(() => svc2.submit(reqCycle), (e: any) => e.status === 503);
        await restarted.setSystemControls({ purchasesPaused: false });
        const cycleOk = await svc2.submit(reqCycle);
        assert.equal(cycleOk.success, true);
        assert.equal((await restarted.getUserById(user.id))?.walletBalanceUsd, 17);

        // 4. Same reference with changed transaction details -> 409 mismatch
        await assert.rejects(
          () => svc2.submit({ ...reqCycle, amount: 9 }),
          (e: any) => e instanceof HttpError && e.status === 409
        );

        // 5. Genuine upstream HTTP 503 AFTER possible dispatch MUST preserve idempotency claim & funds!
        const refUp503 = 'B15-UPSTREAM-503';
        carrierMode = 'UPSTREAM_503';
        await assert.rejects(
          () => svc2.submit({ ...req1, agentReference: refUp503, amount: 3 }),
          (e: any) => e instanceof HttpError && e.status === 503
        );
        assert.equal((await restarted.getUserById(user.id))?.walletBalanceUsd, 14, 'Post-dispatch 503 must hold funds');
        const callsAfter503 = carrierCalls;
        await assert.rejects(
          () => svc2.submit({ ...req1, agentReference: refUp503, amount: 3 }),
          (e: any) => e instanceof HttpError && e.status === 409 && /pending/i.test(e.message)
        );
        assert.equal(carrierCalls, callsAfter503, 'Post-dispatch uncertain 503 must never re-dispatch');

        // 6. Provider timeout returning uncertain outcome also retains duplicate protection
        const refTimeout = 'B15-TIMEOUT';
        carrierMode = 'TIMEOUT';
        await assert.rejects(
          () => svc2.submit({ ...req1, agentReference: refTimeout, amount: 2 }),
          (e: any) => e instanceof HttpError && e.status === 502
        );
        assert.equal((await restarted.getUserById(user.id))?.walletBalanceUsd, 12);
        await assert.rejects(
          () => svc2.submit({ ...req1, agentReference: refTimeout, amount: 2 }),
          (e: any) => e instanceof HttpError && e.status === 409
        );

        // 7. Subsequent independent transaction succeeds cleanly while earlier refs are pending
        carrierMode = 'OK';
        const indep = await svc2.submit({ ...req1, agentReference: 'B15-INDEP-OK', amount: 1 });
        assert.equal(indep.success, true);
        assert.equal((await restarted.getUserById(user.id))?.walletBalanceUsd, 11);

        // 8. Pause again: status queries, webhooks, recovery worker & refunds STILL operate cleanly!
        await restarted.setSystemControls({ purchasesPaused: true, pauseReason: 'Audit pause' });
        const statusWhilePaused = await svc2.transaction(refUp503);
        assert.equal(statusWhilePaused.status, 'PENDING');

        const depDb = reopen();
        const http = await startHttp(createApp({ config: cfg, database: depDb, gateway }));
        try {
          const dep = { referenceCode: 'B15-DEP-WHILE-PAUSED', transactionStatus: 'COMPLETED', amount: 5, currency: 'USD', userId: user.id };
          const depRes = await http.request('/api/webhooks/ecocash', dep, { 'X-EcoCash-Signature': sign(dep, ECO_SECRET) });
          assert.equal(depRes.status, 200);
          assert.equal((await restarted.getUserById(user.id))?.walletBalanceUsd, 16);
        } finally {
          await http.close();
        }

        checkOutcome = {
          reference: 'HOT-FAIL-503',
          agentReference: refUp503,
          status: 'FAILED',
          message: 'Carrier confirmed decline while paused',
          amount: 3,
          currency: 'USD',
          target: '0770003001',
          timestamp: new Date().toISOString()
        };
        const worker = new RechargeRecoveryWorker(restarted, gateway, { config: cfg, requiredWebhookSignature: true });
        const rec = await worker.runCycle();
        assert.ok(rec.refunded >= 1);
        assert.equal((await restarted.getUserById(user.id))?.walletBalanceUsd, 21, 'Both confirmed-failed orders refunded once');

        // 9. Simultaneous pause + purchase race never produces debit after pause commits or stranded key
        await restarted.setSystemControls({ purchasesPaused: false });
        const raceRef = 'B15-RACE-PAUSE';
        const raceOutcomes = await Promise.allSettled([
          svc2.submit({ ...req1, agentReference: raceRef, amount: 1 }),
          restarted.setSystemControls({ purchasesPaused: true, pauseReason: 'Concurrent pause' })
        ]);
        const purchaseOutcome = raceOutcomes[0];
        if (purchaseOutcome.status === 'rejected') {
          assert.equal((purchaseOutcome.reason as HttpError).status, 503);
          assert.equal((await restarted.getUserById(user.id))?.walletBalanceUsd, 21);
          await restarted.setSystemControls({ purchasesPaused: false });
          const after = await svc2.submit({ ...req1, agentReference: raceRef, amount: 1 });
          assert.equal(after.success, true);
          assert.equal((await restarted.getUserById(user.id))?.walletBalanceUsd, 20);
        } else {
          assert.equal(purchaseOutcome.value.success, true);
          assert.equal((await restarted.getUserById(user.id))?.walletBalanceUsd, 20);
        }
      } finally {
        if (restarted.store !== db.store) await restarted.store.close().catch(() => undefined);
      }
    });
  });
}
