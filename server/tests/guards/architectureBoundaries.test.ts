import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const src = resolve(__dirname, '../../src');
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const name = join(dir, entry.name);
    return entry.isDirectory() ? files(name) : [name];
  });
}

test('Only app, router, and server are at the source root, and the old seed module is gone', () => {
  assert.deepEqual(readdirSync(src, { withFileTypes: true }).filter(file => file.isFile()).map(file => file.name).sort(),
    ['app.ts', 'router.ts', 'server.ts']);
  assert.ok(readFileSync(join(src, 'router.ts'), 'utf8').split(/\r?\n/).length < 60);
  assert.equal(files(src).some(file => /mockData\.ts$/i.test(file)), false);
});
test('Domain files avoid web, HTTP, and persistence dependencies', () => {
  for (const file of files(join(src, 'domain'))) {
    assert.doesNotMatch(readFileSync(file, 'utf8'),
      /(?:from\s+|require\()[\x22\x27](?:axios|express|pg|node:(?:fs|http)|[^\x22\x27]*infrastructure)/, file);
  }
});
test('The repository ignore rules protect the server secret path', () => {
  assert.match(readFileSync(resolve(src, '../../.gitignore'), 'utf8'), /^server\/\.env\s*$/m);
});
