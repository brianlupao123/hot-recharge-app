// Run from mobile after an Android export. Introspect locally without dotenv or a cloud build.
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { build, cli } = require('../eas.json');
const api = 'https://hot-recharge-v3-gateway.onrender.com';
const settings = {
  EXPO_PUBLIC_APP_ENV: 'production',
  EXPO_PUBLIC_API_URL: api,
  EXPO_PUBLIC_WS_URL: api.replace('https:', 'wss:')
};
assert.equal(cli.appVersionSource, 'remote');
assert.deepEqual(build.pilot, { extends: 'preview', environment: 'preview' });
assert.equal(build.preview.distribution, 'internal');
assert.equal(build.preview.android.buildType, 'apk');
assert.equal(build.production.android.buildType, 'app-bundle');
for (const profile of [build.preview, build.production]) {
  assert.equal(profile.android.autoIncrement, true);
  assert.deepEqual(profile.env, settings);
}
const root = resolve(__dirname, '..');
const config = JSON.parse(execFileSync(process.execPath, [
  resolve(root, 'node_modules/expo/bin/cli'), 'config', '--type', 'introspect', '--json'
], { cwd: root, maxBuffer: 8 * 1024 * 1024,
  env: { ...process.env, ...settings, EXPO_NO_DOTENV: '1', EXPO_OFFLINE: '1', EXPO_NO_TELEMETRY: '1' } }));
assert.equal(config.android.package, 'zw.co.hotrecharge.app');
const manifest = config._internal.modResults.android.manifest.manifest;
const application = manifest.application[0].$;
assert.equal(application['android:allowBackup'], 'false');
assert.notEqual(application['android:usesCleartextTraffic'], 'true');
const permissions = manifest['uses-permission'].map(entry => entry.$);
for (const name of ['INTERNET', 'USE_BIOMETRIC', 'ACCESS_NETWORK_STATE']) {
  assert.ok(permissions.some(p => p['android:name'] === 'android.permission.' + name && p['tools:node'] !== 'remove'), name);
}
for (const name of ['SYSTEM_ALERT_WINDOW', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE']) {
  const entries = permissions.filter(p => p['android:name'] === 'android.permission.' + name);
  assert.ok(entries.length && entries.every(p => p['tools:node'] === 'remove'), name);
}
const output = resolve(process.argv[2] || 'dist-android');
const { bundle, assets } = JSON.parse(readFileSync(resolve(output, 'metadata.json'), 'utf8')).fileMetadata.android;
const hbc = readFileSync(resolve(output, bundle));
assert.match(bundle, /\.hbc$/);
assert.equal(hbc.subarray(0, 8).toString('hex'), 'c61fbc03c103191f', 'Invalid Hermes header');
assert.ok(hbc.includes(api), 'Missing approved HTTPS gateway in Android export');
assert.ok(!hbc.includes('http://localhost:5000') && !hbc.includes('http://127.0.0.1:5000'), 'Unexpected local gateway');
const hashes = assets.map(({ path }) => {
  const asset = readFileSync(resolve(output, path));
  assert.ok(asset.length > 0);
  return createHash('sha256').update(asset).digest('hex');
});
assert.ok(hashes.length > 0);
console.log(JSON.stringify({ package: config.android.package, gateway: api, assets: hashes.length,
  assetsSha256: createHash('sha256').update(hashes.sort().join('\n')).digest('hex'),
  hermesSha256: createHash('sha256').update(hbc).digest('hex') }));
