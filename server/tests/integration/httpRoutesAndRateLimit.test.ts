import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, test } from 'node:test';
import { startHttp, candidateAuth } from '../helpers/http';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';

let http: Awaited<ReturnType<typeof startHttp>>;
before(async () => { http = await startHttp(); });
after(async () => { await http.close(); });

test('Public health precedes authentication and replies with security and trace headers', async () => {
  const trace = 'test-correlation-42';
  const response = await http.request('/api/health', undefined, { Authorization: 'malformed', 'X-Correlation-Id': trace });
  assert.equal(response.status, 200);
  assert.equal(response.data.status, 'HEALTHY');
  assert.equal(response.headers.get('X-Correlation-Id'), trace);
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
});
test('Render wildcard CORS accepts requests from the web app', async () => {
  const config = readConfig({ ...process.env, CORS_ORIGIN: '*' });
  const corsHttp = await startHttp(createApp({ config }));
  try {
    const response = await corsHttp.request('/api/health', undefined, { Origin: 'https://app.example.test' });
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
  } finally { await corsHttp.close(); }
});
test('Auth wall distinguishes absent, invalid, and valid JWTs', async () => {
  assert.equal((await http.request('/api/auth/me')).status, 401);
  assert.equal((await http.request('/api/auth/me', undefined, { Authorization: 'Bearer malformed' })).status, 401);
  const profile = await http.request('/api/auth/me', undefined, await candidateAuth(http));
  assert.equal(profile.status, 200);
  assert.equal(profile.data.user.name, 'Brian Lupao');
  assert.equal(profile.data.user.pinHash, undefined);
});
test('Registration rejects bots, missing terms, and bad CAPTCHA answers', async () => {
  const input = { name: 'New Client', accountType: 'Retail', nationalId: '63-2019484-F-42', phone: '0713943321',
    email: 'new@example.test', pin: '4321', termsAccepted: true, captchaAnswer: '7' };
  assert.equal((await http.request('/api/auth/register', input, { 'User-Agent': 'masscan' })).status, 403);
  assert.equal((await http.request('/api/auth/register', { ...input, termsAccepted: false })).status, 400);
  assert.equal((await http.request('/api/auth/register', { ...input, captchaAnswer: '1' })).status, 403);
  assert.equal((await http.request('/api/auth/register', input)).status, 201);
});
test('Login rate limit sends Retry-After and ignores spoofed X-Forwarded-For without a trusted proxy', async () => {
  const limited = await startHttp();
  try {
    for (let index = 0; index < 15; index++) {
      const response = await limited.request('/api/auth/login', {}, { 'X-Forwarded-For': '192.0.2.' + index });
      assert.equal(response.status, 400);
    }
    const response = await limited.request('/api/auth/login', {}, { 'X-Forwarded-For': '192.0.2.50' });
    assert.equal(response.status, 429);
    assert.equal(response.data.scope, 'login');
    assert.ok(Number(response.headers.get('Retry-After')) > 0);
  } finally { await limited.close(); }
});
test('Scoped customer and catalog routes retain mobile response shapes', async () => {
  assert.equal((await http.request('/api/v3/products')).data.products[0].network, 'Universal');
  assert.equal((await http.request('/api/v3/account/balance')).data.accounts.length, 4);
  assert.equal((await http.request('/api/v3/customer/41/04192837461')).data.customer.isValid, true);
  assert.ok((await http.request('/api/v3/stock/111')).data.stock.length > 0);
  assert.equal((await http.request('/api/v3/zesa/estimate?amount=3')).data.kwh, 50);
});
test('Issued invoices can be verified by receipt without returning buyer details', async () => {
  const issued = await http.request('/api/v3/fiscal/invoice', { customerName: 'Test Buyer', receiptNumber: 'FISCAL-HUB-1', productId: 41, amount: 10, currency: 'USD' });
  assert.equal(issued.status, 200);
  const verified = await http.request('/api/v3/fiscal/verify/FISCAL-HUB-1');
  assert.equal(verified.data.valid, true);
  assert.equal(verified.data.fiscal.vatAmount, 0);
  assert.ok(!JSON.stringify(verified.data).includes('Test Buyer'));
});
test('Both webhook rails verify signatures and replay credits only once', async () => {
  const secret = 'ephemeral-webhook-test-secret';
  const config = readConfig({ ...process.env, ECOCASH_WEBHOOK_SECRET: secret, ONEMONEY_WEBHOOK_SECRET: secret });
  const signedHttp = await startHttp(createApp({ config }));
  try {
    const input = { reference: 'ONE-SIGNED-1', status: 'SUCCESS', amount: 2, currency: 'USD', userId: 'USR-AU-001' };
    assert.equal((await signedHttp.request('/api/webhooks/onemoney', input)).status, 401);
    const sign = (body: unknown) => createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');
    const before = await signedHttp.app.locals.database.getUserById('USR-AU-001');
    for (let index = 0; index < 2; index++) {
      const accepted = await signedHttp.request('/api/webhooks/onemoney', input, { 'X-OneMoney-Signature': sign(input) });
      assert.equal(accepted.status, 200);
    }
    const afterPayment = await signedHttp.app.locals.database.getUserById('USR-AU-001');
    assert.equal(afterPayment.walletBalanceUsd, before.walletBalanceUsd + 2);
    const eco = { referenceCode: 'ECO-STATUS', transactionStatus: 'FAILED' };
    assert.equal((await signedHttp.request('/api/webhooks/ecocash', eco)).status, 401);
    assert.equal((await signedHttp.request('/api/webhooks/ecocash', eco, { 'X-EcoCash-Signature': sign(eco) })).status, 200);
  } finally { await signedHttp.close(); }
});
