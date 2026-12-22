// Run from the repository root after building server/dist. No URL or external
// database argument is accepted. The only load destination is TLS loopback.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { fork, execFileSync } = require('node:child_process');
const { resolve, join } = require('node:path');
const { readFileSync, readdirSync } = require('node:fs');
const { createRequire } = require('node:module');
const { once } = require('node:events');
const { setTimeout: wait } = require('node:timers/promises');
const os = require('node:os');
const { certificates, populate, verifyLedger } = require('./fixture.cjs');
const { userId, origin, client, measure, distribution } = require('./traffic.cjs');
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const profile = process.argv[2] === '--local-profile';
const confirm25 = profile && process.argv[3] === '--confirm-25';
const soak = profile && process.argv[3] === '--soak';
const extended = soak || confirm25;
const smallPool = profile && process.argv[extended ? 4 : 3] === '--small-pool';
const confirm500 = process.argv[2] === '--capacity-confirm-500';
const endurance = process.argv[2] === '--local-endurance';
const localMillion = process.argv[2] === '--local-million';
const trial = localMillion || endurance || confirm500 || ['--capacity-trial', '--capacity-smoke'].includes(process.argv[2]);
const resilience = trial || profile || ['--resilience', '--resilience-smoke', '--resilience-recovery'].includes(process.argv[2]);
const web = !resilience && process.argv[2] ? resolve(process.argv[2]) : null;
const quick = process.argv[3] === '--quick';
const confirm = process.argv[3] === '--confirm';
const cap = confirm ? 256 : 128;
assert.ok(resilience ? process.argv.length === 3 + Number(extended) + Number(smallPool) : web && !process.argv[4] && (quick || confirm || !process.argv[3]),
  'Usage: node scripts/locked-capacity/run.cjs WEB_EXPORT [--quick|--confirm] or --resilience[-smoke|-recovery] or --local-profile [--soak|--confirm-25] [--small-pool] or --local-endurance or --local-million or --capacity-trial or --capacity-smoke or --capacity-confirm-500');
let entries, js;
if (web) {
  const staticDir = join(web, '_expo/static/js/web');
  entries = readdirSync(staticDir).filter(f => /^index-[a-f0-9]+\.js$/.test(f));
  assert.equal(entries.length, 1);
  js = readFileSync(join(staticDir, entries[0]), 'utf8');
  assert.ok(js.includes(origin) && !js.includes('hot-recharge-v3-gateway.onrender.com'), 'Wrong API in web build. Export with --clear.');
  assert.ok(readFileSync(join(web, 'index.html'), 'utf8').includes(entries[0]));
}
process.chdir(resolve(__dirname, '../../server'));
for (const name of Object.keys(process.env)) {
  if (/^(PG(?!_BIN_DIR$)|DATABASE|HOT_|JWT_|TEST_POSTGRES|ECOCASH|ONEMONEY)/i.test(name)) delete process.env[name];
}
process.env.DOTENV_CONFIG_PATH = process.platform === 'win32' ? 'NUL' : '/dev/null';
const local = createRequire(resolve('package.json'));
local('ts-node/register/transpile-only');
const { startTempPostgres } = local('./tests/helpers/tempPostgres');
const { generateToken } = local('./dist/modules/auth/service');
const { hashPin } = local('./dist/infrastructure/security/pinCrypto');
const { Client } = local('pg');
const emit = data => console.log(JSON.stringify(data));

async function deployed(pg, keys, secret, port = 34493, initializePause = true) {
  const child = fork(join(__dirname, 'gateway.cjs'), [], {
    windowsHide: true, env: { NODE_ENV: 'production', DOTENV_CONFIG_PATH: process.env.DOTENV_CONFIG_PATH,
      ...(trial ? { PG_POOL_MAX: '8' } : smallPool ? { PG_POOL_MAX: '4' } : {}),
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: os.tmpdir(), TMP: os.tmpdir() }
  });
  let ended = false;
  const closed = once(child, 'exit').then(([code]) => { ended = true; return code; });
  const stop = async () => {
    if (ended) return;
    if (child.connected) child.send({ action: 'stop' });
    const timer = setTimeout(() => child.kill(), 10000);
    try { assert.equal(await closed, 0); } finally { clearTimeout(timer); }
  };
  async function ask(message) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const result = once(child, 'message', { signal: controller.signal });
      child.send(message);
      const [response] = await result;
      if (response.failed) throw new Error('Gateway failed ' + response.failed);
      return response;
    } finally { clearTimeout(timeout); }
  }
  try {
    const response = await ask({ action: 'start', databaseUrl: pg.url, secret, ca: keys.db.ca,
      key: keys.web.key, cert: keys.web.cert, web, revision, port, initializePause, profile: profile || trial, trial });
    assert.deepEqual(response, { ready: true, revision });
    return { stop, stats: () => ask({ action: 'stats' }) };
  } catch (error) { await stop().catch(() => {}); throw error; }
}

async function preflight(send, token) {
  for (const name of ['health', 'ready']) {
    const { status, data, headers } = await send('/api/' + name);
    assert.equal(status, 200);
    assert.equal(headers['access-control-allow-origin'], origin);
    assert.deepEqual(data.release, { revision, production: true, pilotEnabled: false });
    if (name === 'ready') {
      assert.equal(data.database.driver, 'postgres');
      assert.equal(data.database.ok, true);
    } else {
      assert.equal(data.environment, 'RESTRICTED');
      assert.deepEqual(data.paymentRails, []);
    }
  }
  if (web) {
    assert.equal((await send('/', null, null, true)).status, 200);
    assert.equal((await send('/_expo/static/js/web/' + entries[0], null, null, true)).data === js, true);
  }
  const methods = await send('/api/v3/payments/methods', token);
  assert.equal(methods.status, 200, 'Methods returned ' + methods.status + ' ' + (methods.data?.code || ''));
  assert.equal(methods.data.mode, 'LOCKED');
  assert.ok(methods.data.paused && methods.data.methods.every(m => !m.available));
  const input = { productId: 100, amount: 1, currency: 'USD', target: '0770000000', agentReference: 'TEST-' + randomUUID() };
  const debit = await send('/api/v3/recharge', token, input);
  assert.equal(debit.status, 403);
  assert.equal(debit.data.code, 'PILOT_LOCKED');
  assert.equal(debit.data.phase, 'PRE_DISPATCH');
  for (const path of ['/api/v3/payments/initiate', '/api/webhooks/ecocash', '/api/webhooks/onemoney']) {
    const blocked = await send(path, token, { amount: 1, currency: 'USD', paymentMethod: 'EcoCash',
      phoneNumber: input.target, purpose: 'deposit' });
    assert.equal(blocked.status, 503);
    assert.equal(blocked.data.code, 'COLLECTION_UNAVAILABLE');
  }
}

async function loginSample(send, pin) {
  const samples = [];
  for (let i = 1; i <= 15; i++) {
    const start = performance.now();
    const { status, data } = await send('/api/auth/login', null, { identifier: 'test' + i + '@example.invalid', pin });
    assert.equal(status, 200);
    assert.equal(data.user.id, userId(i));
    assert.ok(data.token);
    samples.push(performance.now() - start);
  }
  const limited = await send('/api/auth/login', null, { identifier: 'test1@example.invalid', pin });
  assert.equal(limited.status, 429);
  assert.equal(limited.data.scope, 'login');
  return { successful: samples.length, sequentialMs: distribution(samples), nextStatus: limited.status };
}

async function exercise(pg, conn, keys) {
  const secret = randomUUID();
  const users = quick ? 100 : 10000;
  let service = await deployed(pg, keys, secret);
  let http = client(keys.web.ca, cap);
  try {
    // Check the gateway session immediately after boot. It can idle out while
    // the separate fixture connection inserts the history on slower disks.
    const { rows: [config] } = await conn.query(`SELECT current_setting('server_version') AS postgres,
      current_setting('fsync') AS fsync, current_setting('synchronous_commit') AS synchronous_commit,
      current_setting('full_page_writes') AS full_page_writes,
      (SELECT version FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls,
      (SELECT COUNT(*)::int FROM hot_ledger.schema_migrations) AS migrations,
      (SELECT COUNT(*)::int FROM pg_stat_ssl WHERE pid<>pg_backend_pid() AND ssl) AS gateway_connections`);
    assert.ok(config.tls, 'Missing verified SQL inspection session');
    assert.ok(config.gateway_connections > 0, 'Missing gateway TLS connection');
    assert.ok(config.migrations >= 5, 'Incomplete schema');
    for (const key of ['fsync','synchronous_commit','full_page_writes']) assert.equal(config[key], 'on', key);
    emit({ stage: 'initializing', users, ...config });
    const pin = await populate(conn, users, hashPin);
    emit({ stage: 'deployment', revision, at: new Date().toISOString(), quick, node: process.version,
      platform: process.platform, logicalCpus: os.cpus().length, availableCpus: os.availableParallelism(),
      ramMiB: Math.round(os.totalmem()/1048576), freeMiB: Math.round(os.freemem()/1048576), ...config,
      ...await verifyLedger(conn, users), entry: entries[0] });
    const tokens = Array.from({ length: users + 1 }, (_, n) => generateToken(userId(n), secret, 900));
    await preflight(http.send, tokens[1]);
    emit({ stage: 'locked', pilotEnabled: false, debit: 403, collection: 503, webhooks: 503,
      login: await loginSample(http.send, pin) });
    const audits = async () => (await conn.query('SELECT count(*)::int AS n FROM hot_ledger.audit_logs')).rows[0].n;
    await wait(500);
    const baseline = await audits();
    let expected = 0;
    async function phase(label, count, cycles, burst = false, offset = 0) {
      const row = await measure({ users: count, cycles, label, tokens, burst, offset, cap,
        send: http.send, stats: service.stats });
      expected += row.successes;
      emit({ stage: 'load', ...row });
      if (label === 'cold' || label === 'smoke') assert.equal(row.successes, row.planned);
      assert.ok(!row.errors.invalid && !row.errors['401'] && !row.errors['403'], 'Unexpected session or data');
      await wait(500);
      return row.pass;
    }
    // Record cold TLS / pool startup separately, including any missed latency goals.
    // Require all responses to be correct before testing steady-state capacity.
    await phase('cold', 10, 1, true);
    let confirmed = 0, firstFailure = null;
    if (quick) {
      await phase('smoke', 20, 5);
    } else if (confirm) {
      // Independent validation run. Hold the cadence and SLOs constant but
      // increase the number of in-flight requests the generator can admit.
      for (const n of [3000, 4000, 5000]) {
        await wait(3000);
        if (!await phase('sustain', n, 20, false, 5000)) {
          firstFailure = n;
          break;
        }
        confirmed = n;
      }
      assert.ok(await phase('recovery', 25, 5), 'Failed to recover after load');
    } else {
      const passed = [];
      for (const n of [25, 100, 250, 500, 1000, 2000, 4000]) {
        if (await phase('ramp', n, 5)) { passed.push(n); continue; }
        firstFailure = n;
        const middle = Math.floor(((passed.at(-1) || 0) + n) / 2);
        await wait(3000);
        if (await phase('refine', middle, 5)) passed.push(middle);
        break;
      }
      for (const n of passed.reverse()) {
        await wait(3000);
        if (await phase('sustain', n, 20, false, 5000)) { confirmed = n; break; }
      }
      for (const n of [10, 25, 50, 100]) {
        await phase('burst', n, 1, true, 9000);
      }
      assert.ok(await phase('recovery', 25, 5), 'Failed to recover after load');
    }
    let observed = 0;
    for (let i = 0; i < 100; i++) {
      observed = (await audits()) - baseline;
      if (observed >= expected) break;
      await wait(100);
    }
    assert.ok(observed >= expected, 'Missing audit writes');
    await verifyLedger(conn, users);
    http.close();
    await service.stop();
    service = await deployed(pg, keys, secret, 34493, false);
    http = client(keys.web.ca, cap);
    await preflight(http.send, tokens[1]);
    emit({ stage: 'verified', restart: true, firstFailure, confirmedUsers: confirmed,
      successfulReads: expected, auditRows: observed, ...await verifyLedger(conn, users) });
  } finally {
    http.close();
    await service.stop();
  }
}

async function main() {
  if (resilience) {
    return require('./resilience.cjs').run({ smoke: ['--resilience-smoke', '--capacity-smoke'].includes(process.argv[2]), trial, confirm500, localMillion,
      recoveryOnly: process.argv[2] === '--resilience-recovery', profile, soak, confirm25, smallPool, endurance,
      revision, startTempPostgres, Client, hashPin, generateToken, deployed, preflight, emit });
  }
  const pg = await startTempPostgres('hot_capacity', {
    pgOptions: '-c fsync=on -c synchronous_commit=on -c full_page_writes=on -c shared_buffers=64MB -c max_connections=48'
  });
  assert.ok(pg && !pg.isExternal && pg.rootDir && new URL(pg.url).hostname === '127.0.0.1');
  try {
    const keys = await certificates(pg, Client);
    const conn = new Client({ connectionString: pg.url, ssl: { ca: keys.db.ca, rejectUnauthorized: true } });
    await conn.connect();
    try { await exercise(pg, conn, keys); } finally { await conn.end(); }
  } finally { await pg.close(); }
  emit({ stage: 'closed', at: new Date().toISOString() });
}

main().catch(error => { console.error(error.stack); process.exitCode = 1; });
