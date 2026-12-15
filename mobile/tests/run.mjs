import { readdirSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = [];

for (const dir of ['tests/guards', 'tests/behavior']) {
  const full = path.join(root, dir);
  try {
    for (const entry of readdirSync(full).sort()) {
      if (/\.(?:test|spec)\.(?:mjs|ts)$/.test(entry)) {
        files.push(path.join(dir, entry));
      }
    }
  } catch {
    // optional directory
  }
}

const loaderUrl = pathToFileURL(path.join(root, 'tests/ts-loader.mjs')).href;
const registerCode = `import { register } from 'node:module'; register(${JSON.stringify(loaderUrl)});`;

const res = spawnSync(
  process.execPath,
  ['--import', `data:text/javascript,${encodeURIComponent(registerCode)}`, '--test', ...files],
  { cwd: root, stdio: 'inherit' }
);
if (res.error) throw res.error;
process.exitCode = res.status ?? 1;
