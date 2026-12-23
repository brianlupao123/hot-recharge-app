import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import type { RechargeRequest, RechargeResponse } from '../../src/domain/entities/hotV3';
import { Money } from '../../src/domain/value-objects/Money';
import { PostgresLedgerStore } from '../../src/infrastructure/persistence/postgresLedgerStore';
import { RechargeRecoveryWorker } from '../../src/modules/recharges/recoveryWorker';
import { RechargeService } from '../../src/modules/recharges/service';
import { createDatabaseService, type DatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';
import { startTempPostgres } from '../helpers/tempPostgres';

const JWT_SECRET = 'batch16-integrity-jwt-secret';
const ECO_SECRET = 'batch16-integrity-eco-secret';

function sign(body: unknown, secret: string) {
  return createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');
}

async function withDriver(
  driver: 'json' | 'postgres',
  name: string,
  fn: (ctx: { db: DatabaseService; reopen: () => DatabaseService; cfg: ReturnType<typeof readConfig> }) => Promise<void>
) {
  if (driver === 'json') {
    const dir = await mkdtemp(join(tmpdir(), `hot-b16-${name}-`));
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

  const pg = await startTempPostgres(`hot_b16_${name.replace(/[^a-z0-9]/gi, '_')}`);
  assert.ok(pg, 'PostgreSQL 16 must be available for BATCH-16 financial integrity verification (never skip).');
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
  test(`BATCH-16 [${driver}] multi-customer USD/ZiG invariants, concurrent workers, chaos recovery, and zero cross-currency leak`, async () => {
    await withDriver(driver, 'invariants', async ({ db, reopen, cfg }) => {
      const uUsd = await db.registerUser('Acct USD', '0770004001', 'usd16@example.invalid', '654321');
      const uZig = await db.registerUser('Acct ZiG', '0770004002', 'zig16@example.invalid', '654321');

      const openingUsdCents = Money.minorUnits(20);
      const openingZigCents = Money.minorUnits(500);
      await db.depositUserBalance(uUsd.id, 20, 'USD');
      await db.depositUserBalance(uZig.id, 500, 'ZiG');

      let confirmedDepositUsdCents = 0;
      let confirmedDepositZigCents = 0;
      let committedDebitUsdCents = 0;
      let committedDebitZigCents = 0;
      let refundUsdCents = 0;
      let refundZigCents = 0;

      const settledRefs = new Set<string>();
      const checkMap = new Map<string, RechargeResponse>();
      const carrierCallsByRef = new Map<string, number>();

      const gateway = {
        getAuthStatus: () => ({ mode: 'LIVE_HOT_V3' as const }),
        getProducts: async (productId?: number) => {
          const all = [
            { productId: 100, accountTypeId: 3, currency: 'USD' as const, name: 'USD Airtime', minAmount: 0.5, maxAmount: 500 },
            { productId: 200, accountTypeId: 1, currency: 'ZiG' as const, name: 'ZiG Airtime', minAmount: 1, maxAmount: 5000 }
          ];
          return productId ? all.filter(p => p.productId === productId) : all;
        },
        recharge: async (req: RechargeRequest) => {
          carrierCallsByRef.set(req.agentReference, (carrierCallsByRef.get(req.agentReference) ?? 0) + 1);
          if (req.agentReference.includes('DECLINE')) {
            return {
              reference: 'HOT-' + req.agentReference,
              agentReference: req.agentReference,
              status: 'FAILED' as const,
              message: 'Carrier declined',
              amount: req.amount,
              currency: req.currency,
              target: req.target,
              timestamp: new Date().toISOString()
            };
          }
          if (req.agentReference.includes('LOST')) {
            const err: any = new Error('Lost carrier response');
            err.code = 'ECONNRESET';
            throw err;
          }
          assert.ok(!settledRefs.has(req.agentReference), `Double fulfillment detected for ${req.agentReference}`);
          settledRefs.add(req.agentReference);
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

      const sUsd = new RechargeService(db, gateway, uUsd.id);
      const sZig = new RechargeService(db, gateway, uZig.id);

      // 1. Concurrent deposits (duplicate signed webhooks) in USD and ZiG
      const httpDb = reopen();
      const http = await startHttp(createApp({ config: cfg, database: httpDb, gateway }));
      try {
        const depUsd = { referenceCode: 'B16-DEP-USD', transactionStatus: 'COMPLETED', amount: 10, currency: 'USD', userId: uUsd.id };
        const depZig = { referenceCode: 'B16-DEP-ZIG', transactionStatus: 'COMPLETED', amount: 200, currency: 'ZiG', userId: uZig.id };
        await Promise.all([
          http.request('/api/webhooks/ecocash', depUsd, { 'X-EcoCash-Signature': sign(depUsd, ECO_SECRET) }),
          http.request('/api/webhooks/ecocash', depUsd, { 'X-EcoCash-Signature': sign(depUsd, ECO_SECRET) }),
          http.request('/api/webhooks/ecocash', depZig, { 'X-EcoCash-Signature': sign(depZig, ECO_SECRET) }),
          http.request('/api/webhooks/ecocash', depZig, { 'X-EcoCash-Signature': sign(depZig, ECO_SECRET) })
        ]);
        confirmedDepositUsdCents += Money.minorUnits(10);
        confirmedDepositZigCents += Money.minorUnits(200);
      } finally {
        await http.close();
      }

      // 2. Concurrent multi-customer purchases, duplicates, declines, lost responses, and overspend attempts
      const results = await Promise.allSettled([
        sUsd.submit({ agentReference: 'B16-USD-DUP', productId: 100, currency: 'USD', amount: 5, target: '0770004001', paymentMethod: 'Wallet' }),
        sUsd.submit({ agentReference: 'B16-USD-DUP', productId: 100, currency: 'USD', amount: 5, target: '0770004001', paymentMethod: 'Wallet' }),
        sUsd.submit({ agentReference: 'B16-USD-DECLINE', productId: 100, currency: 'USD', amount: 4, target: '0770004001', paymentMethod: 'Wallet' }),
        sUsd.submit({ agentReference: 'B16-USD-LOST-1', productId: 100, currency: 'USD', amount: 6, target: '0770004001', paymentMethod: 'Wallet' }),
        sUsd.submit({ agentReference: 'B16-USD-OVER', productId: 100, currency: 'USD', amount: 99, target: '0770004001', paymentMethod: 'Wallet' }),
        sZig.submit({ agentReference: 'B16-ZIG-OK-1', productId: 200, currency: 'ZiG', amount: 150, target: '0770004002', paymentMethod: 'Wallet' }),
        sZig.submit({ agentReference: 'B16-ZIG-DECLINE', productId: 200, currency: 'ZiG', amount: 80, target: '0770004002', paymentMethod: 'Wallet' }),
        sZig.submit({ agentReference: 'B16-ZIG-LOST-1', productId: 200, currency: 'ZiG', amount: 50, target: '0770004002', paymentMethod: 'Wallet' })
      ]);
      assert.equal(results[0].status, 'fulfilled');
      assert.equal(results[1].status, 'fulfilled');
      assert.equal(results[2].status, 'fulfilled'); // declined returns FAILED cleanly + refunded
      assert.equal(results[3].status, 'rejected'); // lost response held
      assert.equal(results[4].status, 'rejected'); // insufficient funds
      assert.equal(results[5].status, 'fulfilled');
      assert.equal(results[6].status, 'fulfilled');
      assert.equal(results[7].status, 'rejected'); // lost response held

      committedDebitUsdCents += Money.minorUnits(5) + Money.minorUnits(4) + Money.minorUnits(6);
      refundUsdCents += Money.minorUnits(4); // declined refunded atomically
      committedDebitZigCents += Money.minorUnits(150) + Money.minorUnits(80) + Money.minorUnits(50);
      refundZigCents += Money.minorUnits(80);

      // 3. Inject refund interruption on a pre-existing FAILED resolution -> concurrent recovery workers finish cleanly once
      checkMap.set('B16-USD-LOST-1', {
        reference: 'HOT-LOST-FAIL',
        agentReference: 'B16-USD-LOST-1',
        status: 'FAILED',
        message: 'Confirmed upstream failure',
        amount: 6,
        currency: 'USD',
        target: '0770004001',
        timestamp: new Date().toISOString()
      });
      checkMap.set('B16-ZIG-LOST-1', {
        reference: 'HOT-ZIG-LOST-OK',
        agentReference: 'B16-ZIG-LOST-1',
        status: 'SUCCESS',
        message: 'Confirmed upstream success',
        amount: 50,
        currency: 'ZiG',
        target: '0770004002',
        receiptNumber: 'REC-ZIG-LOST-1',
        timestamp: new Date().toISOString()
      });

      const dbWorkerA = reopen();
      const dbWorkerB = reopen();
      const workerA = new RechargeRecoveryWorker(dbWorkerA, gateway, { config: cfg, requiredWebhookSignature: true });
      const workerB = new RechargeRecoveryWorker(dbWorkerB, gateway, { config: cfg, requiredWebhookSignature: true });
      try {
        const [rA, rB] = await Promise.all([workerA.runCycle(), workerB.runCycle()]);
        assert.equal(rA.refunded + rB.refunded, 1, 'Exactly one USD refund across concurrent workers');
        assert.equal(rA.settled + rB.settled, 1, 'Exactly one ZiG settlement across concurrent workers');
        refundUsdCents += Money.minorUnits(6);
      } finally {
        if (dbWorkerA.store !== db.store) await dbWorkerA.store.close().catch(() => undefined);
        if (dbWorkerB.store !== db.store) await dbWorkerB.store.close().catch(() => undefined);
      }

      // 4. Verify exact integer minor-unit invariants per customer and currency
      const finalUsdUser = (await db.getUserById(uUsd.id))!;
      const finalZigUser = (await db.getUserById(uZig.id))!;
      const expectedUsdCents = openingUsdCents + confirmedDepositUsdCents + refundUsdCents - committedDebitUsdCents;
      const expectedZigCents = openingZigCents + confirmedDepositZigCents + refundZigCents - committedDebitZigCents;

      assert.equal(Money.minorUnits(finalUsdUser.walletBalanceUsd), expectedUsdCents);
      assert.equal(finalUsdUser.walletBalanceZig, 0, 'Zero cross-currency contamination on USD account');
      assert.equal(Money.minorUnits(finalZigUser.walletBalanceZig), expectedZigCents);
      assert.equal(finalZigUser.walletBalanceUsd, 0, 'Zero cross-currency contamination on ZiG account');
      assert.ok(finalUsdUser.walletBalanceUsd >= 0 && finalZigUser.walletBalanceZig >= 0);

      // Verify zero duplicate carrier calls on duplicate ref and zero duplicate receipts
      assert.equal(carrierCallsByRef.get('B16-USD-DUP'), 1);
      const allTxs = await db.getTransactions(200);
      const receipts = allTxs.filter(t => t.status === 'SUCCESS').map(t => t.receiptNumber);
      assert.equal(receipts.length, new Set(receipts).size, 'Receipt numbers for settled transactions must be unique');

      if (db.store instanceof PostgresLedgerStore) {
        assert.equal(db.store.getFullLoadCount(), 0, 'Zero full-ledger snapshot loads permitted on PostgreSQL');
      }
    });
  });

  test(`BATCH-16 [${driver}] recovery queue FIFO fairness with 125 pending orders (>100 limit)`, async () => {
    await withDriver(driver, 'fifo125', async ({ db }) => {
      const user = await db.registerUser('FIFO User', '0770004999', 'fifo125@example.invalid', '654321');
      const totalFunds = 200;
      await db.depositUserBalance(user.id, totalFunds, 'USD');

      const baseMs = Date.parse('2026-12-20T08:00:00.000Z');
      const resolvableOld = new Set<string>();
      const resolvableTail = new Set<string>();

      for (let i = 0; i < 125; i++) {
        const ref = `B16-FIFO-${String(i).padStart(3, '0')}`;
        const ts = new Date(baseMs + i * 1000).toISOString();
        const debit = await db.debitWalletAndCreateOrder({
          order: {
            orderId: 'ORD-' + ref,
            agentReference: ref,
            userId: user.id,
            purpose: 'recharge',
            paymentMethod: 'Wallet',
            productId: 100,
            target: '0770004999',
            amount: 1,
            currency: 'USD',
            accountTypeId: 3,
            status: 'WALLET_DEBITED',
            rechargeReference: ref,
            walletDebited: true,
            walletRefunded: false,
            createdAt: ts,
            updatedAt: ts
          }
        });
        assert.equal(debit.kind, 'created');
        await db.transitionOrderToDispatching('ORD-' + ref, ts);
        await db.saveTransaction({
          id: 'TXN-' + ref,
          userId: user.id,
          reference: ref,
          agentReference: ref,
          productId: 100,
          productName: 'USD Airtime',
          target: '0770004999',
          amount: 1,
          currency: 'USD',
          accountTypeId: 3,
          receiptNumber: 'REC-' + ref,
          status: 'PENDING',
          vatRate: 0.15,
          vatAmount: 0.13,
          timestamp: ts
        });
        if (i < 5) resolvableOld.add(ref);
        if (i >= 115) resolvableTail.add(ref);
      }

      const gateway = {
        getAuthStatus: () => ({ mode: 'LIVE_HOT_V3' as const }),
        getProducts: async () => [],
        checkTransaction: async (ref: string) => {
          if (resolvableOld.has(ref) || resolvableTail.has(ref)) {
            return {
              reference: 'HOT-' + ref,
              agentReference: ref,
              status: 'SUCCESS' as const,
              message: 'Settled in FIFO fairness test',
              amount: 1,
              currency: 'USD' as const,
              target: '0770004999',
              receiptNumber: 'REC-OK-' + ref,
              timestamp: new Date().toISOString()
            };
          }
          return undefined;
        }
      } as any;

      // Cycle 1 with bounded pageSize/maxItems = 50 MUST resolve the 5 oldest orders immediately (zero starvation!)
      const boundedWorker = new RechargeRecoveryWorker(db, gateway, { pageSize: 50, maxItemsPerCycle: 50 });
      const c1 = await boundedWorker.runCycle(new Date(baseMs + 5 * 60_000).toISOString());
      assert.equal(c1.settled, 5, '5 oldest pending orders must settle in first bounded cycle');
      for (const oldRef of resolvableOld) {
        assert.equal((await db.getPaymentOrder(oldRef))?.status, 'DELIVERED');
      }

      // Cycle 2 with default pagination (pageSize=100, maxItemsPerCycle=500) MUST reach items 115..124 beyond index 100!
      const defaultWorker = new RechargeRecoveryWorker(db, gateway);
      const c2 = await defaultWorker.runCycle(new Date(baseMs + 10 * 60_000).toISOString());
      assert.equal(c2.settled, 10, '10 resolvable tail orders beyond item 100 must settle via paginated recovery');
      for (const tailRef of resolvableTail) {
        assert.equal((await db.getPaymentOrder(tailRef))?.status, 'DELIVERED');
      }

      // Remaining 110 genuinely uncertain orders must stay held with zero premature refunds
      assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 75);
      if (db.store instanceof PostgresLedgerStore) {
        assert.equal(db.store.getFullLoadCount(), 0);
      }
    });
  });
}
