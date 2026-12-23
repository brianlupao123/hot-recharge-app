import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import { generateToken } from '../../src/modules/auth/service';
import { createDatabaseService } from '../../src/services/database';
import { getPaymentProviderAdapter } from '../../src/infrastructure/payments/paymentProviderRegistry';
import { startHttp } from '../helpers/http';
import { startTempPostgres } from '../helpers/tempPostgres';

const methods = ['EcoCash', 'OneMoney', 'InnBucks', 'Card'] as const;
const path = '/api/v3/payments/initiate';

for (const driver of ['json', 'postgres'] as const) {
  test('Checkpoint 13 local collection simulation on ' + driver, async t => {
    const root = await mkdtemp(join(tmpdir(), 'hot-c13-'));
    const servers: Awaited<ReturnType<typeof startHttp>>[] = [];
    const pg = driver === 'postgres' ? await startTempPostgres('hot_c13') : undefined;
    t.after(async () => {
      try { await Promise.all(servers.map(server => server.close())); }
      finally {
        await pg?.close();
        await rm(root, { recursive: true, force: true });
      }
    });
    if (driver === 'postgres') assert.ok(pg, 'PostgreSQL is required');
    const secret = 'local-fixture-checkpoint-thirteen';
    const config = readConfig({ NODE_ENV: 'test', STORE_DRIVER: driver, LEDGER_PATH: join(root, 'ledger.json'),
      DATABASE_URL: pg?.url, PG_PREPARED_LEDGER_QUERIES: driver === 'postgres' ? 'true' : 'false',
      HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/', JWT_SECRET: secret });
    assert.ok(!config.hot.apiToken && !config.hot.accessCode && !config.restricted);
    const connect = async () => {
      const database = createDatabaseService(config);
      const server = await startHttp(createApp({ config, database }));
      servers.push(server);
      return { database, request: server.request };
    };
    const a = await connect();
    const db = a.database;
    const user = await db.registerUser('Fixture', '0770001301', 'first13@example.invalid', '246810');
    const second = await db.registerUser('Peer', '0770001302', 'other13@example.invalid', '246810');
    const b = await connect();
    if (driver === 'postgres') {
      await t.test('same-millisecond quota charges retain every count across gateways and reset at expiry', async () => {
        const now = Date.now();
        const key = 'login:ip:fixture';
        const charges = await Promise.all(Array.from({ length: 24 }, (_, i) =>
          (i % 2 ? db : b.database).consumeRateLimit(key, 15, 60_000, now)));
        assert.deepEqual(charges.map(x => x.count).sort((x,y) => x-y), Array.from({ length: 24 }, (_, i) => i + 1));
        assert.equal(charges.filter(x => x.allowed).length, 15);
        assert.equal((await db.consumeRateLimit(key, 15, 60_000, now + 59999)).count, 25);
        assert.equal((await db.consumeRateLimit('global:ip:fixture', 120, 60_000, now)).count, 1);
        const next = await Promise.all([db, db, b.database].map(store => store.consumeRateLimit(key, 15, 60_000, now + 60000)));
        assert.deepEqual(next.map(x => x.count).sort(), [1, 2, 3]);
        assert.ok(next.every(x => x.allowed && x.retryAfterSeconds === 60));
      });
      await t.test('successful login clears both failed attempt records across gateways', async () => {
        const now = Date.now();
        const key = 'fixture:' + user.email;
        await db.store.recordLoginFailure(key, 2, now + 60_000, user.id);
        assert.equal((await b.database.store.getLoginAttempt(key, now))?.count, 2);
        const login = await b.database.attemptLogin(user.email, '246810', 'fixture', now);
        assert.equal(login.user?.id, user.id);
        assert.equal(await db.store.getLoginAttempt(key, now), undefined);
        const updated = await db.getUserById(user.id);
        assert.equal(updated?.failedAttempts, 0);
        assert.ok(updated?.lastLogin);
      });
    }
    const auth = (id: string) => ({ Authorization: 'Bearer ' + generateToken(id, secret, 900) });
    const headers = auth(user.id);
    const methodsReply = await a.request('/api/v3/payments/methods', undefined, headers);
    assert.equal(methodsReply.data.mode, 'SANDBOX_FALLBACK');
    assert.ok(methodsReply.data.methods.every((row: any) => row.mode === 'SANDBOX_SIMULATED'));
    const base = { purpose: 'deposit', amount: 12.25, currency: 'USD', paymentMethod: 'EcoCash',
      phoneNumber: user.phone, idempotencyKey: 'C13-EcoCash-USD' };
    const expected = [user.walletBalanceZig, user.walletBalanceUsd];
    async function checkBalances(store = db) {
      const current = await store.getUserById(user.id);
      assert.deepEqual([current?.walletBalanceZig, current?.walletBalanceUsd], expected);
      assert.equal((await store.getUserById(second.id))?.walletBalanceUsd, second.walletBalanceUsd);
    }

    for (const method of methods) {
      for (const currency of ['USD', 'ZiG']) {
        await t.test(method + ' ' + currency + ' concurrent retry credits exactly once', async () => {
          const input = { ...base, currency, paymentMethod: method, idempotencyKey: 'C13-' + method + '-' + currency };
          const replies = await Promise.all([a, b, a].map(node => node.request(path, input, headers)));
          for (const reply of replies) {
            assert.equal(reply.status, 200);
            assert.equal(reply.data.status, 'SUCCESS');
            assert.equal(reply.data.paymentReference, 'PAY-' + input.idempotencyKey);
          }
          assert.equal(replies.filter(reply => reply.data.idempotent).length, 2);
          expected[currency === 'USD' ? 1 : 0] += input.amount;
          await checkBalances(b.database);
          assert.equal((await db.getPaymentOrder('PAY-' + input.idempotencyKey))?.status, 'DELIVERED');
        });
      }
    }
    await t.test('conflicting retries cannot redirect a deposit or disclose another account', async () => {
      for (const change of [{ phoneNumber: second.phone }, { amount: 10 }, { currency: 'ZiG' }, { paymentMethod: 'Card' }]) {
        assert.equal((await a.request(path, { ...base, ...change }, headers)).status, 409);
      }
      assert.equal((await b.request(path, base, auth(second.id))).status, 409);
      await checkBalances();
    });
    await t.test('two amounts racing for one new key have one winner', async () => {
      const input = { ...base, idempotencyKey: 'RACE-13' };
      const results = await Promise.all([a.request(path, input, headers), b.request(path, { ...input, amount: 8 }, headers)]);
      assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
      expected[1] += results[0].status === 200 ? input.amount : 8;
      await checkBalances();
    });
    await t.test('invalid keys, mixed purposes and wallet self-funding never credit', async () => {
      for (const change of [{ rechargeReference: 'R1' }, { idempotencyKey: 'x'.repeat(97) },
        { idempotencyKey: ' ' }, { idempotencyKey: 3 }, { amount: 1.001 }]) {
        assert.equal((await a.request(path, { ...base, ...change }, headers)).status, 400);
      }
      assert.equal((await a.request(path, { ...base, paymentMethod: 'Wallet' }, headers)).status, 503);
      await checkBalances();
    });
    await t.test('simulated pending and failed collections never credit the wallet', async () => {
      const adapter = getPaymentProviderAdapter('OneMoney')!;
      const original = adapter.initiateCollection;
      try {
        for (const status of ['FAILED', 'PENDING'] as const) {
          adapter.initiateCollection = async req => ({ status, accepted: status !== 'FAILED',
            providerReference: req.orderId, message: status });
          const input = { ...base, paymentMethod: 'OneMoney', idempotencyKey: 'C13-' + status };
          for (const node of [a, b]) {
            const reply = await node.request(path, input, headers);
            assert.equal(reply.data.status, status);
            assert.equal(reply.data.success, status !== 'FAILED');
          }
          await checkBalances();
        }
      } finally { adapter.initiateCollection = original; }
    });
    await t.test('a pause between preview and commit prevents both the order and the credit', async () => {
      const adapter = getPaymentProviderAdapter('EcoCash')!;
      const original = adapter.initiateCollection;
      const input = { ...base, idempotencyKey: 'PAUSE-13' };
      try {
        adapter.initiateCollection = async (...args) => {
          await b.database.setSystemControls({ purchasesPaused: true, pauseReason: 'Test pause' });
          return original(...args);
        };
        const reply = await a.request(path, input, headers);
        assert.equal(reply.status, 503);
        assert.equal(reply.data.code, 'PURCHASES_PAUSED');
        assert.equal(await db.getPaymentOrder('PAY-PAUSE-13'), undefined);
        await checkBalances();
      } finally {
        adapter.initiateCollection = original;
        await db.setSystemControls({ purchasesPaused: false, pauseReason: null });
      }
    });
    await t.test('reopening both gateways preserves the committed result', async () => {
      await Promise.all(servers.splice(0).map(server => server.close()));
      const restarted = await connect();
      const replay = await restarted.request(path, base, headers);
      assert.equal(replay.data.idempotent, true);
      assert.equal(replay.data.status, 'SUCCESS');
      await checkBalances(restarted.database);
    });
  });
}
