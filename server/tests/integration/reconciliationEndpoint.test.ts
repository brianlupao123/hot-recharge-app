import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { startHttp, candidateAuth } from '../helpers/http';
import { mockV3, tokenUntil } from '../helpers/mockV3';

test('Reconciliation requires a trusted finance account', async () => {
  const http = await startHttp();
  try {
    assert.equal((await http.request('/api/v3/admin/reconciliation')).status, 401);
    const register = await http.request('/api/auth/register', {
      name: 'Corp Client', phone: '0712223234', email: 'corp@example.test', pin: '4321',
      accountType: 'Corporates', nationalId: '63-2019483-F-42', termsAccepted: true, captchaAnswer: '7'
    });
    assert.equal(register.status, 201);
    const user = { Authorization: 'Bearer ' + register.data.token };
    assert.equal((await http.request('/api/v3/admin/reconciliation', undefined, user)).status, 403);
  } finally { await http.close(); }
});

test('Finance report includes four StockAccounts, counts, currencies, VAT, and live telemetry', async () => {
  const { gateway } = mockV3(({ url }) => {
    if (url === 'identity/login') return { token: tokenUntil(Date.now() + 1_800_000), refreshToken: 'stub' };
    assert.equal(url, 'account/balance/0');
    return [1, 2, 3, 4].map(accountTypeId => ({ accountTypeId, balance: accountTypeId * 10 }));
  });
  const http = await startHttp(createApp({ gateway }));
  try {
    const auth = await candidateAuth(http);
    const response = await http.request('/api/v3/admin/reconciliation', undefined, auth);
    assert.equal(response.status, 200);
    assert.deepEqual(response.data.accounts.map((row: any) => [row.accountTypeId, row.currency, row.balance, row.vatRate]),
      [[1, 'ZiG', 10, 0.15], [2, 'ZiG', 20, 0], [3, 'USD', 30, 0.15], [4, 'USD', 40, 0]]);
    assert.deepEqual(response.data.counts, { SUCCESS: 2, FAILED: 0, RESERVED: 0, PENDING: 0 });
    assert.equal(response.data.upstream.loginCount, 1);
    assert.ok(response.data.upstream.p50Ms >= 0);
    assert.ok(response.data.upstream.p95Ms >= 0);
  } finally { await http.close(); }
});

test('Preview traffic in live mode never hits the HOT transport or finance ledger', async () => {
  const { gateway, log } = mockV3(() => assert.fail('Preview traffic reached the live gateway'));
  const http = await startHttp(createApp({ gateway }));
  try {
    const result = await http.request('/api/v3/recharge', { productId: 100, target: '0784529134', amount: 1, currency: 'USD', agentReference: 'PREVIEW-ONLY' });
    assert.equal(result.data.recharge.status, 'SUCCESS');
    assert.equal(log.length, 0);
    assert.equal(await http.app.locals.database.getTransactionByReference('PREVIEW-ONLY'), undefined);
  } finally { await http.close(); }
});
