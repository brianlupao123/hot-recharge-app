// Read-only comparison of an isolated Vercel preview with its local static export.
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { WEB_PATHS, LINKING_CONFIG } = require('../src/navigation/linkingConfig.ts');
const { verifyWebEntry } = require('./verify-web-origin.cjs');

async function verifyPreview(origin, directory, request = fetch) {
  assert.match(origin, /^https:\/\/hot-recharge-zimbabwe-[a-z0-9]+-brianlupao123s-projects\.vercel\.app$/);
  assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED, '0');
  const local = file => readFileSync(join(directory, file));
  const config = JSON.parse(local('vercel.json'));
  const entry = verifyWebEntry(directory, 'https://preview-gateway.invalid', true);
  const pages = ['', LINKING_CONFIG.screens.Login, ...Object.values(WEB_PATHS)];
  const manifest = JSON.parse(local('manifest.webmanifest'));
  assert.ok(pages.includes(manifest.start_url.slice(1)));
  assert.match(local('index.html').toString(), /Sign-in and payments are disabled/);
  assert.doesNotMatch(local('download.html').toString(), /https?:|apk-qr/i);
  const globalHeaders = config.headers.filter(r => r.source === '/(.*)').flatMap(r => r.headers);
  assert.ok(globalHeaders.some(h => h.key === 'Content-Security-Policy' && h.value.includes("connect-src 'self'")));
  const checks = pages.map(page => [page, 'index.html']);
  for (const file of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue;
    const name = require('node:path').relative(directory, join(file.parentPath, file.name)).replaceAll('\\', '/');
    assert.doesNotMatch(name, /apk-qr/i);
    if (name.startsWith('_expo/') || name.startsWith('assets/')) checks.push([name, name]);
  }
  checks.push(['download', 'download.html'], ['manifest.webmanifest', 'manifest.webmanifest'],
    ...manifest.icons.map(i => [i.src.slice(1), i.src.slice(1)]));
  // Vercel's test header suppresses HTML additions by the preview toolbar.
  // Deployment authentication is still required on protected projects.
  const get = path => request(origin + '/' + path, {
    headers: { 'x-vercel-skip-toolbar': '1' }, redirect: 'manual', signal: AbortSignal.timeout(30000)
  });
  const download = await get('download.html');
  assert.ok([307, 308].includes(download.status), 'Expected clean URL redirect on download.html, got ' + download.status);
  assert.equal(new URL(download.headers.get('location'), origin).href, origin + '/download');
  for (const missing of ['apk-qr.png', 'assets/missing.png', '_expo/static/missing.js']) {
    const response = await get(missing);
    assert.equal(response.status, 404, 'Unexpected response to /' + missing);
    await response.body?.cancel();
  }
  async function check([path, file]) {
    const response = await get(path);
    assert.equal(response.status, 200, '/' + path + ' returned ' + response.status);
    for (const { key, value } of globalHeaders) {
      assert.equal(response.headers.get(key), value, '/' + path + ' ' + key);
    }
    if (/^(?:_expo|assets)\//.test(path)) {
      assert.match(response.headers.get('cache-control') || '', /max-age=31536000.*immutable/);
    } else {
      assert.doesNotMatch(response.headers.get('cache-control') || '', /immutable/);
    }
    const contentType = response.headers.get('content-type') || '';
    if (file.endsWith('.html')) assert.match(contentType, /text\/html/);
    if (file === 'manifest.webmanifest') assert.match(contentType, /application\/(manifest\+json|json)/);
    if (file.endsWith('.js')) assert.match(contentType, /javascript/);
    if (file.endsWith('.png')) assert.match(contentType, /image\/png/);
    if (file.endsWith('.ttf')) assert.match(contentType, /font|truetype/);
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(local(file)), '/' + path + ' differs from ' + file);
  }
  for (let i = 0; i < checks.length; i += 4) await Promise.all(checks.slice(i, i + 4).map(check));
  console.log(JSON.stringify({ origin, entry, pages: pages.length, files: checks.length - pages.length,
    downloadRedirect: download.status, expected404s: 3, matchingResponses: checks.length, headers: globalHeaders.map(h => h.key) }));
}
module.exports = { verifyPreview };
if (require.main === module) {
  verifyPreview(process.argv[2], process.argv[3]).catch(error => { console.error(error.message); process.exitCode = 1; });
}
