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
      console.log(JSON.stringify({ readinessReports: 5, local: true, version: (await fixture.query('SHOW server_version')).rows[0].server_version,
        untrustedRejected: true, trustedReady: true, tls: secure.rows[0].version }));
    } finally { await trusted.store.close(); }
  } finally {
    await fixture.end();
    await pg.close();
  }
}
verify().catch(error => { console.error(error.message); process.exitCode = 1; });
