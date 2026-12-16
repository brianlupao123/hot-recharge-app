import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyProbeError,
  CONNECTIVITY_BASE_MS,
  CONNECTIVITY_MAX_MS,
  nextConnectivityDelayMs,
  parseRetryAfterSeconds
} from '../../src/domain/services/connectivityPolicy';

test('HTTP 429 is classified as throttled (never offline) and honors Retry-After', () => {
  const result = classifyProbeError(429, '120');
  assert.equal(result.state, 'throttled');
  assert.equal(result.retryAfterSeconds, 120);
  const delay = nextConnectivityDelayMs('throttled', 1, result.retryAfterSeconds, () => 0);
  assert.equal(delay, 120_000);
});

test('HTTP 503 is classified as degraded and network errors as offline', () => {
  assert.equal(classifyProbeError(503, null).state, 'degraded');
  assert.equal(classifyProbeError(null, null).state, 'offline');
  assert.equal(classifyProbeError(404, null).state, 'online');
});

test('Connectivity polling uses jittered exponential backoff well above 20s storm cadence', () => {
  const onlineLow = nextConnectivityDelayMs('online', 0, 0, () => 0);
  const onlineHigh = nextConnectivityDelayMs('online', 0, 0, () => 1);
  assert.ok(onlineLow >= CONNECTIVITY_BASE_MS && onlineHigh <= CONNECTIVITY_MAX_MS);
  assert.ok(onlineHigh > onlineLow, 'Jitter must spread reconnection checks across devices');

  const fail1 = nextConnectivityDelayMs('offline', 1, 0, () => 0.5);
  const fail3 = nextConnectivityDelayMs('offline', 3, 0, () => 0.5);
  assert.ok(fail3 > fail1);
  assert.ok(fail3 <= CONNECTIVITY_MAX_MS);
  assert.equal(parseRetryAfterSeconds('45'), 45);
});
