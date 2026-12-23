import { HotRechargeV3Adapter } from '../../src/infrastructure/hot-v3/hotRechargeV3Adapter';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import { inPilotWindow } from '../../src/config/pilot';
import type { RechargeRequest } from '../../src/domain/entities/hotV3';
import { getPaymentProviderAdapter } from '../../src/infrastructure/payments/paymentProviderRegistry';
import { generateToken } from '../../src/modules/auth/service';
import { createDatabaseService, DatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';
import { startTempPostgres } from '../helpers/tempPostgres';

const secret = randomUUID();
const time = (seconds = 0) => new Date(Date.now() + seconds * 1000).toISOString();
const policy = {
  approvalRef: 'TEST-APPROVED', fundingRef: 'MOCK-FUNDING', startsAt: time(-600), endsAt: time(1800),
  perOrderCents: 200, perOperatorCents: 300, totalCents: 400, currency: 'USD',
  targets: ['0770007000'], productIds: [100]
};
const env = {
  NODE_ENV: 'production', DATABASE_URL: 'postgresql://127.0.0.1/never_connected',
  JWT_SECRET: secret, CORS_ORIGIN: 'https://example.invalid', HOT_RECHARGE_API_TOKEN: 'local-test-only',
  HOT_LIVE_OPERATOR_USER_IDS: 'TEST-USER', RECONCILIATION_USER_IDS: 'TEST-REVIEWER',
  HOT_PILOT_ENABLED: 'true', HOT_PILOT_POLICY: JSON.stringify(policy)
};
test('Pilot is opt-in and rejects unsafe or ambiguous configuration', () => {
  assert.equal(readConfig({ ...env, HOT_PILOT_ENABLED: undefined }).pilot, undefined);
  for (const bad of [
    { STORE_DRIVER: 'json' }, { DATABASE_SSL: 'false' }, { DATABASE_SSL_REJECT_UNAUTHORIZED: 'false' },
    { DATABASE_URL: env.DATABASE_URL + '?sslmode=require' }, { NODE_ENV: 'development' },
    { CORS_ORIGIN: '*' }, { HOT_LIVE_OPERATOR_USER_IDS: 'USR-AU-001' }, { RECONCILIATION_USER_IDS: 'TEST-USER' },
    { HOT_PILOT_POLICY: '' }, { HOT_RECHARGE_BASE_URL: 'https://example.invalid/api/' },
    { HOT_PILOT_POLICY: JSON.stringify({ ...policy, perOrderCents: 0 }) },
    { HOT_PILOT_POLICY: JSON.stringify({ ...policy, targets: ['*'] }) }
  ]) assert.throws(() => readConfig({ ...env, ...bad }));
  const pilot = readConfig(env).pilot!;
  assert.equal(inPilotWindow(pilot, Date.parse(pilot.startsAt) - 1), false);
  assert.equal(inPilotWindow(pilot, Date.parse(pilot.endsAt)), false);
  assert.notEqual(readConfig({ ...env, HOT_LIVE_OPERATOR_USER_IDS: 'CHANGED-ID' }).pilot!.releaseId, pilot.releaseId);
});

test('The default network adapter refuses locked debits before authentication or transport', async () => {
  const gateway = new HotRechargeV3Adapter(readConfig({
    NODE_ENV: 'development', HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/api/v3/', HOT_RECHARGE_API_TOKEN: 'synthetic'
  }).hot);
  await assert.rejects(gateway.recharge({ productId: 100, target: policy.targets[0],
    amount: 1, currency: 'USD', agentReference: 'TEST-LOCKED' }), /outside the approved pilot/);
  await assert.rejects(gateway.completeReservedRecharge('TEST-LOCKED'), /disabled/);
});

test('Merchant URLs and secrets cannot advertise or simulate a live collection', async () => {
  const cfg = readConfig({ ...env, ECOCASH_API_URL: 'https://example.invalid', ECOCASH_WEBHOOK_SECRET: randomUUID(),
    ONEMONEY_API_URL: 'https://example.invalid', ONEMONEY_WEBHOOK_SECRET: randomUUID() });
  for (const rail of ['EcoCash', 'OneMoney', 'InnBucks', 'Card'] as const) {
    const adapter = getPaymentProviderAdapter(rail)!;
    assert.equal(adapter.getAvailability(cfg, true).available, false);
    await assert.rejects(adapter.initiateCollection({
      orderId: 'TEST', amount: 1, currency: 'USD', phoneNumber: policy.targets[0], purpose: 'deposit'
    }, cfg, true), /unavailable/);
  }
});

for (const driver of ['json', 'postgres'] as const) {
  test('Controlled pilot [' + driver + '] separate approval, review, funding caps, replay and emergency pause', async t => {
    const pg = driver === 'postgres' ? await startTempPostgres('hot_checkpoint7') : null;
    if (driver === 'postgres') assert.ok(pg);
    const dir = await mkdtemp(join(tmpdir(), 'hot-checkpoint7-'));
    const local = readConfig({
      NODE_ENV: 'test', STORE_DRIVER: driver, DATABASE_URL: pg?.url, LEDGER_PATH: join(dir, 'ledger.json'),
      JWT_SECRET: secret, HOT_RECHARGE_API_TOKEN: 'synthetic'
    });
    const seed = createDatabaseService(local);
    const servers: Awaited<ReturnType<typeof startHttp>>[] = [];
    t.after(async () => {
      for (const http of servers) await http.close();
      await seed.store.close();
      await pg?.close();
      await rm(dir, { recursive: true, force: true });
    });
    const actor = (n: number) => seed.registerUser('Fixture ' + n, '077000700' + n, 'test' + n + '@example.invalid', '654321');
    const a = await actor(1), b = await actor(2), finance = await actor(3), auditor = await actor(4);
    for (const u of [a, b]) await seed.depositUserBalance(u.id, 10, 'USD');
    const cfg = readConfig({ ...env, HOT_LIVE_OPERATOR_USER_IDS: a.id + ',' + b.id,
      RECONCILIATION_USER_IDS: finance.id + ',' + auditor.id });
    const calls: string[] = [];
    const gateway = {
      getAuthStatus: () => ({ mode: 'LIVE_HOT_V3' }),
      getProducts: async () => [{ productId: 100, accountTypeId: 3, name: 'Synthetic', currency: 'USD' }],
      recharge: async (request: RechargeRequest) => {
        calls.push(request.agentReference);
        return { ...request, reference: 'TEST-' + request.agentReference, status: 'SUCCESS', timestamp: time() };
      }
    } as any;
    const open = async () => {
      const db = new DatabaseService(createDatabaseService(local).store, { seedDemoRegistrationFloat: false }, cfg.pilot);
      const http = await startHttp(createApp({ config: cfg, database: db, gateway }));
      servers.push(http);
      return http;
    };
    const http = await open(), other = await open();
    const token = (id: string, seconds = 900) => ({ Authorization: 'Bearer ' + generateToken(id, secret, seconds) });
    const op = token(a.id), reviewer = token(finance.id);
    const purchase = '/api/v3/recharge', control = '/api/v3/admin/controls/purchases';
    const body = { productId: 100, target: policy.targets[0], amount: 2, currency: 'USD', agentReference: 'C7-A' };
    const approve = { purchasesPaused: false, approvalRef: policy.approvalRef, fundingRef: policy.fundingRef };
    await t.test('locked without approval and rejects bypass routes and overlong sessions', async () => {
      assert.equal((await http.request(purchase, body)).status, 401);
      assert.equal((await http.request(purchase, body, token(a.id, 3600))).status, 401);
      assert.equal((await http.request(purchase, body, op)).status, 403);
      assert.equal((await http.request(control, approve, op)).status, 403);
      assert.equal((await http.request(control, { purchasesPaused: false }, reviewer)).status, 403);
      for (const url of ['/api/webhooks/initiate-payment','/api/webhooks/ecocash','/api/webhooks/onemoney']) {
        assert.equal((await http.request(url, body)).status, 503);
      }
      assert.equal((await http.request('/api/v3/payments/initiate', { ...body, paymentMethod: 'Wallet',
        phoneNumber: body.target, purpose: 'deposit' }, op)).status, 503);
      assert.equal((await http.request('/api/v3/payments/methods', undefined, op)).data.mode, 'LOCKED');
      assert.equal(calls.length, 0);
    });
    await t.test('unproven historical receipts and paid failures require assigned, evidenced review without credit', async () => {
      const review = '/api/v3/admin/pilot/review';
      await seed.recordProviderEvent({ eventKey: 'LEGACY', provider: 'ecocash', providerReference: 'OLD',
        outcome: 'PAID', status: 'PROCESSED', userId: a.id, receivedAt: time(-999) });
      await seed.recordRecoveryException({ id: 'CASE', category: 'PROVIDER_EVENT_MANUAL_REVIEW',
        amount: 2, currency: 'USD', createdAt: time(), resolved: false, detail: 'Fixture', userId: a.id });
      assert.equal((await http.request(control, approve, reviewer)).status, 409);
      const queue = (await http.request('/api/v3/admin/pilot', undefined, reviewer)).data.queue;
      assert.equal(queue.receipts[0].eventKey, 'LEGACY');
      assert.equal(queue.exceptions[0].id, 'CASE');
      for (const input of [{ kind: 'exception', id: 'CASE' }, { kind: 'receipt', id: 'LEGACY' }]) {
        const claim = { ...input, action: 'claim' };
        const resolve = { ...input, action: 'resolve', result: 'NO_ADJUSTMENT_VERIFIED', evidenceRef: 'AUDIT-TEST' };
        assert.equal((await http.request(review, claim, op)).status, 403);
        assert.equal((await http.request(review, resolve, reviewer)).status, 409);
        assert.equal((await http.request(review, claim, reviewer)).status, 200);
        assert.equal((await other.request(review, resolve, token(auditor.id))).status, 409);
        assert.equal((await other.request(review, { ...resolve, evidenceRef: '' }, reviewer)).status, 409);
        assert.equal((await other.request(review, resolve, reviewer)).status, 200);
        assert.equal((await http.request(review, resolve, reviewer)).status, 409);
      }
      assert.equal((await seed.getUserById(a.id))?.walletBalanceUsd, 10);
      assert.equal((await http.request(control, approve, reviewer)).status, 200);
    });
    await t.test('only approved wallets, products and targets can dispatch', async () => {
      const methods = await http.request('/api/v3/payments/methods', undefined, op);
      assert.deepEqual(methods.data.methods.filter((m: any) => m.available).map((m: any) => m.method), ['Wallet']);
      const balance = (await http.request('/api/v3/account/balance/3', undefined, op)).data;
      assert.equal(balance.balanceSource, 'CUSTOMER_WALLET');
      assert.equal(balance.accounts[0].balance, 10);
      for (const change of [{ amount: 3 }, { paymentMethod: 'EcoCash' }, { target: '0770007009' },
        { productId: 41 }, { agentReference: '' }, { rechargeOptions: { makeReservation: true } }]) {
        assert.equal((await http.request(purchase, { ...body, ...change }, op)).status, 403);
      }
      assert.equal((await http.request(purchase + '/batch', [body], op)).status, 403);
      assert.equal((await http.request(purchase + '/reserve', body, op)).status, 403);
      assert.equal((await http.request(purchase + '/complete', body, op)).status, 403);
      assert.equal((await http.request(purchase, body, reviewer)).status, 403);
      assert.equal(calls.length, 0);
    });
    await t.test('parallel gateways enforce aggregate and personal ceilings and the pause switch', async () => {
      const race = await Promise.all([http.request(purchase, body, op),
        other.request(purchase, { ...body, agentReference: 'C7-B' }, op)]);
      assert.deepEqual(race.map(r => r.status).sort(), [200, 403]);
      assert.equal((await other.request(purchase, { ...body, agentReference: calls[0] }, op)).status, 200);
      assert.equal(calls.length, 1);
      assert.equal((await seed.getUserById(a.id))?.walletBalanceUsd, 8);
      assert.equal((await seed.getPaymentOrder(calls[0]))?.pilotApproval, policy.approvalRef);
      assert.equal((await http.request(control, { purchasesPaused: true, reason: 'Test' }, reviewer)).status, 200);
      const second = { ...body, agentReference: 'C7-C' };
      assert.equal((await other.request(purchase, second, token(b.id))).status, 503);
      assert.equal((await http.request(control, approve, reviewer)).status, 200);
      assert.equal((await other.request(purchase, second, token(b.id))).status, 200);
      assert.equal((await http.request(purchase, { ...body, amount: 1, agentReference: 'C7-D' }, op)).status, 403);
      assert.equal(calls.length, 2);
      assert.equal((await seed.getUserById(b.id))?.walletBalanceUsd, 8);
    });
  });
}
