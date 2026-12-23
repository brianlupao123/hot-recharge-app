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

async function signIns(nodes, pin, last, measureTimeouts = false) {
  const timings = [];
  const results = await Promise.all(Array.from({ length: 24 }, async (_, i) => {
    const n = last - i;
    const start = performance.now();
    let reply;
    try {
      reply = await nodes[i % 2].http.send('/api/auth/login', null,
        { identifier: 'test' + n + '@example.invalid', pin });
    } catch (error) {
      if (measureTimeouts && error.name === 'AbortError') return null;
      throw error;
    }
    const { status, data, headers } = reply;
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
  const timeouts = results.filter(value => value === null).length;
  assert.ok(authenticated <= 15 && authenticated + timeouts >= 15, 'Shared per-address limiter failed');
  return { simultaneous: results.length, authenticated, timeouts, throttled: results.length - authenticated - timeouts,
    loginLatencyMs: distribution(timings) };
}

// Only claim a sustained level after five consecutive passing minutes.
// Step down on a miss. Bound the total time under test on slow machines.
async function localSoak(phase, levels) {
  let consecutive = 0;
  for (let minute = 1; minute <= 8 && levels.length; minute++) {
    const level = levels[levels.length - 1];
    if (await phase('soak-' + minute, level, 12)) {
      if (++consecutive === 5) return level;
    } else {
      consecutive = 0;
      levels.pop();
    }
  }
  return 0;
}

// Keep identical targets on independent runners. A short ramp or a partial
// hold cannot certify capacity. Reserve time for a full restore even on a miss.
async function sustainedTrial(phase) {
  for (const level of [500, 1000, 2000, 3000, 4000, 5000]) {
    await phase('ramp', level, 2);
  }
  let minutes = 0;
  const passed = [];
  async function hold(level) {
    if (minutes + 5 > 10) return false;
    for (let i = 1; i <= 5; i++) {
      minutes++;
      if (!await phase('hold-' + i, level, 12)) return false;
    }
    passed.push(level);
    return true;
  }
  if (await hold(1000)) await hold(2000);
  else if (!await hold(500)) await hold(250);
  return passed;
}

// Finish the recovery exercise even if a timing target is missed. A later
// passing minute never erases an earlier miss at this fixed load.
async function localEndurance(phase) {
  const missed = [];
  for (let minute = 1; minute <= 12; minute++) {
    if (!await phase('endurance-' + minute, 25, 12)) missed.push(minute);
  }
  return { sustained: missed.length ? 0 : 25, missed };
}

// Run the same five-minute exercise before overload and after recovery.
// Never join partial holds. Leave time inside the 900-second session for
// the audit check, even if the host slows down during the exercise.
async function fixedMillionHold(phase, segment, ceiling = 250) {
  let minutes = 0;
  for (const level of [250, 100, 25]) {
    if (level > ceiling || minutes + 5 > 11) continue;
    for (let i = 1; i <= 5; i++) {
      minutes++;
      if (!await phase(segment + '-' + i, level, 12)) break;
      if (i === 5) return level;
    }
  }
  return 0;
}

async function run({ smoke, recoveryOnly, trial, profile, soak, confirm25, confirm500, smallPool, endurance, localMillion = false, revision, startTempPostgres, Client, hashPin, generateToken, deployed, preflight, emit }) {
  const users = smoke ? 100 : (profile || endurance) ? 10_000 : 1_000_000;
  const active = smoke ? 50 : 10_000;
  const cap = profile ? 128 : 256;
  const secret = randomUUID();
  const clusters = new Set();
  const live = [];
  const t0 = performance.now();
  const record = (stage, data) => emit({ stage, elapsedMs: elapsed(t0), ...data });

  async function cluster(name) {
    assert.ok(!process.env.TEST_POSTGRES_URL);
    const pg = await startTempPostgres(name, {
      pgOptions: '-c fsync=on -c synchronous_commit=on -c full_page_writes=on -c shared_buffers=128MB -c max_connections=56' +
        (endurance || localMillion ? ' -c track_wal_io_timing=on' : '')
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
    record('start', { revision, smoke, recoveryOnly, trial, profile, soak, confirm25, confirm500, endurance, poolLimit: trial ? 8 : smallPool ? 4 : 20, users, active, node: process.version,
      localMillion, cpus: os.availableParallelism(), ramMiB: Math.round(os.totalmem() / 1048576) });
    const source = await cluster('hot_primary');
    const pg = source.pg;
    let conn = source.conn;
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
    const logins = await signIns(live, pin, users, endurance || localMillion);
    record('logins', logins);

    const tokens = new Map();
    for (let n = users - active + 1; n <= users; n++) tokens.set(n, generateToken(userId(n), secret, 900));
    // Probe the last record explicitly, including the seventh digit.
    const verifyLast = async (token = tokens.get(users)) => {
      for (const { http } of live) {
        const { status, data } = await http.send('/api/v3/account/balance', token);
        assert.equal(status, 200);
        assert.equal(Math.round(data.accounts[2].balance * 100), users);
      }
    };
    await verifyLast();
    const audits = async () => (await conn.query('SELECT count(*)::int AS n FROM hot_ledger.audit_logs')).rows[0].n;
    await wait(750);
    let baseline = await audits();
    let successful = 0;
    let scheduled = 0;
    let slot = 0;
    const ids = new Set();
    async function sendRead(...args) {
      const reply = await live[slot++ % live.length].http.send(...args);
      if ((trial || profile) && reply.status === 200) {
        const id = reply.headers['x-correlation-id'];
        assert.ok(id, 'Missing response ID');
        ids.add(id);
      }
      return reply;
    }
    // Some Windows flush methods account for durable I/O under writes.
    // These PostgreSQL statistics can lag and are diagnostic only.
    const wal = async () => (await conn.query(
      'SELECT wal_sync::float8 AS syncs, wal_sync_time AS ms, wal_write::float8 AS writes, wal_write_time AS write_ms FROM pg_stat_wal'
    )).rows[0];
    const phase = async (label, count, cycles) => {
      const before = (endurance || localMillion) && await wal();
      const stats = async () => {
        const gateways = await Promise.all(live.map(node => node.gateway.stats()));
        return { cpuMs: gateways.reduce((sum, x) => sum + x.cpuMs, 0), gateways };
      };
      const row = await measure({ users: count, cycles, label, tokens, cap, offset: users - count, stats,
        send: sendRead });
      if (before) {
        const after = await wal();
        row.wal = { syncs: after.syncs - before.syncs, ms: Math.round(after.ms - before.ms),
          writes: after.writes - before.writes, writeMs: Math.round(after.write_ms - before.write_ms) };
      }
      if (localMillion) row.freeMiB = Math.round(os.freemem() / 1048576);
      record('load', row);
      successful += row.successes;
      scheduled += row.planned;
      assert.ok(!row.errors.invalid && !row.errors.ERR_ASSERTION && !row.errors['401'] && !row.errors['403'], 'Bad session or response');
      return row.pass;
    };

    let sustained = 0;
    let beforeRestore = 0;
    const newSegment = async () => {
      // These are separate measurements. Never renew an in-flight hold.
      ids.clear();
      scheduled = successful = 0;
      baseline = await audits();
      for (const n of tokens.keys()) tokens.set(n, generateToken(userId(n), secret, 900));
    };
    if (localMillion) {
      beforeRestore = sustained = await fixedMillionHold(phase, 'steady');
      await verifyTraffic('steady');
      await newSegment();
      sustained = 0;
    }
    const levels = [];
    if (endurance) {
      const hold = await localEndurance(phase);
      sustained = hold.sustained;
      record('holds', hold);
      for (const n of [50, 100, 250]) await phase('probe', n, 2);
    } else if (confirm500) {
      // An independent fixed hold when the adaptive jobs chose different levels.
      // Keep all original timing and correctness checks, without another restore.
      sustained = await localSoak(phase, [500]);
      await wait(750);
      await verifyTraffic('confirm-500');
      await verifyBoth();
      record('verified', { ...await verifyLedger(conn, users, active), gateways: live.length,
        pilotEnabled: false, debit: 403, collection: 503, webhook: 503 });
      assert.equal(sustained, 500, 'Five consecutive passing minutes required');
      return;
    } else if (trial && !smoke) {
      const passed = await sustainedTrial(phase);
      sustained = passed.at(-1) ?? 0;
      record('holds', { passed, sustained });
    } else if (confirm25) {
      // A separate fresh run. Never combine minutes from different runs.
      sustained = await localSoak(phase, [25]);
    } else if (profile) {
      // Fixed load levels for before/after comparisons on the same workstation.
      // The last five samples are single five-second arrival windows only.
      for (const n of [25, 100, 250, 500]) {
        if (await phase('ramp', n, 5)) levels.push(n);
      }
      await phase('hold', 100, 12);
      for (const n of [1000, 2000, 4000, 5000, 10000]) {
        await wait(1500);
        await phase('pressure', n, 1);
      }
    } else if (smoke) {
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
    const removalLevel = profile || endurance ? 25 : smoke ? 5 : recoveryOnly ? 1000 : Math.min(1000, sustained || 250);
    const singleOk = await phase('one-gateway', removalLevel, smoke || recoveryOnly ? 1 : 5);
    await wait(750);
    async function verifyTraffic(segment) {
      const delta = (await audits()) - baseline;
      record('traffic', { segment, scheduled, successful, auditRows: delta, sustained });
      if (profile || trial) {
        assert.equal(ids.size, successful, 'Missing or duplicate response correlation ID');
        const { rows: [coverage] } = await conn.query(
          `SELECT COUNT(*)::int AS matched, COUNT(DISTINCT correlation_id)::int AS distinct_ids
           FROM hot_ledger.audit_logs JOIN unnest($1::text[]) AS expected(correlation_id) USING (correlation_id)
           WHERE status_code=200`, [[...ids]]);
        record('coverage', { segment, ...coverage });
        assert.deepEqual(coverage, { matched: successful, distinct_ids: successful });
      }
      assert.ok(delta >= successful, 'Missing audit rows');
    }
    await verifyTraffic(endurance ? 'endurance' : trial ? 'trial' : confirm25 ? 'confirm-25' : 'profile');
    await open(source);
    await verifyBoth();
    await verifyLast();
    await wait(750);
    if (profile) {
      record('verified', { ...await verifyLedger(conn, users, active), gateways: live.length,
        pilotEnabled: false, debit: 403, restart: true });
      if (confirm25) assert.equal(sustained, 25, 'Five consecutive passing minutes required');
      if (!soak) return;
      ids.clear();
      scheduled = successful = 0;
      baseline = await audits();
      // Refresh only the synthetic test sessions between separate exercises.
      for (const n of tokens.keys()) tokens.set(n, generateToken(userId(n), secret, 900));
      sustained = await localSoak(phase, levels);
      await wait(750);
      await verifyTraffic('soak');
      await verifyBoth();
      await wait(750);
    }
    const original = await inventory(conn);
    await verifyLedger(conn, users, active);

    const standby = await cluster('hot_standby');
    assert.notEqual(pg.port, standby.pg.port);
    assert.notEqual(pg.rootDir, standby.pg.rootDir);
    const file = join(standby.pg.rootDir, 'synthetic.dump');
    const beforeDump = performance.now();
    await archiveTool(pg, 'pg_dump', file);
    record('backup', { ms: elapsed(beforeDump), bytes: statSync(file).size });
    const restoreStarted = performance.now();
    await archiveTool(standby.pg, 'pg_restore', file);
    const restoreMs = elapsed(restoreStarted);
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
    // Archive and index checks can outlast the 15-minute synthetic sessions.
    // Verify expiry on both restarted nodes, then probe with a fresh token.
    // No session is extended or refreshed inside the measured load.
    const lastId = userId(users);
    const expired = generateToken(lastId, secret, -1);
    for (const { http } of live) {
      assert.equal((await http.send('/api/v3/account/balance', expired)).status, 401);
    }
    await verifyLast(generateToken(lastId, secret, 900));
    record('restoredSessions', { expiredRejected: live.length, freshBalances: live.length });
    if (endurance) {
      for (const n of tokens.keys()) tokens.set(n, generateToken(userId(n), secret, 900));
    }
    const cutoverMs = elapsed(outage);
    record('recovered', { cutoverMs, ...await verifyLedger(standby.conn, users, active),
      gateways: 2, debit: 403, collection: 503, webhook: 503, pilotEnabled: false });
    if (localMillion) {
      conn = standby.conn;
      const stressed = sustained;
      await newSegment();
      sustained = await fixedMillionHold(phase, 'restored', beforeRestore || 250);
      await verifyTraffic('restored');
      await verifyBoth();
      await verifyLast();
      await verifyLedger(conn, users, active);
      const repeated = beforeRestore === sustained ? sustained : 0;
      record('millionResult', { beforeRestore, afterRestore: sustained, repeated, stressed,
        singleOk, loginTimeouts: logins.timeouts });
      assert.equal(logins.timeouts, 0, 'Sign-in timed out');
      assert.ok(repeated && stressed && singleOk, 'Steady, overload recovery or single-gateway target missed');
    }
    if (endurance) {
      conn = standby.conn;
      ids.clear();
      scheduled = successful = 0;
      baseline = await audits();
      const restoredOk = await phase('after-restore', 25, 12);
      await verifyTraffic('after-restore');
      await verifyBoth();
      await verifyLedger(conn, users, active);
      record('enduranceResult', { sustained, singleOk, restoredOk, loginTimeouts: logins.timeouts });
      assert.equal(logins.timeouts, 0, 'Sign-in timed out');
      assert.ok(sustained && singleOk && restoredOk, 'Endurance or recovery timing target missed');
    }
  } finally {
    try { await closeGateways(); } finally { for (const entry of clusters) await retire(entry); }
    record('closed', { gateways: live.length, clusters: clusters.size });
  }
}
module.exports = { run, localOnly, signIns, localSoak, sustainedTrial, fixedMillionHold, localEndurance, archiveTool, inventory };
