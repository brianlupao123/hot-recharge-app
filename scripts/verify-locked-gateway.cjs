// Read-only cold-deployment check. No session, provider calls, or redirects.
const assert = require('node:assert/strict');
const { env } = require('node:process');
const origin = 'https://hot-recharge-zimbabwe.vercel.app';

async function verifyLockedGateway(base, expected) {
  const url = new URL(base);
  assert.ok(url.origin === base && (url.protocol === 'https:' ||
    (url.protocol === 'http:' && url.hostname === '127.0.0.1')), 'Use an HTTPS gateway origin');
  assert.ok(env.NODE_TLS_REJECT_UNAUTHORIZED !== '0', 'TLS verification is required');
  assert.match(expected || '', /^[0-9a-f]{40}$/, 'Provide the full reviewed Git SHA');
  for (const path of ['/api/health', '/api/ready']) {
    const response = await fetch(base + path, {
      headers: { Origin: origin, 'Cache-Control': 'no-cache' }, redirect: 'error',
      signal: AbortSignal.timeout(90000)
    });
    assert.equal(response.status, 200, path + ' unavailable');
    assert.match(response.headers.get('content-type') || '', /application\/json/i);
    const result = await response.json();
    assert.equal(result.release?.revision, expected, path + ' missing or mismatched revision');
    assert.equal(result.release.production, true, 'Production restrictions required');
    assert.equal(result.release.pilotEnabled, false, 'Pilot switch must be off');
    assert.match(response.headers.get('cache-control') || '', /no-store/i);
    assert.equal(response.headers.get('access-control-allow-origin'), origin, 'Check CORS_ORIGIN');
    if (path === '/api/health') {
      assert.equal(result.status, 'HEALTHY');
      assert.equal(result.environment, 'RESTRICTED');
      assert.deepEqual(result.paymentRails, []);
    } else {
      assert.equal(result.status, 'READY');
      assert.equal(result.database?.driver, 'postgres');
      assert.equal(result.database.ok, true);
    }
  }
}

module.exports = { verifyLockedGateway, origin };
if (require.main === module) {
  const [expected, base = 'https://hot-recharge-v3-gateway.onrender.com'] = process.argv.slice(2);
  verifyLockedGateway(base, expected).then(() => {
    console.log('PASS  Restricted gateway reports ' + expected + ' with pilot disabled and PostgreSQL ready.');
  }).catch(error => {
    console.error('HOLD  ' + error.message.split('\n')[0]);
    process.exitCode = 1;
  });
}
