const { test } = require('node:test');
const assert = require('node:assert/strict');
const { accepted, distribution, measure } = require('./traffic.cjs');
const { verifyWebEntry } = require('../../mobile/scripts/verify-web-origin.cjs');
const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

test('nearest-rank includes the slowest sample in small bursts', () => {
  assert.deepEqual(distribution([1000,2,3,4,1]), { p50: 3, p95: 1000, p99: 1000, max: 1000 });
});

test('a load phase cannot hide drops, wrong results or throttling behind successful requests', () => {
  const row = { planned: 1000, successes: 995, errors: { dropped: 5 }, latencyMs: { p95: 500, p99: 1500 } };
  assert.ok(accepted(row));
  assert.ok(!accepted({ ...row, successes: 994 }));
  assert.ok(!accepted({ ...row, latencyMs: { p95: 501, p99: 1499 } }));
  assert.ok(!accepted({ ...row, latencyMs: { p95: 499, p99: 1501 } }));
  for (const name of ['401','403','429','invalid']) {
    assert.ok(!accepted({ ...row, errors: { [name]: 1 } }));
  }
});

test('burst admission caps in-flight requests and accounts for every scheduled arrival', async () => {
  const result = await measure({
    label: 'fixture', users: 200, cycles: 1, burst: true, tokens: [],
    send: async () => ({ status: 429 }), stats: async () => ({ cpuMs: 0 })
  });
  assert.equal(result.peakInflight, 128);
  assert.deepEqual(result.errors, { 429: 128, dropped: 72 });
  assert.equal(result.pass, false);
});

test('the confirmation run admits up to 256 concurrent requests and still counts drops', async () => {
  const result = await measure({
    label: 'fixture', users: 300, cycles: 1, burst: true, tokens: [], cap: 256,
    send: async () => ({ status: 429 }), stats: async () => ({ cpuMs: 0 })
  });
  assert.equal(result.peakInflight, 256);
  assert.deepEqual(result.errors, { 429: 256, dropped: 44 });
  assert.equal(result.pass, false);
});

test('web release rejects stale production or localhost settings after switching Metro targets', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hot-web-origin-'));
  try {
    const folder = join(dir, '_expo/static/js/web');
    mkdirSync(folder, { recursive: true });
    const file = 'index-abc123.js';
    writeFileSync(join(dir,'index.html'), '<script src="/_expo/static/js/web/' + file + '"></script>');
    const api = 'https://127.0.0.1:34493';
    writeFileSync(join(folder, file), JSON.stringify(api));
    assert.equal(verifyWebEntry(dir, api, true), file);
    assert.throws(() => verifyWebEntry(dir, 'https://hot-recharge-v3-gateway.onrender.com', true));
    assert.throws(() => verifyWebEntry(dir, 'http://127.0.0.1:5000', true));
    writeFileSync(join(folder, file), JSON.stringify([api, 'https://hot-recharge-v3-gateway.onrender.com']));
    assert.throws(() => verifyWebEntry(dir, api, true));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
