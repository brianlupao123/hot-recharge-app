const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');

function verifyWebEntry(directory, api, release) {
  const root = api.trim().replace(/\/+$/, '').replace(/\/api\/(?:v3|auth)$/i, '');
  const url = new URL(root);
  assert.ok(url.origin === root && (!release || url.protocol === 'https:'), 'Invalid web gateway origin');
  const folder = join(directory, '_expo/static/js/web');
  const entries = readdirSync(folder).filter(f => /^index-[a-f0-9]+\.js$/.test(f));
  assert.equal(entries.length, 1, 'Expected one bundled entry');
  assert.ok(readFileSync(join(directory, 'index.html'), 'utf8').includes(entries[0]), 'Wrong entry in index.html');
  const js = readFileSync(join(folder, entries[0]), 'utf8');
  assert.ok(js.includes('"' + root + '"') || js.includes("'" + root + "'"), 'Web entry has the wrong gateway. Clear the Metro cache.');
  for (const other of ['https://hot-recharge-v3-gateway.onrender.com', 'https://127.0.0.1:34493',
    'http://127.0.0.1:5000', 'http://localhost:5000']) {
    if (root !== other) assert.ok(!js.includes(other), 'Web entry includes a gateway for another environment.');
  }
  return entries[0];
}
module.exports = { verifyWebEntry };
if (require.main === module) {
  const release = process.env.EXPO_PUBLIC_APP_ENV === 'production';
  const endpoint = process.env.EXPO_PUBLIC_API_URL || (release ? '' : 'http://localhost:5000');
  console.log('Verified web gateway in ' + verifyWebEntry(process.argv[2] || 'dist', endpoint, release));
}
