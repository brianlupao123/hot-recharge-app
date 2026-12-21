// Run after npm --prefix server run build. Local, synthetic data only.
const { resolve } = require('node:path');
const { createRequire } = require('node:module');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const root = resolve(__dirname, '../..');
const { certificates, populate, verifyLedger } = require(resolve(root, 'scripts/locked-capacity/fixture.cjs'));
const { userId, distribution } = require(resolve(root, 'scripts/locked-capacity/traffic.cjs'));
process.chdir(resolve(root, 'server'));
for (const name of Object.keys(process.env)) {
  if (/^(PG(?!_BIN_DIR$)|DATABASE|HOT_|JWT_|TEST_POSTGRES|ECOCASH|ONEMONEY)/i.test(name)) delete process.env[name];
}
process.env.DOTENV_CONFIG_PATH = process.platform === 'win32' ? 'NUL' : '/dev/null';
process.env.PG_POOL_MAX = '1';
const local = createRequire(resolve('package.json'));
local('./tests/setup.cjs');
local('ts-node/register/transpile-only');
const { startTempPostgres } = local('./tests/helpers/tempPostgres');
const { hashPin } = local('./dist/infrastructure/security/pinCrypto');
const { createDatabaseService } = local('./dist/services/database');
const { readConfig } = local('./dist/config');
const { Client } = local('pg');

async function verify() {
  const pg = await startTempPostgres('hot_private_plans', {
    pgOptions: '-c fsync=on -c synchronous_commit=on -c full_page_writes=on'
  });
  assert.ok(pg && !pg.isExternal && pg.rootDir && new URL(pg.url).hostname === '127.0.0.1');
  let conn;
  const stores = [];
  try {
    const keys = await certificates(pg, Client);
    conn = new Client({ connectionString: pg.url, ssl: { ca: keys.db.ca, rejectUnauthorized: true } });
    await conn.connect();
    for (const mode of ['false', 'true']) {
      const config = readConfig({
        NODE_ENV: 'production', PG_PREPARED_LEDGER_QUERIES: mode, JWT_SECRET: randomUUID(),
        DATABASE_URL: pg.url, DATABASE_SSL: 'true', DATABASE_SSL_CA: keys.db.ca, STORE_DRIVER: 'postgres',
        HOT_PILOT_ENABLED: 'false', HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/'
      });
      assert.ok(config.restricted && !config.pilot && !config.hot.accessCode && !config.hot.apiToken);
      const store = createDatabaseService(config);
      stores.push(store);
      assert.ok((await store.checkReadiness()).ok);
    }
    await stores[0].setSystemControls({ purchasesPaused: true, pauseReason: 'Isolated query test' });
    await populate(conn, 1000, hashPin);
    const samples = [[], []];
    let fasterPairs = 0;
    // Alternate the first reader to balance buffer warming. Skip 12 warm-up pairs.
    for (let i = -12; i < 160; i++) {
      const n = 1 + ((i + 12) * 37) % 1000;
      const results = [];
      const times = [];
      for (const j of (i % 2 === 0 ? [0, 1] : [1, 0])) {
        const start = performance.now();
        const resp = await stores[j].getUserAgentMetrics(userId(n), '2026-12-01');
        const ms = performance.now() - start;
        results[j] = resp;
        assert.equal(resp.transactionCount, 10);
        assert.equal(resp.settledUsd, 20);
        if (i >= 0) {
          samples[j].push(ms);
          times[j] = ms;
        }
      }
      assert.deepEqual(results[0], results[1]);
      if (i >= 0 && times[1] < times[0]) fasterPairs++;
    }
    const plans = [];
    for (const service of stores) {
      const client = await service.store.pool.connect();
      try {
        const { rows } = await client.query(
          "SELECT name, generic_plans::int, custom_plans::int FROM pg_prepared_statements WHERE name='ledger_v1_analytics_00'"
        );
        plans.push(rows);
      } finally { client.release(); }
    }
    assert.equal(plans[0].length, 0);
    assert.equal(plans[1].length, 1);
    const snapshot = await verifyLedger(conn, 1000);
    console.log(JSON.stringify({
      samples: samples[0].length, unnamedMs: distribution(samples[0]), preparedMs: distribution(samples[1]),
      fasterPairs, plan: plans[1][0], snapshot
    }));
  } finally {
    try {
      await Promise.all(stores.map(x => x.store.close()));
      await conn?.end();
    } finally { await pg.close(); }
  }
}
verify().catch(error => { console.error(error.stack); process.exitCode = 1; });
