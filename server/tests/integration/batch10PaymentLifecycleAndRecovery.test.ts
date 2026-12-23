import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import { HotRechargeV3Adapter } from '../../src/infrastructure/hot-v3/hotRechargeV3Adapter';
import { RechargeRecoveryWorker } from '../../src/modules/recharges/recoveryWorker';
import { createDatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';
import { tokenUntil } from '../helpers/mockV3';
import { startTempPostgres } from '../helpers/tempPostgres';

const JWT_SECRET = 'batch10-shared-secret-key';
const ECO_SECRET = 'ecocash-signing-secret-batch10';
const ONE_SECRET = 'onemoney-signing-secret-batch10';

function signBody(body: unknown, secret: string) {
  return createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');
}

test('BATCH-10 live wallet accounting, customer/float separation, late-expiry refund, crash recovery, and migration 003 rollback', async t => {
  const pg = await startTempPostgres('hot_batch10_test');
  if (!pg) {
    t.skip('No TEST_POSTGRES_URL or local PostgreSQL 16 binaries found.');
    return;
  }

  const liveConfig = readConfig({
    NODE_ENV: 'test',
    STORE_DRIVER: 'postgres',
    DATABASE_URL: pg.url,
    DATABASE_SSL: 'false',
    JWT_SECRET,
    HOT_RECHARGE_API_TOKEN: tokenUntil(Date.now() + 3_600_000),
    ECOCASH_WEBHOOK_SECRET: ECO_SECRET,
    ONEMONEY_WEBHOOK_SECRET: ONE_SECRET
  });

  const db = createDatabaseService(liveConfig);

  // Mock upstream HOT V3 transport cleanly inside adapter
  let failNextDirect = false;
  let timeoutNextDirect = false;
  let recoveryMode: 'PENDING' | 'SUCCESS' | 'FAILED' = 'PENDING';
  let reserveCompleteCalls = 0;

  const transport = {
    get: async (url: string) => {
      if (url.startsWith('account/balance')) {
        return {
          data: [
            { accountTypeId: 1, name: 'ZiG', balance: 99999 },
            { accountTypeId: 2, name: 'ZiG Utility', balance: 88888 },
            { accountTypeId: 3, name: 'USD', balance: 77777 },
            { accountTypeId: 4, name: 'USD Utility', balance: 66666 }
          ]
        };
      }
      if (url.startsWith('products') && !url.includes('recharge')) {
        return { data: [] };
      }
      if (url.startsWith('query/transaction/')) {
        if (recoveryMode === 'SUCCESS') {
          return {
            data: {
              rawData: JSON.stringify({
                successful: true,
                rechargeId: 901,
                amount: 10,
                balance: { accountTypeId: 3 },
                rechargeData: { Token: '1234-5678-9012-3456-7890', ReceiptNumber: 'HOT-REC-901' }
              })
            }
          };
        }
        if (recoveryMode === 'FAILED') {
          return {
            data: {
              rawData: JSON.stringify({
                successful: false,
                message: 'Upstream carrier rejected subscriber number.'
              })
            }
          };
        }
        const notFound: any = new Error('Not ready');
        notFound.response = { status: 404 };
        throw notFound;
      }
      throw new Error('Unexpected GET ' + url);
    },
    post: async (url: string, body: any) => {
      if (url === 'products/recharge') {
        const isReserve = Array.isArray(body?.RechargeOptions) && body.RechargeOptions.some((o: any) => o.Name === 'MakeReservation');
        if (isReserve) {
          return {
            data: {
              successful: true,
              rechargeId: 5001,
              amount: body.Amount,
              balance: { accountTypeId: 4 }
            }
          };
        }
        if (timeoutNextDirect) {
          timeoutNextDirect = false;
          const timeoutErr: any = new Error('Gateway timeout');
          timeoutErr.code = 'ECONNABORTED';
          throw timeoutErr;
        }
        if (failNextDirect) {
          failNextDirect = false;
          const rej: any = new Error('Declined');
          rej.response = { status: 422 };
          throw rej;
        }
        return {
          data: {
            successful: true,
            rechargeId: 8001,
            amount: body.Amount,
            balance: { accountTypeId: 3 },
            rechargeData: { ReceiptNumber: 'HOT-REC-8001' }
          }
        };
      }
      if (url === 'products/recharge/complete') {
        reserveCompleteCalls++;
        return {
          data: {
            successful: true,
            rechargeId: 5002,
            amount: 10,
            balance: { accountTypeId: 4 },
            rechargeData: { Token: '5555-6666-7777-8888-9999' }
          }
        };
      }
      throw new Error('Unexpected POST ' + url);
    }
  };

  // Authorize a test operator in liveOperatorUsers for submitting live flow tests while customer account stays non-operator
  const gateway = new HotRechargeV3Adapter(liveConfig.hot, transport as any);
  const customerConfig = liveConfig;
  const app = createApp({ config: customerConfig, database: db, gateway });
  const http = await startHttp(app);

  try {
    // 1. Live registration grants $0 / 0 ZiG spendable float & customer /account/balance NEVER leaks operator's 77777 balance
    const reg = await http.request('/api/auth/register', {
      name: 'Live Customer',
      phone: '0773001122',
      email: 'live.cust@africau.edu',
      pin: '7412',
      accountType: 'Individuals',
      nationalId: '63-7412589-C-22',
      termsAccepted: true,
      captchaAnswer: '7'
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.walletBalanceUsd, 0);
    assert.equal(reg.data.user.walletBalanceZig, 0);
    const custId = reg.data.user.id as string;
    const custAuth = { Authorization: 'Bearer ' + reg.data.token };

    const custBal = await http.request('/api/v3/account/balance/0', undefined, custAuth);
    assert.equal(custBal.status, 200);
    assert.equal(custBal.data.balanceSource, 'CUSTOMER_WALLET');
    assert.ok(custBal.data.accounts.every((a: any) => a.balance === 0), 'Operator float (77777/99999) must not leak to customers');

    // 2. Unconfigured live InnBucks & Card rails return honest 503 block; payment methods reflect reality
    const methods = await http.request('/api/v3/payments/methods', undefined, custAuth);
    assert.equal(methods.status, 200);
    const innBucks = methods.data.methods.find((m: any) => m.method === 'InnBucks');
    assert.equal(innBucks.available, false);

    const cardTry = await http.request('/api/v3/payments/initiate', {
      amount: 10, currency: 'USD', phoneNumber: '0773001122', paymentMethod: 'Card', purpose: 'deposit'
    }, custAuth);
    assert.equal(cardTry.status, 503);

    // 3. Direct recharge with $0 wallet balance is blocked (409 Insufficient wallet balance)
    const opConfig = readConfig({
      NODE_ENV: 'test',
      STORE_DRIVER: 'postgres',
      DATABASE_URL: pg.url,
      DATABASE_SSL: 'false',
      JWT_SECRET,
      HOT_RECHARGE_API_TOKEN: liveConfig.hot.apiToken,
      HOT_LIVE_OPERATOR_USER_IDS: custId,
      ECOCASH_WEBHOOK_SECRET: ECO_SECRET,
      ONEMONEY_WEBHOOK_SECRET: ONE_SECRET
    });
    const opApp = createApp({ config: opConfig, database: db, gateway });
    const opHttp = await startHttp(opApp);
    try {
      const noFunds = await opHttp.request('/api/v3/recharge', {
        productId: 100, target: '0773001122', amount: 10, currency: 'USD', agentReference: 'B10-NOFUNDS'
      }, custAuth);
      assert.equal(noFunds.status, 409);

      // 4. Credit $25 USD via signed EcoCash deposit webhook; duplicate webhook does not double-credit; ZiG stays 0
      const depBody = { referenceCode: 'ECO-DEP-1', transactionStatus: 'COMPLETED', amount: 25, currency: 'USD', userId: custId };
      const ecoSig = { 'X-EcoCash-Signature': signBody(depBody, ECO_SECRET) };
      assert.equal((await opHttp.request('/api/webhooks/ecocash', depBody, ecoSig)).status, 200);
      assert.equal((await opHttp.request('/api/webhooks/ecocash', depBody, ecoSig)).status, 200);
      const afterDep = await db.getUserById(custId);
      assert.equal(afterDep?.walletBalanceUsd, 25);
      assert.equal(afterDep?.walletBalanceZig, 0);

      // 5. Failed upstream Wallet recharge auto-refunds immediately ($25 remains $25; double-refund prevented)
      failNextDirect = true;
      const failedBuy = await opHttp.request('/api/v3/recharge', {
        productId: 100, target: '0773001122', amount: 10, currency: 'USD', agentReference: 'B10-FAIL-REFUND'
      }, custAuth);
      assert.equal(failedBuy.status, 200);
      assert.equal(failedBuy.data.recharge.status, 'FAILED');
      assert.equal((await db.getUserById(custId))?.walletBalanceUsd, 25);

      const doubleRefund = await db.refundOrderToWallet('ORD-B10-FAIL-REFUND', 'Duplicate attempt');
      assert.equal(doubleRefund.alreadyRefunded, true);
      assert.equal((await db.getUserById(custId))?.walletBalanceUsd, 25);

      // 6. Pending/Timeout Wallet recharge holds funds ($25 -> $15), NEVER auto-refunds while unknown,
      //    then RechargeRecoveryWorker resolves after FAILED -> refunds back to $25!
      timeoutNextDirect = true;
      recoveryMode = 'PENDING';
      const pendingBuy = await opHttp.request('/api/v3/recharge', {
        productId: 100, target: '0773001122', amount: 10, currency: 'USD', agentReference: 'B10-TIMEOUT-HOLD'
      }, custAuth);
      assert.equal(pendingBuy.data.recharge.status, 'PENDING');
      assert.equal((await db.getUserById(custId))?.walletBalanceUsd, 15);

      const worker = new RechargeRecoveryWorker(db, gateway);
      const cycle1 = await worker.runCycle();
      assert.equal(cycle1.stillPending, 1);
      assert.equal((await db.getUserById(custId))?.walletBalanceUsd, 15, 'Must stay held while PENDING');

      recoveryMode = 'FAILED';
      const cycle2 = await worker.runCycle();
      assert.equal(cycle2.refunded, 1);
      assert.equal((await db.getUserById(custId))?.walletBalanceUsd, 25, 'Refunded once upstream FAILED confirmed');

      // 7. Simulated mid-flight crash: WALLET_DEBITED order saved with no transaction row -> worker recovers SUCCESS token!
      await db.store.adjustUserBalance(custId, 'USD', -10, 3);
      await db.upsertPaymentOrder({
        orderId: 'ORD-B10-CRASH-1',
        agentReference: 'B10-CRASH-1',
        userId: custId,
        purpose: 'recharge',
        paymentMethod: 'Wallet',
        productId: 41,
        target: '04192837461',
        amount: 10,
        currency: 'USD',
        accountTypeId: 3,
        status: 'WALLET_DEBITED',
        walletDebited: true,
        walletRefunded: false,
        createdAt: new Date(Date.now() - 60_000).toISOString(),
        updatedAt: new Date(Date.now() - 60_000).toISOString()
      });
      recoveryMode = 'SUCCESS';
      const cycle3 = await worker.runCycle();
      assert.equal(cycle3.settled, 1);
      const recoveredTx = await db.getTransactionByReference('B10-CRASH-1');
      assert.equal(recoveredTx?.status, 'SUCCESS');
      assert.equal(recoveredTx?.token, '1234-5678-9012-3456-7890');
      assert.equal((await db.getUserById(custId))?.walletBalanceUsd, 15);

      // 8. Late payment callback after 15-min reservation expiry NEVER fulfills expired reservation,
      //    logs LATE_PAYMENT_AFTER_EXPIRY, and credits refundable balance to customer wallet!
      const resResp = await opHttp.request('/api/v3/recharge/reserve', {
        productId: 41, target: '04192837461', amount: 10, currency: 'USD', agentReference: 'B10-EXP-RES'
      }, custAuth);
      assert.equal(resResp.data.reservation.status, 'RESERVED');
      // Force reservation expired in DB
      await db.expireStaleReservations(new Date(Date.now() + 20 * 60_000).toISOString());

      const beforeLateUsd = (await db.getUserById(custId))!.walletBalanceUsd;
      const lateEco = { referenceCode: 'ECO-LATE-EXP-1', clientCorrelator: 'B10-EXP-RES', transactionStatus: 'COMPLETED', amount: 10, currency: 'USD' };
      const lateResp = await opHttp.request('/api/webhooks/ecocash', lateEco, { 'X-EcoCash-Signature': signBody(lateEco, ECO_SECRET) });
      assert.equal(lateResp.status, 200);
      assert.equal(reserveCompleteCalls, 0, 'Expired reservation must NEVER call upstream /complete');
      assert.equal((await db.getUserById(custId))?.walletBalanceUsd, beforeLateUsd + 10);

      // 9. Conflicting FAILED callback after SUCCESS settled order is audited cleanly
      const conflictOne = { reference: 'ONE-CONFLICT-1', agentReference: 'B10-CRASH-1', status: 'FAILED', amount: 10, currency: 'USD' };
      await opHttp.request('/api/webhooks/onemoney', conflictOne, { 'X-OneMoney-Signature': signBody(conflictOne, ONE_SECRET) });

      const exceptions = await db.listRecoveryExceptions(20);
      assert.ok(exceptions.some(e => e.category === 'LATE_PAYMENT_AFTER_EXPIRY'));
      assert.ok(exceptions.some(e => e.category === 'CONFLICTING_PROVIDER_CALLBACK'));
    } finally {
      await opHttp.close().catch(() => undefined);
    }

    // 10. Verify migration 003 reversible rollback on disposable Postgres DB
    const { Pool } = require('pg');
    const inspector = new Pool({ connectionString: pg.url, max: 2 });
    const migClient = await inspector.connect();
    try {
      const downSql = await readFile(resolve(__dirname, '../../migrations/003_payment_orders_and_recovery.down.sql'), 'utf8');
      const upSql = await readFile(resolve(__dirname, '../../migrations/003_payment_orders_and_recovery.sql'), 'utf8');
      await migClient.query('BEGIN');
      await migClient.query(downSql);
      await migClient.query('COMMIT');
      const dropped = await migClient.query("SELECT to_regclass('hot_ledger.payment_orders') AS tbl");
      assert.equal(dropped.rows[0].tbl, null);
      await migClient.query('BEGIN');
      await migClient.query(upSql);
      await migClient.query('COMMIT');
      const restored = await migClient.query("SELECT to_regclass('hot_ledger.payment_orders') AS tbl");
      assert.ok(restored.rows[0].tbl);
    } finally {
      migClient.release();
      await inspector.end().catch(() => undefined);
    }
  } finally {
    await http.close().catch(() => undefined);
    await pg.close().catch(() => undefined);
  }
});
