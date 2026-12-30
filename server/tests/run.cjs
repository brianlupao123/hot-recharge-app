const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const names = ['src/__tests__/suite.test.ts'];
for (const suite of ['unit', 'integration', 'guards']) {
  const directory = path.join('tests', suite);
  for (const entry of fs.readdirSync(directory).sort()) {
    if (entry.endsWith('.test.ts')) names.push(path.join(directory, entry));
  }
}

// Allocate one local cluster per full run. Each test still creates and drops
// a distinct database. A supplied CI service retains its original lifecycle.
async function main() {
  require('ts-node/register/transpile-only');
  const { startTempPostgres } = require('./helpers/tempPostgres');
  const cluster = process.env.TEST_POSTGRES_URL ? null : await startTempPostgres('hot_local_suite');
  try {
    const env = { ...process.env };
    if (cluster) {
      env.TEST_POSTGRES_URL = cluster.url;
      env.HOT_LOCAL_TEST_CLUSTER_PORT = String(cluster.port);
      // Local init and concurrent CREATE DATABASE / backup jobs can exceed the
      // normal connection deadline on slower disks. Keep explicit overrides.
      env.PG_CONNECT_TIMEOUT_MS ??= '30000';
      // Bound default per-store pool size on the shared 120-connection local suite
      // cluster so parallel test files (each with up to two pools) never exhaust slots.
      env.PG_POOL_MAX ??= '10';
    }
    // On constrained development machines, isolate file-level database setup
    // without changing any concurrency within a test or extending timeouts.
    const concurrency = env.HOT_TEST_SERIAL === '1' ? 1 : 3;
    const result = spawnSync(process.execPath,
      ['--require', './tests/setup.cjs', '--require', 'ts-node/register/transpile-only', '--test', '--test-concurrency=' + concurrency, ...names],
      { stdio: 'inherit', env });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } finally {
    await cluster?.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
