// From the project root: node scripts/verify-payment-roundtrip.cjs
// Real repository, recharge service and stores. Only the device, transport and carrier are simulated.
const assert = require('node:assert/strict');
const { createRequire, register } = require('node:module');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const server = resolve(__dirname, '../server');
const mobile = file => pathToFileURL(resolve(__dirname, '../mobile', file)).href;
process.chdir(server);
delete process.env.TEST_POSTGRES_URL;
process.env.DOTENV_CONFIG_PATH = process.platform === 'win32' ? 'NUL' : '/dev/null';
const backend = createRequire(resolve(server, 'package.json'));
backend('./tests/setup.cjs');
backend('ts-node/register/transpile-only');
const { readConfig } = backend('./src/config');
const { createDatabaseService } = backend('./src/services/database');
const { RechargeService } = backend('./src/modules/recharges/service');
const { startTempPostgres } = backend('./tests/helpers/tempPostgres');
register(mobile('tests/ts-loader.mjs'));

async function exercise(store) {
  const { createRechargeRepository } = await import(mobile('src/data/repositories/rechargeRepository.ts'));
  const { HttpError, TransportError } = await import(mobile('src/core/http/apiClient.ts'));
  const pg = store === 'postgres' ? await startTempPostgres('c6_mobile_local') : undefined;
  if (store === 'postgres') {
    assert.ok(pg && !pg.isExternal && new URL(pg.url).hostname === '127.0.0.1');
  }
  let db;
  try {
    db = createDatabaseService(readConfig({
      NODE_ENV: 'test', STORE_DRIVER: store, LEDGER_PATH: process.env.LEDGER_PATH,
      DATABASE_URL: pg?.url, JWT_SECRET: 'checkpoint6-disposable-test-secret',
      HOT_RECHARGE_API_TOKEN: 'synthetic-local-only'
    }));
    const user = await db.registerUser('Round Trip', '0770006100', 'roundtrip@example.invalid', '654321');
    await db.depositUserBalance(user.id, 10, 'USD');
    const calls = [], submissions = [], lookups = [];
    const service = new RechargeService(db, {
      getProducts: async () => [{ name: 'Test', productId: 100, accountTypeId: 3,
        currency: 'USD', minAmount: 0.5, maxAmount: 100 }],
      recharge: async request => {
        calls.push(request.agentReference);
        return { ...request, reference: 'TEST-' + request.agentReference, status: 'SUCCESS',
          timestamp: new Date().toISOString(), message: 'Test fulfillment' };
      }
    }, user.id);
    let now = Date.now(), seq = 0, fault;
    const make = () => createRechargeRepository({
      getSession: async () => ({ user: { id: user.id }, token: 'test', tokenExpired: false }),
      uuid: () => store + '-' + (++seq),
      now: () => now,
      hotV3: {
        async transaction(ref) {
          lookups.push(ref);
          return service.transaction(ref);
        },
        async recharge(request) {
          const ref = request.agentReference;
          submissions.push(ref);
          if (ref === 'DEFER') await db.setSystemControls({ purchasesPaused: now < deadline });
          let result;
          try {
            result = await service.submit(request);
          } catch (err) {
            if (err.code !== 'PURCHASES_PAUSED') throw err;
            throw new HttpError(err.message, err.status, ref === 'DEFER' ? '120' : null, err.code);
          } finally {
            if (ref === 'DEFER') await db.setSystemControls({ purchasesPaused: false });
          }
          const responseFault = fault;
          fault = undefined;
          if (responseFault === '502') throw new HttpError('Lost response', 502, null, 'UPSTREAM_UNCERTAIN');
          if (responseFault === 'disconnect') throw new TransportError('Lost response');
          return result.recharge;
        }
      }
    });
    const repo = make();
    const input = { productId: 100, target: '0770006100', amount: 1, currency: 'USD', paymentMethod: 'Wallet' };
    const deadline = now + 120000;
    await db.setSystemControls({ purchasesPaused: true });
    await assert.rejects(repo.recharge(input), e => e.status === 503 && e.code === 'PURCHASES_PAUSED');
    assert.equal(calls.length, 0);
    await db.setSystemControls({ purchasesPaused: false });
    assert.equal((await make().recharge(input)).status, 'SUCCESS');
    assert.equal(submissions[0], submissions[1]);
    assert.deepEqual(calls, [submissions[0]]);

    await repo.queueOutboxTransaction({ ...input, agentReference: 'DEFER' });
    await repo.queueOutboxTransaction({ ...input, agentReference: 'NEXT', target: '0770006101' });
    assert.equal(await repo.syncOfflineOutbox(), 1);
    assert.deepEqual((await repo.getOutboxQueue()).map(row => row.id), ['DEFER']);
    assert.equal(calls[1], 'NEXT');
    now = deadline - 1;
    assert.equal(await make().syncOfflineOutbox(), 0);
    assert.equal(submissions.filter(ref => ref === 'DEFER').length, 1);
    now++;
    assert.equal(await make().syncOfflineOutbox(), 1);
    assert.equal(calls[2], 'DEFER');

    fault = '502';
    await assert.rejects(repo.recharge(input), e => e.status === 502);
    const original = calls.at(-1);
    await repo.recharge({ ...input, target: '0770006102' });
    assert.equal((await make().recharge(input)).agentReference, original);
    assert.deepEqual(lookups, [original]);
    assert.equal(calls.length, 5);

    fault = 'disconnect';
    const pending = await repo.recharge(input);
    assert.equal(pending.status, 'PENDING');
    assert.match(pending.message, /unknown.*do not pay again/i);
    assert.ok(pending.message.includes(calls.at(-1)));
    assert.equal(await make().syncOfflineOutbox(), 1);
    assert.equal((await repo.getOutboxQueue()).length, 0);
    assert.deepEqual(lookups, [original, pending.agentReference]);
    assert.equal(calls.length, 6);
    assert.equal(new Set(calls).size, 6);
    const balance = (await db.getUserById(user.id)).walletBalanceUsd;
    assert.equal(balance, 4);
    console.log(JSON.stringify({ store, scenariosPassed: 5, carrierCalls: calls.length,
      statusLookups: lookups.length, initialUsd: 10, finalUsd: balance }));
  } finally {
    try { await db?.store.close(); } finally { await pg?.close(); }
  }
}

exercise('json').then(() => exercise('postgres')).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
