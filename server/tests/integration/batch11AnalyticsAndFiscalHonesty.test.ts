import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig, type Config } from '../../src/config';
import { createDatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';
import { startTempPostgres } from '../helpers/tempPostgres';

const JWT_SECRET = 'batch11-analytics-fiscal-secret';

async function verifyStoreAnalyticsAndFiscal(
  tName: string,
  config: Config,
  cleanup: () => Promise<void>
) {
  const database = createDatabaseService(config);
  const app = createApp({ config, database });
  const http = await startHttp(app);

  try {
    const regA = await http.request('/api/auth/register', {
      name: 'Customer OverHundred',
      phone: '0775551100',
      email: 'batch11.a@africau.edu',
      pin: '4821',
      accountType: 'Retail',
      nationalId: '63-1111111-Z-11',
      termsAccepted: true,
      captchaAnswer: '7'
    });
    assert.equal(regA.status, 201);
    const headersA = { Authorization: 'Bearer ' + regA.data.token };
    const userAId = regA.data.user.id as string;

    const regB = await http.request('/api/auth/register', {
      name: 'Customer Isolated B',
      phone: '0775552200',
      email: 'batch11.b@africau.edu',
      pin: '9341',
      accountType: 'Individuals',
      nationalId: '63-2222222-Y-22',
      termsAccepted: true,
      captchaAnswer: '7'
    });
    assert.equal(regB.status, 201);
    const userBId = regB.data.user.id as string;

    const harareMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Harare' }).format(new Date()).slice(0, 7);
    const tsInMonth = (day: number) => `${harareMonth}-${String(Math.min(28, day)).padStart(2, '0')}T10:00:00.000Z`;
    const olderTs = '2025-11-10T10:00:00.000Z';

    let seq = 0;
    const addTx = async (opts: {
      userId: string;
      productId: number;
      target: string;
      amount: number;
      currency: 'USD' | 'ZiG';
      status: 'SUCCESS' | 'FAILED' | 'PENDING';
      ts: string;
      productCode?: string;
      kwh?: number;
    }) => {
      seq++;
      const ref = `B11-${tName}-${seq}`;
      const record: any = {
        id: ref,
        userId: opts.userId,
        reference: `HOT-${ref}`,
        agentReference: ref,
        productId: opts.productId,
        productName: `Product ${opts.productId}`,
        target: opts.target,
        amount: opts.amount,
        currency: opts.currency,
        receiptNumber: `REC-${ref}`,
        vatRate: [24, 41, 15, 42].includes(opts.productId) ? 0 : 0.15,
        vatAmount: 0,
        status: opts.status,
        timestamp: opts.ts
      };
      if (opts.productCode) record.productCode = opts.productCode;
      if (opts.kwh !== undefined) record.kwh = opts.kwh;
      await database.saveTransaction(record);
    };

    // Seed 115 SUCCESS rows for User A across all Zimbabwe service categories (>100 rows!)
    for (let i = 0; i < 20; i++) {
      await addTx({
        userId: userAId,
        productId: 41,
        target: i < 15 ? '04111111111' : '04122222222',
        amount: 10,
        currency: 'USD',
        status: 'SUCCESS',
        ts: tsInMonth(1 + (i % 15)),
        kwh: 100
      });
    }
    for (let i = 0; i < 45; i++) {
      await addTx({
        userId: userAId,
        productId: 100,
        target: '0772000100',
        amount: 2,
        currency: 'USD',
        status: 'SUCCESS',
        ts: i < 30 ? tsInMonth(2) : olderTs
      });
    }
    for (let i = 0; i < 25; i++) {
      await addTx({
        userId: userAId,
        productId: 111,
        target: '0772000200',
        amount: 3,
        currency: 'USD',
        status: 'SUCCESS',
        ts: tsInMonth(3),
        productCode: 'D01'
      });
    }
    for (let i = 0; i < 10; i++) {
      await addTx({
        userId: userAId,
        productId: 40,
        target: '0242700123',
        amount: 15,
        currency: 'USD',
        status: 'SUCCESS',
        ts: tsInMonth(4)
      });
    }
    for (let i = 0; i < 5; i++) {
      await addTx({
        userId: userAId,
        productId: 31,
        target: '0242700123',
        amount: 200,
        currency: 'ZiG',
        status: 'SUCCESS',
        ts: tsInMonth(5)
      });
    }
    for (let i = 0; i < 5; i++) {
      await addTx({
        userId: userAId,
        productId: 42,
        target: 'NYR-884920',
        amount: 8,
        currency: 'USD',
        status: 'SUCCESS',
        ts: tsInMonth(6)
      });
    }
    for (let i = 0; i < 5; i++) {
      await addTx({
        userId: userAId,
        productId: 15,
        target: 'NYR-884920',
        amount: 100,
        currency: 'ZiG',
        status: 'SUCCESS',
        ts: tsInMonth(7)
      });
    }

    // Plus 6 FAILED & 4 PENDING for User A (must NOT inflate settled totals)
    for (let i = 0; i < 6; i++) {
      await addTx({ userId: userAId, productId: 100, target: '0772000999', amount: 50, currency: 'USD', status: 'FAILED', ts: tsInMonth(8) });
    }
    for (let i = 0; i < 4; i++) {
      await addTx({ userId: userAId, productId: 41, target: '04199999999', amount: 25, currency: 'USD', status: 'PENDING', ts: tsInMonth(8) });
    }

    // Plus 20 settled transactions for User B (must NEVER leak into User A)
    for (let i = 0; i < 20; i++) {
      await addTx({ userId: userBId, productId: 41, target: '04188888888', amount: 99, currency: 'USD', status: 'SUCCESS', ts: tsInMonth(1) });
    }

    // Verify full-history aggregation beyond 100 transactions
    const res = await http.request('/api/v3/analytics', undefined, headersA);
    assert.equal(res.status, 200);
    const a = res.data.analytics;
    assert.equal(a.transactionCount, 125);
    assert.equal(a.successCount, 115);
    assert.equal(a.pendingCount, 4);
    assert.equal(a.failedCount, 6);
    assert.equal(a.zesaTotalUsd, 200);
    assert.equal(a.airtimeTotalUsd, 90);
    assert.equal(a.bundlesTotalUsd, 75);
    assert.equal(a.teloneTotal.USD, 150);
    assert.equal(a.teloneTotal.ZiG, 1000);
    assert.equal(a.nyaradzoTotal.USD, 40);
    assert.equal(a.nyaradzoTotal.ZiG, 500);
    assert.equal(a.totalSpentUsd, 555);
    assert.equal(a.totalSpentZig, 1500);
    assert.equal(a.topMeter, '04111111111');
    assert.equal(a.monthlySavingsLifeline, 40);

    // Date range filter excludes olderTs (15 airtime txs @ $2 = $30)
    const ranged = await http.request(
      `/api/v3/analytics?from=${encodeURIComponent(harareMonth + '-01T00:00:00.000Z')}`,
      undefined,
      headersA
    );
    assert.equal(ranged.status, 200);
    assert.equal(ranged.data.analytics.successCount, 100);
    assert.equal(ranged.data.analytics.airtimeTotalUsd, 60);
    assert.equal(ranged.data.analytics.totalSpentUsd, 525);

    // Honest fiscal compliance metadata (external FDMS unconfigured)
    const fis = await http.request(
      '/api/v3/fiscal/invoice',
      {
        transactionId: `B11-${tName}-1`,
        receiptNumber: `REC-B11-${tName}-1`,
        customerName: 'Customer OverHundred',
        amount: 10,
        currency: 'USD',
        productId: 41,
        productDescription: 'ZETDC Electricity'
      },
      headersA
    );
    assert.equal(fis.status, 200);
    assert.equal(fis.data.fiscal.fdmsConfigured, false);
    assert.equal(fis.data.fiscal.complianceStatus, 'GATEWAY_SIGNED_LOCAL_RECEIPT');
    assert.match(fis.data.fiscal.gatewayVerificationPath ?? '', /^\/api\/v3\/fiscal\/verify\/FIS-/);
    assert.match(fis.data.fiscal.regulatoryNotice ?? '', /not configured/i);
  } finally {
    await http.close();
    await cleanup();
  }
}

test('JSON store full-history analytics (>100 tx) and honest fiscal metadata', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hot-batch11-json-'));
  const config = readConfig({
    NODE_ENV: 'test',
    STORE_DRIVER: 'json',
    LEDGER_PATH: join(dir, 'ledger.json'),
    JWT_SECRET
  });
  await verifyStoreAnalyticsAndFiscal('json', config, () => rm(dir, { recursive: true, force: true }));
});

test('PostgreSQL 16 full-history analytics (>100 tx), range filter, and honest fiscal metadata', async t => {
  const pg = await startTempPostgres('hot_batch11_pg');
  if (!pg) {
    t.skip('No TEST_POSTGRES_URL or local PostgreSQL 16 binaries found.');
    return;
  }
  const config = readConfig({
    NODE_ENV: 'test',
    STORE_DRIVER: 'postgres',
    DATABASE_URL: pg.url,
    DATABASE_SSL: 'false',
    JWT_SECRET
  });
  await verifyStoreAnalyticsAndFiscal('pg', config, () => pg.close());
});
