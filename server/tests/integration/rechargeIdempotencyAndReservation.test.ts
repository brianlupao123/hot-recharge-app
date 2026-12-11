import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startHttp } from '../helpers/http';
import { readConfig } from '../../src/config';
import { createApp } from '../../src/app';
import { payloadDigest } from '../../src/middleware/idempotency';

let http: Awaited<ReturnType<typeof startHttp>>;
before(async () => { http = await startHttp(); });
after(async () => { await http.close(); });

const direct = { productId: 100, amount: 3, currency: 'USD', target: '0784529134' };
const utility = { productId: 41, amount: 20, currency: 'USD', target: '04192837461' };

test('Canonical request hashes ignore object key order', () => {
  assert.equal(payloadDigest({ a: 1, b: { x: false, y: 'value' } }), payloadDigest({ b: { y: 'value', x: false }, a: 1 }));
  assert.notEqual(payloadDigest({ amount: 1 }), payloadDigest({ amount: 2 }));
});

test('Concurrent same-payload calls persist one charge and return the same reference', async () => {
  const input = { ...direct, agentReference: 'IDEMP-CONCURRENT' };
  const responses = await Promise.all(Array.from({ length: 5 }, () => http.request('/api/v3/recharge', input)));
  assert.ok(responses.every(item => item.status === 200 && item.data.recharge.status === 'SUCCESS'));
  assert.equal(new Set(responses.map(item => item.data.recharge.reference)).size, 1);
  assert.equal(responses.filter(item => item.data.idempotent).length, 4);
  const txs = await http.request('/api/v3/transactions');
  assert.equal(txs.data.transactions.filter((item: any) => item.agentReference === input.agentReference).length, 1);
});

test('A different payload cannot reuse a settled agent reference', async () => {
  const input = { ...direct, agentReference: 'IDEMP-CHANGED' };
  assert.equal((await http.request('/api/v3/recharge', input)).status, 200);
  assert.equal((await http.request('/api/v3/recharge', { ...input, amount: 4 })).status, 409);
});

test('Replay is durable after creating another app against the same ledger', async () => {
  const input = { ...direct, agentReference: 'IDEMP-DURABLE' };
  const first = await http.request('/api/v3/recharge', input);
  const replacement = await startHttp(createApp({ config: readConfig() }));
  try {
    const replay = await replacement.request('/api/v3/recharge', input);
    assert.equal(replay.data.idempotent, true);
    assert.deepEqual(replay.data.recharge, first.data.recharge);
  } finally { await replacement.close(); }
});

test('Reservation and settlement retain one transaction and zero utility VAT', async () => {
  const agentReference = 'RES-ZETDC-DURABLE';
  const reserved = await http.request('/api/v3/recharge/reserve', { ...utility, agentReference });
  assert.equal(reserved.status, 200);
  assert.equal(reserved.data.reservation.status, 'RESERVED');
  const replacement = await startHttp(createApp({ config: readConfig() }));
  try {
    const result = await replacement.request('/api/v3/recharge/complete', { agentReference });
    assert.equal(result.data.recharge.status, 'SUCCESS');
    assert.match(result.data.recharge.token, /^\d{4}(?:-\d{4}){4}$/);
    const replay = await replacement.request('/api/v3/recharge/complete', { agentReference });
    assert.equal(replay.data.idempotent, true);
    const { data } = await replacement.request('/api/v3/transactions/' + agentReference);
    assert.equal(data.transaction.vatRate, 0);
    assert.equal(data.transaction.accountTypeId, 4);
    assert.equal(data.transaction.status, 'SUCCESS');
  } finally { await replacement.close(); }
});

test('A failed recharge is retained and large ZiG utility amounts are allowed', async () => {
  const large = await http.request('/api/v3/recharge', { ...utility, productId: 24, amount: 6_000, currency: 'ZiG', agentReference: 'LARGE-ZIG' });
  assert.equal(large.status, 200);
  const failed = await http.request('/api/v3/recharge', { ...direct, target: '0789990000', agentReference: 'FAILED-DIRECT' });
  assert.equal(failed.data.recharge.status, 'FAILED');
  const lookup = await http.request('/api/v3/transactions/FAILED-DIRECT');
  assert.equal(lookup.data.transaction.status, 'FAILED');
});

test('Batch recharge records per-item success and rejected product errors', async () => {
  const response = await http.request('/api/v3/recharge/batch', { recharges: [
    { ...direct, agentReference: 'BATCH-FIRST' }, { ...direct, productId: 999999, agentReference: 'BATCH-UNKNOWN' }
  ] });
  assert.equal(response.status, 200);
  assert.equal(response.data.count, 2);
  assert.equal(response.data.results[0].success, true);
  assert.equal(response.data.results[1].success, false);
});
