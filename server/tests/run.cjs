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

const result = spawnSync(process.execPath,
  ['--require', './tests/setup.cjs', '--require', 'ts-node/register/transpile-only', '--test', '--test-concurrency=4', ...names],
  { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
