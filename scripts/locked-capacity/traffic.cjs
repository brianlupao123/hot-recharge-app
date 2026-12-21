const { setTimeout: wait } = require('node:timers/promises');
const { performance } = require('node:perf_hooks');
const { Agent, request } = require('node:https');
const assert = require('node:assert/strict');

const origin = 'https://127.0.0.1:34493';
const userId = n => 'TEST-' + String(n).padStart(6, '0');
const endpoints = [
  ['balance', '/api/v3/account/balance', (data, n) =>
    data.balanceSource === 'CUSTOMER_WALLET' && data.accounts.length === 4 && Math.round(data.accounts[2].balance * 100) === n],
  ['history', '/api/v3/transactions', (data, n) => data.count === 10 && data.transactions.every(t => t.userId === userId(n))],
  ['methods', '/api/v3/payments/methods', data =>
    data.mode === 'LOCKED' && data.paused === true && data.methods.length && data.methods.every(m => m.available === false)],
  ['analytics', '/api/v3/analytics', data => data.analytics.successCount === 10 && data.analytics.totalSpentUsd === 20],
  ['estimate', '/api/v3/zesa/estimate?amount=10', data => data.amount === 10]
];

function client(ca, cap = 128, port = 34493) {
  assert.ok(cap === 128 || cap === 256);
  assert.ok(port === 34493 || port === 34494, 'Only the two loopback test ports are allowed');
  const agent = new Agent({ keepAlive: true, maxSockets: cap, maxFreeSockets: cap, ca, rejectUnauthorized: true });
  function send(path, token, body, raw = false) {
    return new Promise((resolve, reject) => {
      const req = request(origin, {
        path, port, method: body ? 'POST' : 'GET', agent, signal: AbortSignal.timeout(5000),
        headers: { Origin: origin, ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}) }
      }, res => {
        const chunks = [];
        res.on('error', reject);
        res.on('data', part => chunks.push(part));
        res.on('end', () => {
          try {
            const data = Buffer.concat(chunks).toString('utf8');
            resolve({ status: res.statusCode, headers: res.headers, data: raw ? data : JSON.parse(data) });
          } catch (error) { reject(error); }
        });
      });
      req.on('error', reject);
      req.end(body && JSON.stringify(body));
    });
  }
  return { send, close: () => agent.destroy() };
}

const round = n => Math.round(n * 10) / 10;
function distribution(samples) {
  const sorted = samples.slice().sort((a, b) => a - b);
  const at = q => sorted.length ? round(sorted[Math.ceil(q * sorted.length) - 1]) : null;
  return { p50: at(.5), p95: at(.95), p99: at(.99), max: at(1) };
}

function accepted(result) {
  return result.successes >= result.planned * .995 && result.planned > 0 &&
    result.latencyMs.p95 <= 500 && result.latencyMs.p99 <= 1500 &&
    !result.errors.invalid && !result.errors['401'] && !result.errors['403'] && !result.errors['429'];
}

// Open-loop. Schedule independently of response time. Charge late starts to
// latency, retain dropped requests in the denominator and bound queued work.
async function measure({ users, cycles, label, tokens, send, stats, offset = 0, burst = false, cap = 128 }) {
  assert.ok(cap === 128 || cap === 256);
  const planned = users * cycles;
  const step = burst ? 0 : 5000 / users;
  const pending = new Set();
  const errors = {};
  const latency = [], starts = [], timings = endpoints.map(() => []);
  const fail = name => { errors[name] = (errors[name] || 0) + 1; };
  let peakInflight = 0;
  await stats();
  const start = performance.now();
  async function handle(index, due) {
    const slot = index % users;
    const n = offset + slot + 1;
    const route = (slot + Math.floor(index / users)) % endpoints.length;
    const [, path, ok] = endpoints[route];
    starts.push(Math.max(0, performance.now() - due));
    try {
      const { status, data } = await send(path, tokens instanceof Map ? tokens.get(n) : tokens[n]);
      if (status !== 200) return fail(String(status));
      try {
        if (!data.success || !ok(data, n)) return fail('invalid');
      } catch { return fail('invalid'); }
      const ms = performance.now() - due;
      latency.push(ms);
      timings[route].push(ms);
    } catch (error) {
      fail(error instanceof SyntaxError ? 'invalid' : error.code || error.name);
    }
  }
  for (let i = 0; i < planned; i++) {
    const due = start + i * step;
    const pause = due - performance.now();
    if (pause > 0) await wait(Math.ceil(pause));
    if (pending.size >= cap || performance.now() - due > 1000) { fail('dropped'); continue; }
    const promise = handle(i, due);
    pending.add(promise);
    promise.finally(() => pending.delete(promise));
    peakInflight = Math.max(peakInflight, pending.size);
  }
  await Promise.all(pending);
  const elapsed = Math.max(planned * step, performance.now() - start);
  const sampled = await stats();
  assert.equal(planned, latency.length + Object.values(errors).reduce((a, b) => a + b, 0));
  const result = { label, users, cap, planned, successes: latency.length, errors, durationSec: round(elapsed / 1000),
    offeredRps: burst ? null : users / 5, goodRps: round(latency.length * 1000 / elapsed), peakInflight,
    latencyMs: distribution(latency), generatorDelayMs: distribution(starts),
    gateway: { ...sampled, cpuCorePct: round(sampled.cpuMs * 100 / elapsed) },
    routes: Object.fromEntries(timings.map((samples, i) => [endpoints[i][0], { count: samples.length, ...distribution(samples) }])) };
  result.pass = accepted(result);
  return result;
}

module.exports = { client, measure, distribution, accepted, userId, origin };
