import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import { HotRechargeV3Adapter } from '../../src/infrastructure/hot-v3/hotRechargeV3Adapter';
import { startHttp } from '../helpers/http';

test('Live customer verification never falls back to fabricated customer details on upstream error or invalid meter', async () => {
  const adapter = new HotRechargeV3Adapter({
    baseUrl: 'https://ssl.hot.co.zw/api/v3/',
    accessCode: undefined,
    password: undefined,
    apiToken: 'eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjQxMDI0NDQ4MDB9.sig'
  });
  // Simulate upstream network/service failure on live httpClient
  (adapter as any).httpClient = {
    get: async (url: string) => {
      if (url.includes('04199999999')) {
        const notFound: any = new Error('Not Found');
        notFound.response = { status: 404, data: { message: 'Meter not registered' } };
        throw notFound;
      }
      const timeout: any = new Error('Upstream timeout');
      timeout.code = 'ECONNABORTED';
      throw timeout;
    }
  };

  // 1. Upstream 404/invalid meter must return isValid: false (never fabricated Customer Meter #9999)
  const invalid = await adapter.verifyCustomer(41, '04199999999');
  assert.equal(invalid.isValid, false);
  assert.doesNotMatch(invalid.customerName, /Customer Meter #/);

  // 2. Upstream outage/timeout in live mode must NOT fabricate a valid customer from fallback directory
  await assert.rejects(
    () => adapter.verifyCustomer(41, '04192837461'),
    (err: any) => {
      assert.match(err.message, /unavailable/i);
      return true;
    }
  );
});

test('Fresh agent account reports zero dated sales and zero earned commissions until settlement is confirmed', async () => {
  const config = readConfig({ ...process.env, NODE_ENV: 'test', STORE_DRIVER: 'json' });
  const app = createApp({ config });
  const http = await startHttp(app);
  try {
    const reg = await http.request('/api/auth/register', {
      name: 'Fresh Agent',
      phone: '0779001122',
      email: 'fresh.agent@africau.edu',
      pin: '5829',
      accountType: 'Retail',
      nationalId: '63-2345678-A-42',
      termsAccepted: true,
      captchaAnswer: '7'
    });
    assert.equal(reg.status, 201);
    const auth = { Authorization: 'Bearer ' + reg.data.token };

    const initialMetrics = await http.request('/api/v3/agent/metrics', undefined, auth);
    assert.equal(initialMetrics.status, 200);
    assert.equal(initialMetrics.data.metrics.todaySalesCount, 0);
    assert.equal(initialMetrics.data.metrics.commissionsEarnedUsd, 0);
    assert.equal(initialMetrics.data.metrics.pendingCount, 0);

    // Reserve (not yet settled) must NOT count as today's settled sale or earned commission
    const reserved = await http.request('/api/v3/recharge/reserve', {
      productId: 41,
      target: '04192837461',
      amount: 20,
      currency: 'USD',
      agentReference: 'RES-AGENT-ZERO-1'
    }, auth);
    assert.equal(reserved.status, 200);

    const afterReserve = await http.request('/api/v3/agent/metrics', undefined, auth);
    assert.equal(afterReserve.data.metrics.todaySalesCount, 0);
    assert.equal(afterReserve.data.metrics.commissionsEarnedUsd, 0);
    assert.equal(afterReserve.data.metrics.pendingCount, 1);

    // Settled recharge increments todaySalesCount and settled commission
    const settled = await http.request('/api/v3/recharge', {
      productId: 100,
      target: '0784529134',
      amount: 10,
      currency: 'USD',
      agentReference: 'APP-AGENT-SETTLED-1'
    }, auth);
    assert.equal(settled.status, 200);

    const afterSettled = await http.request('/api/v3/agent/metrics', undefined, auth);
    assert.equal(afterSettled.data.metrics.todaySalesCount, 1);
    assert.equal(afterSettled.data.metrics.commissionsEarnedUsd, 0.25);
  } finally {
    await http.close();
  }
});
