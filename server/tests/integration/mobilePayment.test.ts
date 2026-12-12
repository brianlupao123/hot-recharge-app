import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startHttp, candidateAuth } from '../helpers/http';

test('A settled demo Wallet deposit refreshes the correct StockAccount balance', async () => {
  const http = await startHttp();
  try {
    const auth = await candidateAuth(http);
    const balance = '/api/v3/account/balance/3';
    const before = await http.request(balance, undefined, auth);
    const deposit = await http.request('/api/v3/payments/initiate', {
      purpose: 'deposit', amount: 2, currency: 'USD', paymentMethod: 'EcoCash', phoneNumber: '0784529134'
    }, auth);
    assert.equal(deposit.data.status, 'SUCCESS');
    const after = await http.request(balance, undefined, auth);
    assert.equal(after.data.accounts[0].balance, before.data.accounts[0].balance + 2);
  } finally { await http.close(); }
});
