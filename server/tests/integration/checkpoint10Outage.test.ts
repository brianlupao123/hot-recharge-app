import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import { createDatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';

test('PostgreSQL outage blocks shared quotas before dispatch and preserves probes', async () => {
  // No connection to a real database. Make every unexpected store call fail.
  const config = readConfig({
    NODE_ENV: 'test', STORE_DRIVER: 'postgres', DATABASE_URL: 'postgresql://127.0.0.1:1/unused'
  });
  const db = createDatabaseService(config);
  const pool = (db.store as any).pool;
  assert.ok(pool.listenerCount('error') > 0);
  assert.doesNotThrow(() => pool.emit('error', new Error('Synthetic disconnect')));
  let broken = true;
  const checks: string[] = [];
  const routed: number[] = [];
  db.logAudit = async record => { routed.push(record.statusCode); };
  db.consumeRateLimit = async (key: string) => {
    checks.push(key.split(':')[0]);
    if (broken) throw new Error('Synthetic outage');
    return { allowed: true, count: 1, retryAfterSeconds: 1 };
  };
  db.checkReadiness = async () => ({ ok: !broken, driver: 'postgres', latencyMs: 0 });
  const server = await startHttp(createApp({ config: { ...config, restricted: true }, database: db }));
  try {
    assert.equal((await server.request('/api/health')).status, 200);
    assert.equal((await server.request('/api/ready')).status, 503);
    assert.deepEqual(checks, []);
    for (const url of ['/api/auth/login', '/api/v3/recharge', '/api/v3/payments/initiate', '/api/webhooks/ecocash']) {
      const response = await server.request(url, {});
      assert.equal(response.status, 503);
      assert.equal(response.headers.get('retry-after'), '5');
      assert.equal(response.data.code, 'RATE_LIMIT_UNAVAILABLE');
      assert.equal(response.data.phase, 'PRE_DISPATCH');
      assert.ok(!JSON.stringify(response.data).includes('Synthetic outage'));
    }
    assert.deepEqual(checks, Array(4).fill('global'));
    assert.deepEqual(routed, []);
    broken = false;
    assert.equal((await server.request('/api/ready')).status, 200);
    assert.equal((await server.request('/api/v3/recharge', {})).status, 401);
    assert.deepEqual(checks.slice(-2), ['global', 'recharge']);
    assert.deepEqual(routed, [401]);
  } finally { await server.close(); }
});
