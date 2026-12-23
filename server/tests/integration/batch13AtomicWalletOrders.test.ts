import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readConfig } from '../../src/config';
import type { RechargeRequest, RechargeResponse } from '../../src/domain/entities/hotV3';
import { ledgerSeed } from '../../src/infrastructure/persistence/ledgerSeed';
import { PostgresLedgerStore, type SqlClient, type SqlPool } from '../../src/infrastructure/persistence/postgresLedgerStore';
import { RechargeRecoveryWorker } from '../../src/modules/recharges/recoveryWorker';
import { RechargeService } from '../../src/modules/recharges/service';
import { createDatabaseService, DatabaseService } from '../../src/services/database';
import { startTempPostgres } from '../helpers/tempPostgres';

function createMockGateway(overrides?: {
  recharge?: (req: RechargeRequest) => Promise<RechargeResponse>;
  checkTransaction?: (ref: string) => Promise<RechargeResponse | undefined>;
}) {
  return {
    getProducts: async (productId?: number) => {
      const list = [
        { productId: 100, accountTypeId: 3, currency: 'USD' as const, name: 'USD Pinless Airtime', minAmount: 0.5, maxAmount: 500 },
        { productId: 200, accountTypeId: 1, currency: 'ZiG' as const, name: 'ZiG Pinless Airtime', minAmount: 1, maxAmount: 5000 }
      ];
      return productId ? list.filter(p => p.productId === productId) : list;
    },
    recharge: overrides?.recharge ?? (async (req: RechargeRequest) => ({
      reference: 'HOT-' + req.agentReference,
      agentReference: req.agentReference,
      status: 'SUCCESS' as const,
      message: 'Delivered',
      amount: req.amount,
      currency: req.currency,
      target: req.target,
      receiptNumber: 'REC-' + req.agentReference,
      timestamp: new Date().toISOString()
    })),
    checkTransaction: overrides?.checkTransaction ?? (async () => undefined)
  } as any;
}

async function withDriver(
  driver: 'json' | 'postgres',
  name: string,
  fn: (ctx: { db: DatabaseService; reopen: () => DatabaseService; pgUrl?: string; wrapPool?: (pool: SqlPool) => PostgresLedgerStore }) => Promise<void>
) {
  if (driver === 'json') {
    const dir = await mkdtemp(join(tmpdir(), `hot-b13-${name}-`));
    const ledgerPath = join(dir, 'ledger.json');
    const makeDb = () =>
      createDatabaseService(
        readConfig({
          NODE_ENV: 'test',
          STORE_DRIVER: 'json',
          LEDGER_PATH: ledgerPath,
          JWT_SECRET: 'batch13-json-secret-key',
          HOT_RECHARGE_API_TOKEN: 'synthetic-local-only'
        })
      );
    const db = makeDb();
    try {
      await fn({ db, reopen: makeDb });
    } finally {
      await db.store.close();
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
    return;
  }

  const pg = await startTempPostgres(`hot_b13_${name.replace(/[^a-z0-9]/gi, '_')}`);
  assert.ok(pg, 'PostgreSQL 16 must be available for BATCH-13 financial integrity verification (never skip).');
  const makeConfig = () =>
    readConfig({
      NODE_ENV: 'test',
      STORE_DRIVER: 'postgres',
      DATABASE_URL: pg.url,
      DATABASE_SSL: 'false',
      JWT_SECRET: 'batch13-pg-secret-key',
      HOT_RECHARGE_API_TOKEN: 'synthetic-local-only'
    });
  const makeDb = () => createDatabaseService(makeConfig());
  const db = makeDb();
  try {
    await fn({
      db,
      reopen: makeDb,
      pgUrl: pg.url,
      wrapPool: (pool: SqlPool) => new PostgresLedgerStore(makeConfig(), () => ledgerSeed(false), pool)
    });
  } finally {
    await db.store.close().catch(() => undefined);
    await pg.close().catch(() => undefined);
  }
}

for (const driver of ['json', 'postgres'] as const) {
  test(`BATCH-13 [${driver}] FIN-001 atomic wallet debit, order failure rollback, retry, and recovery`, async () => {
    await withDriver(driver, 'fin001', async ({ db, pgUrl, wrapPool }) => {
      const user = await db.registerUser('FIN001 User', '0770001001', 'fin001@example.invalid', '654321');
      await db.depositUserBalance(user.id, 5, 'USD');
      assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 5);

      let carrierCalls = 0;
      const gateway = createMockGateway({
        recharge: async (req: RechargeRequest) => {
          carrierCalls++;
          return {
            reference: 'HOT-' + req.agentReference,
            agentReference: req.agentReference,
            status: 'SUCCESS',
            message: 'Delivered cleanly',
            amount: req.amount,
            currency: req.currency,
            target: req.target,
            receiptNumber: 'REC-' + req.agentReference,
            timestamp: new Date().toISOString()
          };
        }
      });

      // Inject real failure inside the atomic order INSERT / persistence step
      let failOrderInsert = true;
      let faultDb: DatabaseService = db;
      let wrappedStore: PostgresLedgerStore | undefined;

      if (driver === 'postgres' && pgUrl && wrapPool) {
        const { Pool } = require('pg');
        const innerPool = new Pool({ connectionString: pgUrl, max: 4 });
        const proxyPool: SqlPool = {
          async connect(): Promise<SqlClient> {
            const client = await innerPool.connect();
            return {
              async query(sql: string, params?: unknown[]) {
                const statement = typeof sql === 'string' ? sql : (sql as any).text;
                if (failOrderInsert && /hot_ledger\.book_wallet/i.test(statement)) {
                  throw new Error('simulated failure during payment_orders insert');
                }
                return client.query(sql, params);
              },
              release() {
                client.release();
              }
            } as any;
          },
          end: () => innerPool.end()
        };
        wrappedStore = wrapPool(proxyPool);
        faultDb = new DatabaseService(wrappedStore, { seedDemoRegistrationFloat: false });
      } else {
        const storeAny = db.store as any;
        const origPersist = storeAny.persist.bind(storeAny);
        storeAny.persist = async (state: any) => {
          if (failOrderInsert && state.paymentOrders && Object.keys(state.paymentOrders).length > 0) {
            throw new Error('simulated disk persistence failure during order write');
          }
          return origPersist(state);
        };
      }

      const svc = new RechargeService(faultDb, gateway, user.id);
      const req = {
        agentReference: 'B13-ATOMIC-ORDER',
        productId: 100,
        currency: 'USD' as const,
        amount: 1,
        target: '0770001001',
        paymentMethod: 'Wallet' as const
      };

      // 1. Atomic failure rolls back wallet balance cleanly (USD 5.00 stays USD 5.00)
      await assert.rejects(() => svc.submit(req), /simulated/);
      assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 5, 'Failed order insert must leave USD 5.00 unchanged');
      assert.equal(await db.getPaymentOrder(req.agentReference), undefined);
      assert.equal(await db.getTransactionByReference(req.agentReference), undefined);
      assert.equal(carrierCalls, 0);

      // 2. Recovery worker finds nothing orphaned
      const worker = new RechargeRecoveryWorker(db, gateway);
      const rec = await worker.runCycle(new Date(Date.now() + 30 * 60_000).toISOString());
      assert.equal(rec.refunded, 0);
      assert.equal(rec.settled, 0);
      assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 5);

      // 3. Same-reference retry succeeds once fault clears (1 debit, 1 order, 1 fulfillment)
      failOrderInsert = false;
      const retryRes = await svc.submit(req);
      assert.equal(retryRes.success, true);
      assert.equal(retryRes.recharge.status, 'SUCCESS');
      assert.equal(carrierCalls, 1);
      assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 4);
      assert.equal((await db.getPaymentOrder(req.agentReference))?.status, 'DELIVERED');

      // 4. Duplicate submission replays idempotently (no extra debit or carrier call)
      const replay = await svc.submit(req);
      assert.equal(replay.idempotent, true);
      assert.equal(carrierCalls, 1);
      assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 4);

      if (wrappedStore) await wrappedStore.close();
    });
  });

  test(`BATCH-13 [${driver}] insufficiency, lost response hold, restart recovery, and refund idempotency`, async () => {
    await withDriver(driver, 'recovery', async ({ db, reopen }) => {
      const user = await db.registerUser('Recovery User', '0770001002', 'rec001@example.invalid', '654321');
      await db.depositUserBalance(user.id, 10, 'USD');
      await db.depositUserBalance(user.id, 100, 'ZiG');

      // 1. Insufficient balance rejected cleanly with zero mutation
      let carrierCalls = 0;
      const gwOk = createMockGateway({
        recharge: async (req: RechargeRequest) => {
          carrierCalls++;
          return {
            reference: 'HOT-' + req.agentReference,
            agentReference: req.agentReference,
            status: 'SUCCESS',
            message: 'OK',
            amount: req.amount,
            currency: req.currency,
            target: req.target,
            timestamp: new Date().toISOString()
          };
        }
      });
      const svc = new RechargeService(db, gwOk, user.id);
      await assert.rejects(
        () => svc.submit({ agentReference: 'B13-OVER', productId: 100, currency: 'USD', amount: 25, target: '0770001002', paymentMethod: 'Wallet' }),
        /Insufficient wallet balance/
      );
      assert.equal(carrierCalls, 0);
      assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 10);
      assert.equal((await db.getUserById(user.id))?.walletBalanceZig, 100);

      // 2. Provider acceptance followed by lost transport response NEVER auto-refunds while uncertain
      let checkOutcome: RechargeResponse | undefined;
      const gwDrop = createMockGateway({
        recharge: async () => {
          carrierCalls++;
          const err: any = new Error('Socket hang up after provider accepted');
          err.code = 'ECONNRESET';
          throw err;
        },
        checkTransaction: async () => checkOutcome
      });
      const svcDrop = new RechargeService(db, gwDrop, user.id);
      const dropReq = { agentReference: 'B13-LOST-RESP', productId: 100, currency: 'USD' as const, amount: 3, target: '0770001002', paymentMethod: 'Wallet' as const };
      await assert.rejects(() => svcDrop.submit(dropReq), /interrupted|pending/i);
      assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 7, 'Must hold USD 3 while outcome is uncertain');
      assert.equal((await db.getPaymentOrder(dropReq.agentReference))?.status, 'FULFILLMENT_PENDING');
      assert.equal((await db.getTransactionByReference(dropReq.agentReference))?.status, 'PENDING');

      // Retrying identical request while uncertain returns 409 pending (no second carrier dispatch!)
      const callsBeforeRetry = carrierCalls;
      await assert.rejects(() => svcDrop.submit(dropReq), /pending/i);
      assert.equal(carrierCalls, callsBeforeRetry);

      // Gateway restart + worker sees still-unknown -> MUST NOT auto-refund FULFILLMENT_PENDING
      const restartedDb = reopen();
      try {
        const worker = new RechargeRecoveryWorker(restartedDb, gwDrop, { staleExceptionMs: 0, dispatchLeaseMs: 0 });
        const c1 = await worker.runCycle(new Date(Date.now() + 60 * 60_000).toISOString());
        assert.equal(c1.refunded, 0);
        assert.ok(c1.stillPending >= 1);
        assert.equal((await restartedDb.getUserById(user.id))?.walletBalanceUsd, 7);

        // Provider later confirms SUCCESS -> worker settles DELIVERED without extra debit or refund
        checkOutcome = {
          reference: 'HOT-LOST-RESP-99',
          agentReference: dropReq.agentReference,
          status: 'SUCCESS',
          message: 'Confirmed delivered after socket drop',
          amount: 3,
          currency: 'USD',
          target: '0770001002',
          receiptNumber: 'REC-LOST-99',
          timestamp: new Date().toISOString()
        };
        const c2 = await worker.runCycle();
        assert.equal(c2.settled, 1);
        assert.equal((await restartedDb.getPaymentOrder(dropReq.agentReference))?.status, 'DELIVERED');
        assert.equal((await restartedDb.getTransactionByReference(dropReq.agentReference))?.status, 'SUCCESS');
        assert.equal((await restartedDb.getUserById(user.id))?.walletBalanceUsd, 7);

        // 3. Crash immediately after durable local commit (WALLET_DEBITED, never transitioned to FULFILLMENT_PENDING)
        const preDispatchOrder = await restartedDb.debitWalletAndCreateOrder({
          checkNotPaused: true,
          order: {
            orderId: 'ORD-B13-PRE-CRASH',
            agentReference: 'B13-PRE-CRASH',
            userId: user.id,
            purpose: 'recharge',
            paymentMethod: 'Wallet',
            productId: 100,
            target: '0770001002',
            amount: 2,
            currency: 'USD',
            accountTypeId: 3,
            status: 'WALLET_DEBITED',
            rechargeReference: 'B13-PRE-CRASH',
            walletDebited: true,
            walletRefunded: false,
            createdAt: new Date(Date.now() - 10 * 60_000).toISOString(),
            updatedAt: new Date(Date.now() - 10 * 60_000).toISOString()
          }
        });
        assert.equal(preDispatchOrder.kind, 'created');
        assert.equal((await restartedDb.getUserById(user.id))?.walletBalanceUsd, 5);

        checkOutcome = undefined;
        const c3 = await worker.runCycle(new Date(Date.now() + 5 * 60_000).toISOString());
        assert.equal(c3.refunded, 1);
        assert.equal((await restartedDb.getUserById(user.id))?.walletBalanceUsd, 7);
        assert.equal((await restartedDb.getPaymentOrder('B13-PRE-CRASH'))?.status, 'REFUNDED');

        // Duplicate refund request is strictly idempotent
        const dupRef = await restartedDb.refundOrderToWallet('ORD-B13-PRE-CRASH', 'Duplicate refund attempt');
        assert.equal(dupRef.refunded, false);
        assert.equal(dupRef.alreadyRefunded, true);
        assert.equal((await restartedDb.getUserById(user.id))?.walletBalanceUsd, 7);

        // 4. Definitive upstream FAILED refunds exactly once and commits atomically (USD stays 7, ZiG stays 100)
        const gwFail = createMockGateway({
          recharge: async (req: RechargeRequest) => ({
            reference: 'HOT-FAIL-' + req.agentReference,
            agentReference: req.agentReference,
            status: 'FAILED',
            message: 'Carrier rejected subscriber',
            amount: req.amount,
            currency: req.currency,
            target: req.target,
            timestamp: new Date().toISOString()
          })
        });
        const svcFail = new RechargeService(restartedDb, gwFail, user.id);
        const failRes = await svcFail.submit({
          agentReference: 'B13-DEF-FAIL',
          productId: 100,
          currency: 'USD',
          amount: 4,
          target: '0770001002',
          paymentMethod: 'Wallet'
        });
        assert.equal(failRes.recharge.status, 'FAILED');
        assert.equal((await restartedDb.getUserById(user.id))?.walletBalanceUsd, 7);
        assert.equal((await restartedDb.getUserById(user.id))?.walletBalanceZig, 100);
        assert.equal((await restartedDb.getPaymentOrder('B13-DEF-FAIL'))?.walletRefunded, true);
      } finally {
        if (restartedDb.store !== db.store) await restartedDb.store.close().catch(() => undefined);
      }
    });
  });

  test(`BATCH-13 [${driver}] concurrent duplicate submissions, overspend protection, and independent customers`, async () => {
    await withDriver(driver, 'concurrency', async ({ db }) => {
      const u1 = await db.registerUser('Concurrent A', '0770001101', 'ca@example.invalid', '654321');
      const u2 = await db.registerUser('Concurrent B', '0770001102', 'cb@example.invalid', '654321');
      await db.depositUserBalance(u1.id, 5, 'USD');
      await db.depositUserBalance(u2.id, 5, 'USD');

      let calls = 0;
      const gw = createMockGateway({
        recharge: async (req: RechargeRequest) => {
          calls++;
          await new Promise(r => setTimeout(r, 25));
          return {
            reference: 'HOT-' + req.agentReference,
            agentReference: req.agentReference,
            status: 'SUCCESS',
            message: 'OK',
            amount: req.amount,
            currency: req.currency,
            target: req.target,
            timestamp: new Date().toISOString()
          };
        }
      });

      const s1 = new RechargeService(db, gw, u1.id);
      const s2 = new RechargeService(db, gw, u2.id);

      // Simultaneous identical submissions -> exactly 1 debit and 1 carrier call
      const sameReq = { agentReference: 'B13-SAME-1', productId: 100, currency: 'USD' as const, amount: 2, target: '0770001101', paymentMethod: 'Wallet' as const };
      const sameResults = await Promise.all([s1.submit(sameReq), s1.submit(sameReq), s1.submit(sameReq)]);
      assert.equal(sameResults.every(r => r.success), true);
      assert.equal(calls, 1);
      assert.equal((await db.getUserById(u1.id))?.walletBalanceUsd, 3);

      // Concurrent purchases exceeding remaining USD 3 balance for u1 while independent u2 buys USD 2
      const race = await Promise.allSettled([
        s1.submit({ agentReference: 'B13-RACE-A', productId: 100, currency: 'USD', amount: 2, target: '0770001101', paymentMethod: 'Wallet' }),
        s1.submit({ agentReference: 'B13-RACE-B', productId: 100, currency: 'USD', amount: 2, target: '0770001101', paymentMethod: 'Wallet' }),
        s2.submit({ agentReference: 'B13-U2-OK', productId: 100, currency: 'USD', amount: 2, target: '0770001102', paymentMethod: 'Wallet' })
      ]);
      const u1Wins = race.slice(0, 2).filter(r => r.status === 'fulfilled').length;
      const u1Fails = race.slice(0, 2).filter(r => r.status === 'rejected').length;
      assert.equal(u1Wins, 1, 'Exactly one USD 2 purchase can succeed from USD 3 remaining');
      assert.equal(u1Fails, 1, 'Second concurrent USD 2 purchase must fail with insufficient funds');
      assert.equal(race[2].status, 'fulfilled', 'Independent customer purchase must succeed concurrently');
      assert.equal((await db.getUserById(u1.id))?.walletBalanceUsd, 1);
      assert.equal((await db.getUserById(u2.id))?.walletBalanceUsd, 3);
    });
  });
}
