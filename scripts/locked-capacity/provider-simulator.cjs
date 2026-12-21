// Exercise the compiled HOT adapter over verified HTTPS against a synthetic
// server on a random loopback port. No provider URL or credentials are accepted.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { mkdtempSync, existsSync, readFileSync, rmSync } = require('node:fs');
const { createServer, Agent } = require('node:https');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');

async function main() {
  assert.equal(process.argv.length, 2);
  for (const name of Object.keys(process.env)) {
    if (/^(PG|DATABASE|HOT_|JWT_|TEST_POSTGRES|ECOCASH|ONEMONEY|RENDER|NODE_ENV)/i.test(name)) delete process.env[name];
  }
  process.env.NODE_ENV = 'test';
  process.env.DOTENV_CONFIG_PATH = process.platform === 'win32' ? 'NUL' : '/dev/null';
  const local = createRequire(resolve(__dirname, '../../server/package.json'));
  const axios = local('axios');
  const { HotRechargeV3Adapter } = local('./dist/infrastructure/hot-v3/hotRechargeV3Adapter');
  const dir = mkdtempSync(join(tmpdir(), 'hot-wire-'));
  const openssl = 'C:/Program Files/Git/usr/bin/openssl.exe';
  let listener, agent;
  try {
    execFileSync(existsSync(openssl) ? openssl : 'openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
      '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', 'mock.key', '-out', 'mock.crt'
    ], { cwd: dir, windowsHide: true, stdio: 'pipe' });
    const cert = readFileSync(join(dir, 'mock.crt'));
    const key = readFileSync(join(dir, 'mock.key'));
    const cases = [
      ['accepted', 'SUCCESS', 0], ['declined', 'FAILED', 0],
      ['lost-ack', 'SUCCESS', 2], ['late-decline', 'FAILED', 2],
      ['non-json', 'PENDING', 2], ['unavailable', 'PENDING', 2]
    ];
    let current, calls, protocol, unexpected;
    const token = 'synthetic-test-only';
    listener = createServer({ cert, key, minVersion: 'TLSv1.2' }, async (req, res) => {
      try {
        protocol = req.socket.getProtocol();
        assert.equal(req.headers.authorization, 'Bearer ' + token);
        const data = [];
        for await (const chunk of req) data.push(chunk);
        const json = (status, value) => {
          res.writeHead(status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(value));
        };
        const ref = 'TEST/' + current;
        const outcome = { successful: current !== 'late-decline', amount: 2,
          rechargeData: { ReceiptNumber: 'SYNTHETIC' } };
        if (req.method === 'POST') {
          calls.posts++;
          assert.equal(req.url, '/api/v3/products/recharge');
          assert.deepEqual(JSON.parse(Buffer.concat(data).toString()),
            { AgentReference: ref, ProductId: 100, Amount: 2, Target: '0000000000' });
          if (current === 'lost-ack') return req.socket.destroy();
          if (current === 'accepted') return json(200, outcome);
          if (current === 'declined') return json(422, { message: 'Test rejection' });
          if (current === 'non-json') { res.writeHead(502); return res.end('<html>Temporarily unavailable</html>'); }
          return json(503, {});
        }
        assert.equal(req.method, 'GET');
        assert.equal(req.url, '/api/v3/query/transaction/' + encodeURIComponent(ref));
        calls.queries++;
        if (current === 'non-json') return json(200, { rawData: 'not valid JSON' });
        if (current === 'unavailable' || calls.queries === 1) return json(404, {});
        await wait(100);
        json(200, { rawData: JSON.stringify(outcome) });
      } catch (error) { unexpected = error; res.destroy(); }
    });
    listener.listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const baseURL = 'https://127.0.0.1:' + listener.address().port + '/api/v3/';
    agent = new Agent({ ca: cert, rejectUnauthorized: true, keepAlive: true });
    const transport = axios.create({ baseURL, httpsAgent: agent, proxy: false, maxRedirects: 0, timeout: 5000 });
    transport.interceptors.request.use(config => {
      assert.equal(config.baseURL, baseURL);
      assert.ok(new URL(config.url, baseURL).href.startsWith(baseURL));
      return config;
    });
    const adapter = new HotRechargeV3Adapter({ baseUrl: baseURL, apiToken: token }, transport);
    for (const [name, expected, queries] of cases) {
      current = name;
      calls = { posts: 0, queries: 0 };
      const response = await adapter.recharge({ agentReference: 'TEST/' + name, amount: 2,
        productId: 100, currency: 'USD', target: '0000000000' });
      if (unexpected) throw unexpected;
      assert.deepEqual(calls, { posts: 1, queries });
      assert.equal(response.status, expected);
      if (expected === 'SUCCESS') assert.equal(response.receiptNumber, 'SYNTHETIC');
      console.log(JSON.stringify({ name, status: response.status, ...calls, protocol }));
    }
  } finally {
    agent?.destroy();
    if (listener?.listening) await new Promise(resolve => listener.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
