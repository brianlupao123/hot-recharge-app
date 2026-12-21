const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const envKeys = [
  'HOT_PILOT_POLICY', 'HOT_PILOT_ENABLED', 'HOT_RECHARGE_BASE_URL', 'HOT_API_BASE_URL', 'HOT_RECHARGE_ACCESS_CODE', 'HOT_RECHARGE_PASSWORD',
  'HOT_RECHARGE_API_TOKEN', 'HOT_API_EMAIL', 'HOT_API_PASSWORD', 'DATABASE_URL', 'DATABASE_SSL',
  'ECOCASH_WEBHOOK_SECRET', 'ONEMONEY_WEBHOOK_SECRET', 'ZIMRA_PRIVATE_KEY', 'JWT_SECRET',
  'CORS_ORIGIN', 'PORT', 'RENDER', 'TRUST_PROXY_HOPS', 'HOT_LIVE_OPERATOR_USER_IDS', 'RECONCILIATION_USER_IDS'
];
for (const key of envKeys) delete process.env[key];
const directory = mkdtempSync(join(tmpdir(), 'hot-recharge-test-'));
process.env.NODE_ENV = 'test';
process.env.STORE_DRIVER = 'json';
process.env.LEDGER_PATH = join(directory, 'ledger.json');
process.once('exit', () => rmSync(directory, { recursive: true, force: true }));
