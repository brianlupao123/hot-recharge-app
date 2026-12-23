import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import { HotRechargeV3Adapter } from '../../src/infrastructure/hot-v3/hotRechargeV3Adapter';
import { PostgresLedgerStore } from '../../src/infrastructure/persistence/postgresLedgerStore';
import { ledgerSeed } from '../../src/infrastructure/persistence/ledgerSeed';
import { RechargeRecoveryWorker } from '../../src/modules/recharges/recoveryWorker';
import { createDatabaseService } from '../../src/services/database';
import { zimraFiscalService } from '../../src/services/zimraFiscal';
import { candidateAuth, startHttp } from '../helpers/http';
import { tokenUntil } from '../helpers/mockV3';
import { runPgBinary, startTempPostgres } from '../helpers/tempPostgres';

const JWT_SECRET = 'batch12-dr-operational-controls-secret';

function resolveToolBinary(binDir: string | null, toolName: string): string | null {
  const exe = process.platform === 'win32' ? '.exe' : '';
  if (binDir) {
    const candidate = join(binDir, toolName + exe);
    if (existsSync(candidate)) return candidate;
  }
  return process.platform === 'win32' ? null : toolName;
}

test('TLS CA file configuration loads valid PEM files via PGSSLROOTCERT and rejects missing/invalid CA paths', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hot-ca-test-'));
  const validPem = join(dir, 'root.crt');
  const badPem = join(dir, 'invalid.crt');
  try {
    await writeFile(validPem, '-----BEGIN CERTIFICATE-----\nMIIBTESTCERT\n-----END CERTIFICATE-----\n', 'utf8');
    await writeFile(badPem, 'NOT-A-PEM-CERT', 'utf8');

    const cfg = readConfig({
      NODE_ENV: 'production',
      STORE_DRIVER: 'postgres',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/hot_recharge',
      DATABASE_SSL: 'true',
      DATABASE_SSL_REJECT_UNAUTHORIZED: 'true',
      PGSSLROOTCERT: validPem,
      JWT_SECRET
    });
    assert.equal(cfg.databaseSslRejectUnauthorized, true);
    assert.match(cfg.databaseSslCa ?? '', /BEGIN CERTIFICATE/);

    assert.throws(
      () =>
        readConfig({
          NODE_ENV: 'production',
          STORE_DRIVER: 'postgres',
          DATABASE_URL: 'postgresql://user:pass@localhost:5432/hot_recharge',
          DATABASE_SSL: 'true',
          DATABASE_SSL_CA_FILE: badPem,
          JWT_SECRET
        }),
      /Invalid database TLS CA certificate/
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('BATCH-12 purchase pause kill-switch, multi-instance crash/timeout recovery, real pg_dump/psql DR restore, and migration 004 rollback', async t => {
  const pg = await startTempPostgres('hot_batch12_primary');
  if (!pg) {
    t.skip('No TEST_POSTGRES_URL or local PostgreSQL 16 binaries found.');
    return;
  }

  const config = readConfig({
    NODE_ENV: 'test',
    STORE_DRIVER: 'postgres',
    DATABASE_URL: pg.url,
    DATABASE_SSL: 'false',
    JWT_SECRET,
    HOT_RECHARGE_API_TOKEN: tokenUntil(Date.now() + 3_600_000),
    RECONCILIATION_USER_IDS: 'USR-AU-001'
  });

  const dbA = createDatabaseService(config);
  const dbB = createDatabaseService(config);

  let upstreamModeA: 'SUCCESS' | 'TIMEOUT' = 'SUCCESS';
  let upstreamRecoveryB: 'PENDING' | 'SUCCESS' | 'FAILED' = 'FAILED';

  const transportA = {
    get: async (url: string) => {
      if (url.startsWith('account/balance')) return { data: [] };
      if (url.startsWith('query/transaction/')) {
        const err: any = new Error('Not found');
        err.response = { status: 404 };
        throw err;
      }
      return { data: [] };
    },
    post: async (url: string, body: any) => {
      if (url === 'products/recharge') {
        if (upstreamModeA === 'TIMEOUT') {
          const timeout: any = new Error('Upstream gateway read timeout');
          timeout.code = 'ETIMEDOUT';
          throw timeout;
        }
        return {
          data: {
            successful: true,
            rechargeId: 7701,
            amount: body.Amount,
            balance: { accountTypeId: 3 },
            rechargeData: { Token: '7777-8888-9999-0000-1111', ReceiptNumber: 'HOT-B12-7701' }
          }
        };
      }
      throw new Error('Unexpected POST ' + url);
    }
  };

  const transportB = {
    get: async (url: string) => {
      if (url.startsWith('query/transaction/')) {
        if (upstreamRecoveryB === 'SUCCESS') {
          return {
            data: {
              rawData: JSON.stringify({
                successful: true,
                rechargeId: 7702,
                amount: 10,
                balance: { accountTypeId: 3 },
                rechargeData: { ReceiptNumber: 'HOT-B12-7702' }
              })
            }
          };
        }
        if (upstreamRecoveryB === 'FAILED') {
          return {
            data: {
              rawData: JSON.stringify({
                successful: false,
                message: 'Upstream declined after timeout window'
              })
            }
          };
        }
        const err: any = new Error('Still processing');
        err.response = { status: 404 };
        throw err;
      }
      return { data: [] };
    },
    post: async () => {
      throw new Error('Recovery instance B should only query status');
    }
  };

  const gatewayA = new HotRechargeV3Adapter(config.hot, transportA as any);
  const gatewayB = new HotRechargeV3Adapter(config.hot, transportB as any);
  const appA = createApp({ config, database: dbA, gateway: gatewayA });
  const appB = createApp({ config, database: dbB, gateway: gatewayB });
  const httpA = await startHttp(appA);
  const httpB = await startHttp(appB);
  const workerB = new RechargeRecoveryWorker(dbB, gatewayB, { intervalMs: 60_000 });
  const workDir = await mkdtemp(join(tmpdir(), 'hot-dr-backup-'));

  const { Pool } = require('pg');
  const drRestoredPool: any = null;
  void drRestoredPool;

  try {
    // Seed a reconciler and a funded customer on primary PostgreSQL 16
    const recAuth = await candidateAuth(httpA);
    const regCust = await httpA.request('/api/auth/register', {
      name: 'Disaster Recovery Customer',
      phone: '0778889900',
      email: 'dr.customer@africau.edu',
      pin: '4821',
      accountType: 'Individuals',
      nationalId: '63-7777777-D-77',
      termsAccepted: true,
      captchaAnswer: '7'
    });
    assert.equal(regCust.status, 201);
    const custHeaders = { Authorization: 'Bearer ' + regCust.data.token };
    const custId = regCust.data.user.id as string;
    await dbA.depositUserBalance(custId, 100, 'USD');
    await dbA.depositUserBalance(custId, 500, 'ZiG');

    // Allow custId as an authorized live operator in config for multi-instance recharge simulation
    config.liveOperatorUsers.add(custId);

    // 1. Place an in-flight PENDING order (simulated crash after wallet debit before final settlement)
    const inflightRef = 'DR-INFLIGHT-' + Date.now();
    const debitRes = await dbA.store.adjustUserBalance(custId, 'USD', -15, 3);
    assert.equal(debitRes.ok, true);
    const nowIso = new Date().toISOString();
    await dbA.saveTransaction({
      id: inflightRef,
      userId: custId,
      reference: inflightRef,
      agentReference: inflightRef,
      productId: 100,
      productName: 'Airtime USD',
      target: '0778889900',
      amount: 15,
      currency: 'USD',
      accountTypeId: 3,
      receiptNumber: 'REC-' + inflightRef,
      status: 'PENDING',
      vatRate: 0.15,
      vatAmount: 1.96,
      timestamp: nowIso
    });
    await dbA.upsertPaymentOrder({
      orderId: 'ORD-' + inflightRef,
      agentReference: inflightRef,
      userId: custId,
      purpose: 'recharge',
      paymentMethod: 'Wallet',
      productId: 100,
      target: '0778889900',
      amount: 15,
      currency: 'USD',
      accountTypeId: 3,
      status: 'FULFILLMENT_PENDING',
      rechargeReference: inflightRef,
      walletDebited: true,
      walletRefunded: false,
      createdAt: nowIso,
      updatedAt: nowIso
    });

    // 2. Non-reconciler cannot toggle kill-switch (403); Reconciler pauses new purchases (200)
    const forbiddenPause = await httpA.request('/api/v3/admin/controls/purchases', { purchasesPaused: true, reason: 'Unauthorized' }, custHeaders);
    assert.equal(forbiddenPause.status, 403);

    const paused = await httpA.request(
      '/api/v3/admin/controls/purchases',
      { purchasesPaused: true, reason: 'Scheduled ZETDC maintenance window' },
      recAuth
    );
    assert.equal(paused.status, 200);
    assert.equal(paused.data.controls.purchasesPaused, true);

    // New purchases are rejected with 503 on both Gateway A and Gateway B while paused
    const blockedPurchase = await httpB.request(
      '/api/v3/recharge',
      { productId: 100, target: '0778889900', amount: 5, currency: 'USD', paymentMethod: 'Wallet', agentReference: 'PAUSED-TRY-1' },
      custHeaders
    );
    assert.equal(blockedPurchase.status, 503);
    assert.match(blockedPurchase.data.error ?? '', /ZETDC maintenance/i);

    const blockedPayment = await httpA.request(
      '/api/v3/payments/initiate',
      { amount: 5, currency: 'USD', phoneNumber: '0778889900', paymentMethod: 'Wallet' },
      custHeaders
    );
    assert.equal(blockedPayment.status, 503);

    // Metrics endpoint surfaces PURCHASES_PAUSED alert and pending transaction count
    const metricsRes = await httpB.request('/api/v3/admin/metrics', undefined, recAuth);
    assert.equal(metricsRes.status, 200);
    assert.equal(metricsRes.data.metrics.purchasesPaused, true);
    assert.ok(metricsRes.data.metrics.pendingTransactions >= 1);
    assert.ok(metricsRes.data.metrics.alerts.some((a: any) => a.code === 'PURCHASES_PAUSED'));

    // Reconciliation and automatic wallet refund STILL SUCCEED while new purchases are paused!
    upstreamRecoveryB = 'FAILED';
    await workerB.runCycle();
    const afterRefundUser = await dbA.getUserById(custId);
    assert.equal(afterRefundUser?.walletBalanceUsd, 100, '$15 held for failed order must refund while purchases are paused');

    // Resume purchases -> purchases work again cleanly
    const resumed = await httpA.request('/api/v3/admin/controls/purchases', { purchasesPaused: false }, recAuth);
    assert.equal(resumed.status, 200);
    assert.equal(resumed.data.controls.purchasesPaused, false);

    // 3. Complete a settled ZESA recharge + issue fiscal invoice before backup rehearsal
    const zesaRef = 'DR-ZESA-' + Date.now();
    const settledRes = await httpA.request(
      '/api/v3/recharge',
      { productId: 41, target: '04155566677', amount: 20, currency: 'USD', paymentMethod: 'Wallet', agentReference: zesaRef },
      custHeaders
    );
    assert.equal(settledRes.status, 200);
    assert.equal(settledRes.data.recharge.status, 'SUCCESS');

    const fiscalRes = await httpA.request('/api/v3/fiscal/invoice', { transactionId: zesaRef }, custHeaders);
    assert.equal(fiscalRes.status, 200);
    const issuedInvoice = fiscalRes.data.fiscal;
    assert.equal(zimraFiscalService.verifyIssuedInvoice(issuedInvoice), true);

    // Also test upstream timeout on Gateway A -> adapter leaves PENDING/FULFILLMENT_PENDING safely in PG16,
    // and Gateway B's recovery worker resolves the confirmed upstream failure back into a single wallet refund.
    upstreamModeA = 'TIMEOUT';
    const timeoutRef = 'DR-TIMEOUT-' + Date.now();
    const timeoutRes = await httpA.request(
      '/api/v3/recharge',
      { productId: 100, target: '0778889900', amount: 12, currency: 'USD', paymentMethod: 'Wallet', agentReference: timeoutRef },
      custHeaders
    );
    assert.equal(timeoutRes.status, 200);
    assert.equal(timeoutRes.data.recharge.status, 'PENDING');
    const heldBalanceUser = await dbA.getUserById(custId);
    assert.equal(heldBalanceUser?.walletBalanceUsd, 68, '$12 must be safely held in FULFILLMENT_PENDING while awaiting confirmation');

    upstreamRecoveryB = 'FAILED';
    await workerB.runCycle();
    await workerB.runCycle(); // Second cycle must be idempotent (never double-refund)
    const userAfterTimeout = await dbB.getUserById(custId);
    assert.equal(userAfterTimeout?.walletBalanceUsd, 80, 'Recovery worker on instance B must refund $12 exactly once leaving $80');

    // 4. Real PostgreSQL pg_dump backup & psql restoration into disposable hot_dr_restored
    const pgDump = resolveToolBinary(pg.binDir, 'pg_dump');
    const createdb = resolveToolBinary(pg.binDir, 'createdb');
    const psql = resolveToolBinary(pg.binDir, 'psql');
    if (pgDump && createdb && psql && !pg.isExternal && pg.port) {
      const backupFile = join(workDir, 'hot_ledger_backup.sql');
      await runPgBinary(
        pgDump,
        ['-h', pg.host, '-p', String(pg.port), '-U', pg.user, '-d', pg.dbName, '--schema=hot_ledger', '--no-owner', '--no-privileges', '-f', backupFile],
        60_000
      );
      const restoredDbName = 'hot_dr_restored';
      await runPgBinary(createdb, ['-h', pg.host, '-p', String(pg.port), '-U', pg.user, restoredDbName], 30_000);
      await runPgBinary(psql, ['-h', pg.host, '-p', String(pg.port), '-U', pg.user, '-d', restoredDbName, '-v', 'ON_ERROR_STOP=1', '-f', backupFile], 60_000);

      const restoredUrl = `postgresql://${pg.user}@${pg.host}:${pg.port}/${restoredDbName}`;
      const restoredConfig = readConfig({
        NODE_ENV: 'test',
        STORE_DRIVER: 'postgres',
        DATABASE_URL: restoredUrl,
        DATABASE_SSL: 'false',
        JWT_SECRET
      });
      const restoredStore = new PostgresLedgerStore(restoredConfig, () => ledgerSeed(false));
      const inspector = new Pool({ connectionString: restoredUrl, max: 2 });
      try {
        const readiness = await restoredStore.ping();
        assert.equal(readiness.ok, true);
        const restoredUser = await restoredStore.getUserById(custId);
        assert.equal(restoredUser?.walletBalanceUsd, 80);
        assert.equal(restoredUser?.walletBalanceZig, 500);

        const restoredTx = await restoredStore.getTransactionByReference(zesaRef);
        assert.equal(restoredTx?.status, 'SUCCESS');
        assert.equal(restoredTx?.amount, 20);

        const restoredFiscal = await restoredStore.getFiscalInvoice('receipt:' + (restoredTx!.receiptNumber || restoredTx!.agentReference));
        assert.ok(restoredFiscal);
        assert.equal(restoredFiscal.invoice.invoiceNumber, issuedInvoice.invoiceNumber);
        assert.equal(zimraFiscalService.verifyIssuedInvoice(restoredFiscal.invoice), true);

        // Append-only audit trigger remains enforced after restoration
        await assert.rejects(
          () => inspector.query('DELETE FROM hot_ledger.audit_logs'),
          /Audit logs are append-only/
        );
      } finally {
        await inspector.end();
        await restoredStore.close();
      }
    }

    // 5. Verify migration 004 rollback (.down.sql) & clean re-apply
    const down004 = await readFile(resolve(__dirname, '../../migrations/004_operational_controls_and_metrics.down.sql'), 'utf8');
    const up004 = await readFile(resolve(__dirname, '../../migrations/004_operational_controls_and_metrics.sql'), 'utf8');
    const migPool = new Pool({ connectionString: pg.url, max: 2 });
    try {
      await migPool.query(down004);
      const dropped = await migPool.query("SELECT to_regclass('hot_ledger.system_controls') AS tbl");
      assert.equal(dropped.rows[0].tbl, null);
      await migPool.query(up004);
      const restoredCtrl = await migPool.query('SELECT purchases_paused FROM hot_ledger.system_controls WHERE singleton_id = 1');
      assert.equal(restoredCtrl.rows[0].purchases_paused, false);
    } finally {
      await migPool.end();
    }
  } finally {
    await workerB.stop();
    await httpA.close();
    await httpB.close();
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
    await pg.close();
  }
});
