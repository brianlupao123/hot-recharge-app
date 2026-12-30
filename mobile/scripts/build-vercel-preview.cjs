// Export a fresh, isolated web review site. Only this directory goes to Vercel.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { cpSync, mkdtempSync, readFileSync, readdirSync, unlinkSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { verifyWebEntry } = require('./verify-web-origin.cjs');

const mobile = resolve(__dirname, '..');
const previewOrigin = 'https://preview-gateway.invalid';
const policy = "connect-src 'self'; form-action 'none'; base-uri 'self'";
// Include a meta policy too. A Vercel source build uses mobile/vercel.json,
// while a static upload uses the preview-only headers below.
const previewMeta = `<meta http-equiv="Content-Security-Policy" content="${policy}">
    <meta name="robots" content="noindex,nofollow">`;

// Expo preserves package paths in hashed font and icon URLs. Vercel CLI
// otherwise excludes every node_modules directory, even in static exports.
// Apply only inside the fresh export, never in the source checkout.
const assetIncludes = '!assets/node_modules\n!assets/node_modules/**\n';

function previewConfig({ cleanUrls, rewrites, headers }) {
  // Keep the reviewed routing rules, but do not run the production build
  // command remotely or allow a preview to contact any external gateway.
  return {
    framework: null, buildCommand: null, installCommand: null,
    cleanUrls, rewrites,
    headers: [...headers, {
      source: '/(.*)',
      headers: [
        { key: 'Content-Security-Policy', value: policy },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' }
      ]
    }]
  };
}

function preparePreview() {
  const output = mkdtempSync(join(tmpdir(), 'hot-web-preview-'));
  execFileSync(process.execPath, [join(mobile, 'node_modules/expo/bin/cli'), 'export',
    '--platform', 'web', '--clear', '--output-dir', output], {
    cwd: mobile, stdio: 'inherit',
    env: { ...process.env, EXPO_NO_DOTENV: '1', EXPO_OFFLINE: '1', EXPO_NO_TELEMETRY: '1',
      EXPO_PUBLIC_APP_ENV: 'production', EXPO_PUBLIC_API_URL: previewOrigin,
      EXPO_PUBLIC_WS_URL: previewOrigin.replace('https:', 'wss:') }
  });
  verifyWebEntry(output, previewOrigin, true);
  const expected = ['index.html', 'manifest.webmanifest', 'icon.png', 'favicon.ico', 'download.html', 'apk-qr.png'];
  for (const file of expected) assert.ok(readFileSync(join(output, file)).length, file);
  for (const entry of readdirSync(output, { recursive: true, withFileTypes: true })) {
    assert.ok(entry.isFile() || entry.isDirectory(), 'Unexpected link in export');
    if (entry.isDirectory()) continue;
    assert.match(entry.name, /\.(?:html|webmanifest|ico|png|ttf|js|json|css)$/i);
    // The release QR points to an older external APK. Strip both public and
    // bundled copies only from the fresh temporary review export.
    if (/^apk-qr(?:\.[a-f0-9]+)?\.png$/i.test(entry.name)) {
      unlinkSync(join(entry.parentPath, entry.name));
    }
    if (entry.name.endsWith('.js')) {
      const js = readFileSync(join(entry.parentPath, entry.name), 'utf8');
      assert.ok(!js.includes('hot-recharge-v3-gateway.onrender.com'), 'Live gateway in preview');
    }
  }
  const index = join(output, 'index.html');
  const html = readFileSync(index, 'utf8');
  assert.ok(html.includes('<head>') && html.includes('<body>') && html.includes('/manifest.webmanifest'));
  writeFileSync(index, html.replace('<head>', '<head>' + previewMeta).replace('<body>', `<body style="display:flex;flex-direction:column;margin:0">
    <aside style="background:#122037;color:white;padding:6px;text-align:center;font:14px/1.4 system-ui">
      Preview only. Sign-in and payments are disabled. Do not enter personal details.
    </aside>`));
  writeFileSync(join(output, 'download.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8">${previewMeta}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HOT Recharge preview</title></head><body>
<h1>HOT Recharge preview</h1><p>Android downloads and payments are disabled in this preview.</p>
<a href="/">Return to the preview</a></body></html>`);
  writeFileSync(join(output, 'vercel.json'), JSON.stringify(previewConfig(require('../vercel.json')), null, 2));
  writeFileSync(join(output, '.vercelignore'), assetIncludes);
  return output;
}

module.exports = { previewConfig, assetIncludes };
if (require.main === module) {
  const output = preparePreview();
  if (process.argv[2] === '--dist') {
    // Vercel builds from source in a clean checkout. Refuse to mix an old
    // release and a preview if a build output already exists.
    const dist = join(mobile, 'dist');
    const { existsSync } = require('node:fs');
    assert.ok(!existsSync(dist), 'A clean checkout is required for a preview source build');
    cpSync(output, dist, { recursive: true, filter: path =>
      path !== join(output, 'vercel.json') && path !== join(output, '.vercelignore') });
  }
  console.log('Preview directory: ' + output);
}
