import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mockV3, tokenUntil } from '../helpers/mockV3';

const req = { agentReference: 'TEST/RECOVERY-1', productId: 41, target: '04192999999', amount: 10, currency: 'USD' as const };

test('Timed-out recharge recovers the authentic token on the second status lookup', async () => {
  let queries = 0;
  const result = { successful: true, rechargeId: 42, rechargeData: { Token: '1111-2222-3333-4444-5555', ReceiptNumber: 'R42' } };
  const { gateway, log } = mockV3(({ url }) => {
    if (url === 'identity/login') return { token: tokenUntil(Date.now() + 1_800_000) };
    if (url === 'products/recharge') throw { code: 'ECONNABORTED' };
    if (url === 'query/transaction/TEST%2FRECOVERY-1') {
      if (++queries === 1) throw { response: { status: 404 } };
      return { rawData: JSON.stringify(result) };
    }
    assert.fail('Unexpected transport route: ' + url);
  });
  const recharge = await gateway.recharge(req);
  assert.equal(recharge.status, 'SUCCESS');
  assert.equal(recharge.token, result.rechargeData.Token);
  assert.equal(recharge.receiptNumber, 'R42');
  assert.equal(log.filter(call => call.url === 'products/recharge').length, 1);
  assert.equal(queries, 2);
});

test('Unknown upstream settlement remains pending after exactly two lookups', async () => {
  const { gateway, log } = mockV3(({ url }) => {
    if (url === 'identity/login') return { token: tokenUntil(Date.now() + 1_800_000) };
    if (url === 'products/recharge') throw { response: { status: 504 } };
    throw { response: { status: 404 } };
  });
  assert.equal((await gateway.recharge(req)).status, 'PENDING');
  assert.equal(log.filter(call => call.url?.startsWith('query/transaction/')).length, 2);
  assert.equal(log.filter(call => call.url === 'products/recharge').length, 1);
});

test('Reservation completion uses the official endpoint and PascalCase payload', async () => {
  const { gateway, log } = mockV3(({ url }) => {
    if (url === 'identity/login') return { token: tokenUntil(Date.now() + 1_800_000) };
    assert.equal(url, 'products/recharge/complete');
    return { successful: true, amount: 10, rechargeId: 54, balance: { accountTypeId: 2 } };
  });
  await gateway.completeReservedRecharge(req.agentReference, false, 'offline cancellation fixture');
  const body = JSON.parse(log[1].data);
  assert.deepEqual(Object.keys(body).sort(), ['AgentReference','ConfirmationData','Confirmed','OriginalReference']);
  assert.equal(body.Confirmed, false);
  assert.equal(body.OriginalReference, req.agentReference);
});
