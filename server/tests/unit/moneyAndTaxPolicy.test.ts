import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readConfig, getRedactedConfigSummary } from '../../src/config';
import { Money } from '../../src/domain/value-objects/Money';
import { statutoryTaxPolicy } from '../../src/domain/tariffs/statutoryTaxPolicy';
import { PRODUCTS, fallbackProductId } from '../../src/infrastructure/hot-v3/hotV3FallbackCatalog';

test('ZiG supports large utility bills through ten million', () => {
  assert.equal(Money.recharge(6_000, 'ZiG').cents, 600_000);
  assert.equal(Money.recharge(10_000_000, 'ZiG').cents, 1_000_000_000);
  assert.throws(() => Money.recharge(10_000_000.01, 'ZiG'), RangeError);
});
test('USD and ZiG have distinct currency limits', () => {
  assert.equal(Money.recharge(0.1, 'USD').cents, 10);
  assert.equal(Money.recharge(10_000, 'USD').amount, 10_000);
  assert.throws(() => Money.recharge(10_000.01, 'USD'), RangeError);
  assert.throws(() => Money.recharge(4.99, 'ZiG'), RangeError);
});
test('Money rejects fractional cents and non-finite values', () => {
  for (const amount of [0.101, NaN, Infinity, -1]) assert.throws(() => Money.recharge(amount, 'USD'), RangeError);
  assert.equal(Money.recharge(0.1 + 0.2, 'USD').cents, 30);
  assert.ok(Object.isFrozen(Money.recharge(2.34, 'USD')));
});
test('Catalog bounds tighten the currency limits', () => {
  const bounds = { minimumRecharge: 15, maxRecharge: 50 };
  assert.equal(Money.recharge(14.5 + 0.5, 'USD', bounds).amount, 15);
  assert.throws(() => Money.recharge(14.99, 'USD', bounds), RangeError);
  assert.throws(() => Money.recharge(50.01, 'USD', bounds), RangeError);
});
test('Both utility StockAccounts apply zero VAT', () => {
  for (const account of [2, 4]) assert.deepEqual(statutoryTaxPolicy(11500, account), {
    vatRate: 0, vatCents: 0, vatAmount: 0, netCents: 11500, taxCategory: 'STATUTORY_UTILITY_ZERO_RATED'
  });
});
test('Telecom VAT is extracted from gross cents', () => {
  for (const account of [1, 3]) {
    assert.equal(statutoryTaxPolicy(11500, account).vatCents, 1500);
    assert.equal(statutoryTaxPolicy(5, account).vatCents, 1);
  }
  assert.throws(() => statutoryTaxPolicy(100, 0), RangeError);
});
test('Fallback catalog covers verified product IDs and the legacy alias', () => {
  const accounts = new Map(PRODUCTS.map(product => [product.productId, product.accountTypeId]));
  for (const [id, account] of [[100,3],[200,1],[42,4],[15,2],[41,4],[24,2],[30,1],[31,1],[32,1],[33,1],[40,3],[35,3],[47,3],[111,3],[16,1],[101,3],[102,3],[103,3],[7,1],[8,1],[6,1]]) {
    assert.equal(accounts.get(id), account, String(id));
  }
  assert.equal(fallbackProductId(110), 200);
});
test('Configuration reports driver selection without exposing secret values', () => {
  const config = readConfig({ DATABASE_URL: 'postgres://private:private@localhost/private', JWT_SECRET: 'secret',
    HOT_RECHARGE_ACCESS_CODE: 'private', HOT_RECHARGE_PASSWORD: 'secret' });
  const summary = getRedactedConfigSummary(config);
  assert.equal(summary.storeDriver, 'postgres');
  assert.equal(summary.databaseConfigured, true);
  assert.doesNotMatch(JSON.stringify(summary), /private|postgres:\/\/|secret"/i);
  assert.throws(() => readConfig({ STORE_DRIVER: 'postgres' }), /DATABASE_URL/);
  assert.throws(() => readConfig({ HOT_RECHARGE_BASE_URL: 'http://example.test' }), /HTTPS/);
});
