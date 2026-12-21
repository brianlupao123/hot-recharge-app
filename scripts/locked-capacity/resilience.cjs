// Isolated TLS rehearsal. The only possible targets are two child gateways
// and temporary PostgreSQL clusters created for this invocation.
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { statfsSync, statSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const os = require('node:os');
const { promisify } = require('node:util');
const { setTimeout: wait } = require('node:timers/promises');
const { certificates, populate, verifyLedger } = require('./fixture.cjs');
const { userId, client, distribution, measure } = require('./traffic.cjs');

const elapsed = started => Math.round(performance.now() - started);
const freeGiB = path => {
  const fs = statfsSync(path);
  return Math.floor(fs.bavail * fs.bsize / 1024 ** 3);
};

function localOnly(pg) {
  assert.ok(pg && pg.rootDir && pg.binDir && pg.isExternal === false);
  const url = new URL(pg.url);
  assert.equal(url.protocol, 'postgresql:');
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.hostname, pg.host);
  assert.equal(url.port, String(pg.port));
  assert.equal(url.pathname, '/' + pg.dbName);
  assert.equal(url.username, 'hot_test_user');
  assert.equal(pg.user, url.username);
  assert.ok(['hot_primary', 'hot_standby'].includes(pg.dbName));
  assert.ok(!url.password && !url.search && !url.hash);
}

async function archiveTool(pg, tool, file) {
  localOnly(pg);
  assert.equal(tool, pg.dbName === 'hot_primary' ? 'pg_dump' : 'pg_restore');
  const args = ['--host', pg.host, '--port', String(pg.port), '--username', pg.user,
    '--no-password', '--dbname', pg.dbName, '--no-owner', '--no-acl'];
  if (tool === 'pg_dump') args.push('--format=custom', '--compress=1', '--file', file);
  else args.push('--exit-on-error', '--single-transaction', file);
  const exe = join(pg.binDir, tool + (process.platform === 'win32' ? '.exe' : ''));
  await promisify(execFile)(exe, args, { windowsHide: true, timeout: 360000, env: {
    ...process.env, PGSSLMODE: 'verify-full', PGSSLROOTCERT: join(pg.rootDir, 'data', 'server.crt')
  } });
}

// Include the complete application schema, including immutable audit rows,
// rather than relying only on account counts or rounded currency totals.
async function inventory(conn) {
  const { rows } = await conn.query("SELECT tablename FROM pg_tables WHERE schemaname='hot_ledger' ORDER BY tablename");
  assert.ok(rows.length > 10);
  const snapshot = {};
  for (const { tablename } of rows) {
    assert.match(tablename, /^[a-z][a-z0-9_]*$/);
    const sql = 'SELECT count(*)::int AS rows, sum(hashtextextended(t::text,0)::numeric)::text AS fingerprint ' +
      'FROM hot_ledger."' + tablename + '" t';
    snapshot[tablename] = (await conn.query(sql)).rows[0];
  }
  return snapshot;
}

// Compare the actual login predicates with and without migration 006 on
// the disposable restored cluster, before it serves traffic. Roll back all
// DDL and verify the original table fingerprints before cutover.
async function loginPlans(standby, users) {
  localOnly(standby.pg);
  assert.equal(standby.pg.dbName, 'hot_standby');
  const conn = standby.conn;
  const migration = join(__dirname, '../../server/migrations/006_login_identifier_index');
  async function inspect() {
    const { rows } = await conn.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
      SELECT u.data, COALESCE((SELECT json_object_agg(sa.account_type_id, sa.balance_cents)
        FROM hot_ledger.stock_accounts sa WHERE sa.user_id=u.id), '{}'::json) AS balances
      FROM hot_ledger.users u
      WHERE lower(u.phone)=$1 OR lower(u.email)=$1 OR lower(u.id)=$1 LIMIT 1`,
      ['test' + users + '@example.invalid']);
    const result = rows[0]['QUERY PLAN'][0];
    assert.equal(result.Plan['Actual Rows'], 1);
    const indexes = [];
    let scanned = 0;
    function visit(node) {
      if (node['Index Name']) indexes.push(node['Index Name']);
      if (node['Relation Name'] === 'users') scanned += node['Rows Removed by Filter'] || 0;
      for (const child of node.Plans || []) visit(child);
    }
    visit(result.Plan);
    return { ms: result['Execution Time'], indexes, filtered: scanned,
      blocks: result.Plan['Shared Hit Blocks'] + result.Plan['Shared Read Blocks'] };
  }
  await conn.query('ANALYZE hot_ledger.users; ANALYZE hot_ledger.stock_accounts');
  const indexed = await inspect();
  if (users === 1000000) assert.ok(indexed.indexes.includes('users_id_lower_idx'));
  await conn.query('BEGIN');
  try {
    await conn.query(readFileSync(migration + '.down.sql', 'utf8'));
    const original = await inspect();
    assert.ok(!original.indexes.includes('users_id_lower_idx'));
    await conn.query(readFileSync(migration + '.sql', 'utf8'));
    const reapplied = await inspect();
    if (users === 1000000) assert.ok(reapplied.indexes.includes('users_id_lower_idx'));
    return { indexed, original, reapplied };
  } finally { await conn.query('ROLLBACK'); }
}

async function signIns(nodes, pin, last) {
  const timings = [];
  const results = await Promise.all(Array.from({ length: 24 }, async (_, i) => {
    const n = last - i;
    const start = performance.now();
    const { status, data, headers } = await nodes[i % 2].http.send('/api/auth/login', null,
      { identifier: 'test' + n + '@example.invalid', pin });
    if (status === 429) {
      assert.equal(data.scope, 'login');
      assert.ok(Number(headers['retry-after']) > 0);
      return false;
    }
    assert.equal(status, 200);
    assert.equal(data.user.id, userId(n));
    assert.ok(data.token);
    timings.push(elapsed(start));
    return true;
  }));
  const authenticated = results.filter(Boolean).length;
  assert.equal(authenticated, 15, 'Shared per-address limiter failed');
  return { simultaneous: results.length, authenticated, throttled: results.length - authenticated,
    loginLatencyMs: distribution(timings) };
}

async function run({ smoke, recoveryOnly, revision, startTempPostgres, Client, hashPin, generateToken, deployed, preflight, emit }) {
  const users = smoke ? 100 : 1_000_000;
  const active = smoke ? 50 : 10_000;
  const cap = 256;
  const secret = randomUUID();
  const clusters = new Set();
  const live = [];
  const t0 = performance.now();
  const record = (stage, data) => emit({ stage, elapsedMs: elapsed(t0), ...data });

  async function cluster(name) {
    assert.ok(!process.env.TEST_POSTGRES_URL);
    const pg = await startTempPostgres(name, {
      pgOptions: '-c fsync=on -c synchronous_commit=on -c full_page_writes=on -c shared_buffers=128MB -c max_connections=56'
    });
    localOnly(pg);
    const entry = { pg };
    clusters.add(entry);
    const keys = entry.keys = await certificates(pg, Client);
    const conn = entry.conn = new Client({ connectionString: pg.url, ssl: { ca: keys.db.ca, rejectUnauthorized: true } });
    await conn.connect();
    const { rows: [settings] } = await conn.query(`SELECT current_setting('server_version') AS postgres,
      current_setting('fsync') AS fsync, current_setting('synchronous_commit') AS synchronous_commit,
      current_setting('full_page_writes') AS full_page_writes, version AS tls
      FROM pg_stat_ssl WHERE pid = pg_backend_pid() AND ssl`);
    assert.ok(settings.tls);
    for (const key of ['fsync','synchronous_commit','full_page_writes']) assert.equal(settings[key], 'on');
    record('cluster', { name, ...settings, freeGiB: freeGiB(pg.rootDir) });
    return entry;
  }

  async function retire(entry) {
    if (!clusters.delete(entry)) return;
    try { await entry.conn?.end(); } finally { await entry.pg.close(); }
  }

  async function open(entry, initialize = false) {
    const port = 34493 + live.length;
    const gateway = await deployed(entry.pg, entry.keys, secret, port, initialize);
    const node = { gateway, http: client(entry.keys.web.ca, cap, port) };
    live.push(node);
    return node;
  }

  async function closeGateways() {
    while (live.length) {
      const node = live.pop();
      node.http.close();
      await node.gateway.stop();
    }
  }

  const operator = () => generateToken(userId(1), secret, 900);
  const verifyBoth = async () => {
    assert.equal(live.length, 2);
    for (const node of live) await preflight(node.http.send, operator());
  };

  try {
    record('start', { revision, smoke, recoveryOnly, users, active, node: process.version,
      cpus: os.availableParallelism(), ramMiB: Math.round(os.totalmem() / 1048576) });
    const source = await cluster('hot_primary');
    const { conn, pg } = source;
    assert.ok(smoke || freeGiB(pg.rootDir) >= 10, 'Insufficient free space for isolated restore');
    await open(source, true);
    const pin = await populate(conn, users, hashPin, { active, progress: n => {
      if (n % 100000 === 0) {
        const free = freeGiB(pg.rootDir);
        record('seed', { registered: n, freeGiB: free });
        assert.ok(free >= 6, 'Disk headroom exhausted');
      }
    } });
    await open(source);
    await verifyBoth();
    const initial = await verifyLedger(conn, users, active);
    record('locked', { ...initial, gateways: 2, pilotEnabled: false, debit: 403, collection: 503, webhook: 503,
      dbMiB: (await conn.query('SELECT (pg_database_size(current_database())/1048576)::int AS size')).rows[0].size });
    record('logins', await signIns(live, pin, users));

    const tokens = new Map();
    for (let n = users - active + 1; n <= users; n++) tokens.set(n, generateToken(userId(n), secret, 900));
    // Probe the last record explicitly, including the seventh digit.
    const verifyLast = async () => {
      for (const { http } of live) {
        const { status, data } = await http.send('/api/v3/account/balance', tokens.get(users));
        assert.equal(status, 200);
        assert.equal(Math.round(data.accounts[2].balance * 100), users);
      }
    };
    await verifyLast();
    const audits = async () => (await conn.query('SELECT count(*)::int AS n FROM hot_ledger.audit_logs')).rows[0].n;
    await wait(750);
    const baseline = await audits();
    let successful = 0;
    let scheduled = 0;
    let slot = 0;
    const phase = async (label, count, cycles) => {
      const stats = async () => {
        const gateways = await Promise.all(live.map(node => node.gateway.stats()));
        return { cpuMs: gateways.reduce((sum, x) => sum + x.cpuMs, 0), gateways };
      };
      const row = await measure({ users: count, cycles, label, tokens, cap, offset: users - count, stats,
        send: (...args) => live[slot++ % live.length].http.send(...args) });
      record('load', row);
      successful += row.successes;
      scheduled += row.planned;
      assert.ok(!row.errors.invalid && !row.errors['401'] && !row.errors['403'], 'Bad session or response');
      return row.pass;
    };

    let sustained = 0;
    if (smoke) {
      await phase('smoke', 10, 2);
    } else if (recoveryOnly) {
      // Repeat the previously variable ramp points before the restore drill.
      // Never count these 25-second samples as five-minute capacity.
      await phase('repeat', 2000, 5);
      await phase('repeat', 4000, 5);
    } else {
      for (const level of [1000, 2000, 3000, 4000, 5000]) {
        if (!await phase('ramp', level, 5)) break;
        sustained = level;
      }
      // Keep the same user cadence during a five-minute hold. Report each
      // minute separately to expose stalls hidden in aggregate percentiles.
      sustained ||= 250;
      for (let i = 1; i <= 5; i++) await phase('minute-' + i, sustained, 12);
    }

    // Stop one instance and use the other without retrying any mutation.
    const removed = live.pop();
    removed.http.close();
    await removed.gateway.stop();
    await phase('one-gateway', smoke ? 5 : recoveryOnly ? 1000 : Math.min(1000, sustained), smoke || recoveryOnly ? 1 : 5);
    await wait(750);
    const delta = (await audits()) - baseline;
    assert.ok(delta >= successful, 'Missing audit rows');
    record('traffic', { scheduled, successful, auditRows: delta, sustained });
    await open(source);
    await verifyBoth();
    await verifyLast();
    await wait(750);
    const original = await inventory(conn);
    await verifyLedger(conn, users, active);

    const standby = await cluster('hot_standby');
    assert.notEqual(pg.port, standby.pg.port);
    assert.notEqual(pg.rootDir, standby.pg.rootDir);
    const file = join(standby.pg.rootDir, 'synthetic.dump');
    const beforeDump = performance.now();
    await archiveTool(pg, 'pg_dump', file);
    record('backup', { ms: elapsed(beforeDump), bytes: statSync(file).size });
    const beforeRestore = performance.now();
    await archiveTool(standby.pg, 'pg_restore', file);
    const restoreMs = elapsed(beforeRestore);
    record('loginPlans', await loginPlans(standby, users));
    const copy = await inventory(standby.conn);
    assert.deepEqual(copy, original, 'Restored table fingerprint mismatch');
    const restored = await verifyLedger(standby.conn, users, active);
    record('restore', { ...restored, ms: restoreMs, verifiedTables: Object.keys(copy).length,
      auditRows: copy.audit_logs.rows, fingerprintsMatch: true });
    // Prime both pools immediately before retiring the private test cluster.
    // Verify they report unavailable without exiting or accepting purchases.
    for (const { http } of live) assert.equal((await http.send('/api/ready')).status, 200);
    const outage = performance.now();
    await retire(source);
    for (const { http } of live) {
      assert.equal((await http.send('/api/health')).status, 200);
      assert.equal((await http.send('/api/ready')).status, 503);
      const denied = await http.send('/api/v3/recharge', operator(), { productId: 100, amount: 1,
        currency: 'USD', target: '0770000000', agentReference: 'TEST-' + randomUUID() });
      assert.equal(denied.status, 503);
      assert.equal(denied.data.code, 'RATE_LIMIT_UNAVAILABLE');
      assert.equal(denied.data.phase, 'PRE_DISPATCH');
    }
    record('outage', { alive: 2, readiness: 503, recharge: 503 });
    await closeGateways();
    await open(standby);
    await open(standby);
    await verifyBoth();
    await verifyLast();
    const cutoverMs = elapsed(outage);
    record('recovered', { cutoverMs, ...await verifyLedger(standby.conn, users, active),
      gateways: 2, debit: 403, collection: 503, webhook: 503, pilotEnabled: false });
  } finally {
    try { await closeGateways(); } finally { for (const entry of clusters) await retire(entry); }
  }
  record('closed', { gateways: live.length, clusters: clusters.size });
}
module.exports = { run, localOnly, signIns };
