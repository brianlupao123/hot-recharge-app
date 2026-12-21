// Run from the repository root with PostgreSQL 16 and OpenSSL installed.
// Never loads application secrets or points at an externally supplied database.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { readFileSync, existsSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { createRequire } = require('node:module');
const server = resolve(__dirname, '../server');
process.chdir(server);
delete process.env.TEST_POSTGRES_URL;
process.env.DOTENV_CONFIG_PATH = process.platform === 'win32' ? 'NUL' : '/dev/null';
const local = createRequire(resolve(server, 'package.json'));
local('./tests/setup.cjs');
local('ts-node/register/transpile-only');
const { startTempPostgres } = local('./tests/helpers/tempPostgres');
const { readConfig } = local('./src/config');
const { createDatabaseService } = local('./src/services/database');
const { Client } = local('pg');

// --rehearse also exercises the compiled gateway, with no HOT credentials.
async function rehearse(env) {
  const { once } = require('node:events');
  const { createApp } = local('./dist/app');
  const { readConfig: builtConfig } = local('./dist/config');
  const { verifyLockedGateway, origin } = require('./verify-locked-gateway.cjs');
  const revision = '1a'.repeat(20);
  for (let boot = 1; boot <= 2; boot++) {
    const config = builtConfig({ ...env, RENDER_GIT_COMMIT: revision,
      CORS_ORIGIN: origin, HOT_PILOT_ENABLED: 'false' });
    const app = createApp({ config });
    const listener = app.listen(0, '127.0.0.1');
    try {
      await once(listener, 'listening');
      const base = 'http://127.0.0.1:' + listener.address().port;
      await verifyLockedGateway(base, revision);
      await assert.rejects(verifyLockedGateway(base, '2b'.repeat(20)), /mismatched revision/);
      const response = await fetch(base + '/api/ready', { headers: { Origin: 'https://invalid.example' } });
      assert.equal(response.headers.get('access-control-allow-origin'), null);
      assert.equal((await fetch(base + '/api/v3/recharge', { method: 'POST' })).status, 401);
      for (const rail of ['ecocash', 'onemoney']) {
        const notice = await fetch(base + '/api/webhooks/' + rail, { method: 'POST' });
        assert.equal(notice.status, 503);
      }
      // Simulate storage failure after startup. Liveness must remain distinct.
      app.locals.database.checkReadiness = async () => ({ ok: false, driver: 'postgres', latencyMs: 0 });
      assert.equal((await fetch(base + '/api/ready')).status, 503);
      assert.equal((await fetch(base + '/api/health')).status, 200);
      await assert.rejects(verifyLockedGateway(base, revision), /ready unavailable/);
    } finally {
      await new Promise(resolve => listener.close(resolve));
      await app.locals.database.store.close();
    }
  }
  console.log(JSON.stringify({ compiled: true, lockedBoots: 2, revisionMismatchRejected: true,
    invalidOriginDenied: true, anonymousRechargeBlocked: true, collectionsBlocked: true, degradedRejected: true }));
}

async function verify() {
  const pg = await startTempPostgres('hot_pilot_tls');
  assert.ok(pg && !pg.isExternal && pg.rootDir && new URL(pg.url).hostname === '127.0.0.1');
  const fixture = new Client({ connectionString: pg.url });
  try {
    const cwd = join(pg.rootDir, 'data');
    const openssl = 'C:/Program Files/Git/usr/bin/openssl.exe';
    execFileSync(existsSync(openssl) ? openssl : 'openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
      '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1', '-keyout', 'server.key', '-out', 'server.crt'
    ], { cwd, windowsHide: true, stdio: 'pipe' });
    await fixture.connect();
    await fixture.query("ALTER SYSTEM SET ssl = 'on'");
    await fixture.query('SELECT pg_reload_conf()');
    for (let i = 0; i < 50 && (await fixture.query('SHOW ssl')).rows[0].ssl !== 'on'; i++) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal((await fixture.query('SHOW ssl')).rows[0].ssl, 'on');
    const env = { NODE_ENV: 'production', DATABASE_URL: pg.url, JWT_SECRET: randomUUID() };
    const untrusted = createDatabaseService(readConfig(env));
    try {
      await assert.rejects(untrusted.getSystemControls(), /self.signed|certificate|issuer/i);
    } finally { await untrusted.store.close(); }
    const ca = readFileSync(join(cwd, 'server.crt'), 'utf8');
    const trusted = createDatabaseService(readConfig({ ...env, DATABASE_SSL_CA: ca }));
    try {
      assert.equal((await trusted.checkReadiness()).ok, true);
      const secure = await fixture.query(`SELECT ssl, version FROM pg_stat_ssl
        WHERE pid <> pg_backend_pid() AND ssl AND pid IN
        (SELECT pid FROM pg_stat_activity WHERE datname=current_database())`);
      assert.ok(secure.rows.length);
      const reader = new Client({ connectionString: pg.url, ssl: { ca, rejectUnauthorized: true } });
      await reader.connect();
      try {
        const reports = await reader.query(readFileSync(join(server, 'ops/pilot-readiness.sql'), 'utf8'));
        const tables = reports.filter(r => r.command === 'SELECT');
        assert.equal(tables.length, 5);
        assert.equal(tables[0].rows[0].encrypted, true);
        assert.equal(tables[1].rows[0].release_recorded, false);
        assert.ok(Object.values(tables[2].rows[0]).every(v => Number(v) === 0));
      } finally { await reader.end(); }
      if (process.argv.includes('--rehearse')) await rehearse({ ...env, DATABASE_SSL_CA: ca });
      console.log(JSON.stringify({ readinessReports: 5, local: true, version: (await fixture.query('SHOW server_version')).rows[0].server_version,
        untrustedRejected: true, trustedReady: true, tls: secure.rows[0].version }));
    } finally { await trusted.store.close(); }
  } finally {
    await fixture.end();
    await pg.close();
  }
}
verify().catch(error => { console.error(error.message); process.exitCode = 1; });
