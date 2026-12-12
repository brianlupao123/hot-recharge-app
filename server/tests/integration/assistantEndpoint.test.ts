import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startHttp, candidateAuth } from '../helpers/http';

const question = (value: string) => '/api/v3/assistant/ask?q=' + encodeURIComponent(value);

test('HOT Copilot estimates from the tariff and answers from the current catalog', async () => {
  const http = await startHttp();
  try {
    const estimate = await http.request(question('Calculate ZESA units for $10'));
    assert.equal(estimate.status, 200);
    assert.match(estimate.data.answer, /108\.3 kWh/);
    assert.equal(estimate.data.route, 'ZESA');
    const accounts = await http.request(question('Which StockAccount pays ZESA?'));
    assert.match(accounts.data.answer, /#24 uses StockAccount #2/);
    assert.match(accounts.data.answer, /#41 uses StockAccount #4/);
    const comparison = await http.request(question('NetOne PIN vs Product #100?'));
    assert.match(comparison.data.answer, /#35.*#100/);
  } finally { await http.close(); }
});

test('HOT Copilot validates inputs and keeps another customer’s history private', async () => {
  const http = await startHttp();
  try {
    assert.equal((await http.request(question('x'.repeat(201)))).status, 400);
    const route = question('Why did my last recharge fail?');
    const guest = await http.request(route);
    assert.match(guest.data.answer, /no recent transaction/);
    const auth = await candidateAuth(http);
    const result = await http.request(route, undefined, auth);
    assert.match(result.data.answer, /latest recharge is success/);
    assert.equal(result.data.route, 'Vault');
    assert.doesNotMatch(result.data.answer, /0784529134|04192837461|4921/);
  } finally { await http.close(); }
});
