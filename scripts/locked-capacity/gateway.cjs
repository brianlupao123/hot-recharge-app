// One isolated production-mode gateway, reached only over verified local HTTPS.
// The parent supplies a newly created database and short-lived keys over IPC.
const assert = require('node:assert/strict');
const { createServer } = require('node:https');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const { once } = require('node:events');
const { monitorEventLoopDelay } = require('node:perf_hooks');
const local = createRequire(resolve('package.json'));
const { readConfig } = local('./dist/config');

let listener, db, closing, profileStats;
const delay = monitorEventLoopDelay({ resolution: 10 });
let cpu = process.cpuUsage();
const stop = () => closing ??= (async () => {
  if (listener?.listening) await new Promise(resolve => listener.close(resolve));
  await db?.store.close();
  if (process.connected) process.disconnect();
})();

async function start({ databaseUrl, secret, ca, key, cert, revision, web, port, initializePause, profile, trial }) {
  assert.equal(new URL(databaseUrl).hostname, '127.0.0.1');
  assert.ok(port === 34493 || port === 34494);
  const config = readConfig({
    DATABASE_URL: databaseUrl, DATABASE_SSL: 'true', DATABASE_SSL_REJECT_UNAUTHORIZED: 'true',
    DATABASE_SSL_CA: ca, NODE_ENV: 'production', STORE_DRIVER: 'postgres', HOT_RELEASE_SHA: revision,
    PG_PREPARED_LEDGER_QUERIES: trial ? 'true' : 'false',
    HOT_PILOT_ENABLED: 'false', HOT_LIVE_OPERATOR_USER_IDS: 'TEST-000001',
    JWT_SECRET: secret, CORS_ORIGIN: 'https://127.0.0.1:34493',
    HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/', TRUST_PROXY_HOPS: '0'
  });
  assert.ok(config.restricted && config.production && !config.pilot && !config.hot.accessCode &&
    !config.hot.apiToken && config.liveOperatorUsers.size === 1 && !config.reconciliationUsers.size);
  // The compatibility database singleton reads process.env when app loads.
  Object.assign(process.env, { DATABASE_URL: databaseUrl, DATABASE_SSL_CA: ca, JWT_SECRET: secret,
    HOT_PILOT_ENABLED: 'false', HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/' });
  const { createApp } = local('./dist/app');
  const app = createApp({ config });
  db = app.locals.database;
  assert.equal(db, app.locals.previewDatabase);
  assert.ok((await db.checkReadiness()).ok);
  if (trial) assert.ok(db.store.prepared && db.store.pool.options.max === 8);
  // Measure the entire wait, including time queued before pg.connect().
  if (profile) profileStats = require('./pool-profile.cjs').instrument(db.store.checkouts ?? db.store.pool);
  // Check the actual shared quota store before exercising any routes.
  // Report only SQLSTATE to the controller if the write fails.
  assert.ok((await db.consumeRateLimit('test:boot:' + port, 20, 60000, Date.now())).allowed);
  if (initializePause) await db.setSystemControls({ purchasesPaused: true, pauseReason: 'Isolated capacity test' });
  if (web) {
    const serve = local('express').static(web, { index: false, redirect: false, dotfiles: 'deny' });
    app.get('/', (_req, res) => res.sendFile(resolve(web, 'index.html')));
    // No legacy download page, APK or QR distribution on the test listener.
    app.use((req, res, next) => {
      if (req.path.startsWith('/_expo/static/') || req.path.startsWith('/assets/') || req.path === '/favicon.ico') {
        return serve(req, res, next);
      }
      next();
    });
  }
  listener = createServer({ key: readFileSync(key), cert: readFileSync(cert), minVersion: 'TLSv1.2' }, app);
  listener.listen(port, '127.0.0.1');
  await once(listener, 'listening');
  delay.enable();
  process.send({ ready: true, revision: config.revision });
}

assert.ok(process.send, 'Start with scripts/locked-capacity/run.cjs');
process.on('disconnect', () => void stop());
process.on('message', async message => {
  try {
    if (message.action === 'start') return await start(message);
    if (message.action === 'stop') return await stop();
    if (message.action === 'stats') {
      const used = process.cpuUsage(cpu);
      cpu = process.cpuUsage();
      const pool = db.store.pool;
      process.send({ cpuMs: (used.user + used.system) / 1000, rssMiB: Math.round(process.memoryUsage().rss / 1048576),
        loopP99Ms: Math.round(delay.percentile(99) / 1e6), poolSize: pool?.totalCount,
        waiting: db.store.checkouts?.waiting ?? pool?.waitingCount, checkout: db.store.checkouts?.metrics,
        profile: profileStats?.(), overflowTotals: {
          reads: db.store.admissions.overflowBatches, audits: db.store.audits.overflowBatches
        } });
      delay.reset();
    }
  } catch (error) {
    process.send({ failed: error.code || error.name });
    await stop();
    process.exitCode = 1;
  }
});
