import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mockV3, sampleProduct, tokenUntil } from '../helpers/mockV3';

const start = 1_800_000_000_000;

test('Twenty callers share exactly one refresh after JWT expiry', async () => {
  let now = start;
  const { gateway, log } = mockV3(({ url }) => {
    if (url === 'identity/login' || url === 'identity/refresh') return { token: tokenUntil(now + 1_800_000), refreshToken: 'mock-refresh' };
    if (url === 'products/0') return { products: [sampleProduct] };
    return { stock: [] };
  }, () => now);
  await gateway.getProducts();
  now += 1_800_100;
  await Promise.all(Array.from({ length: 20 }, (_, index) => gateway.getProductStock(index + 1)));
  assert.equal(log.filter(call => call.url === 'identity/refresh').length, 1);
  assert.equal(log.filter(call => call.url === 'identity/login').length, 1);
  assert.equal(gateway.getTelemetry().refreshCount, 1);
  assert.ok(gateway.getTelemetry().p95Ms !== null);
});

test('Concurrent and late 401 responses reuse the replacement bearer', async () => {
  const oldToken = tokenUntil(start + 1_800_000);
  const newToken = tokenUntil(start + 1_900_000);
  const { gateway, log } = mockV3(async ({ url, headers }) => {
    if (url === 'identity/login') return { token: oldToken, refreshToken: 'mock-refresh' };
    if (url === 'identity/refresh') return { token: newToken, refreshToken: 'mock-refresh' };
    if (headers.get('Authorization') === 'Bearer ' + oldToken) {
      if (url === 'query/stock/20') await new Promise(resolve => setTimeout(resolve, 20));
      throw { response: { status: 401 } };
    }
    assert.equal(headers.get('Authorization'), 'Bearer ' + newToken);
    return { stock: [] };
  }, () => start);
  await Promise.all(Array.from({ length: 20 }, (_, index) => gateway.getProductStock(index + 1)));
  assert.equal(log.filter(call => call.url === 'identity/refresh').length, 1);
});

test('Catalog and stock respect separate TTLs and force refresh', async () => {
  let now = start;
  const { gateway, log } = mockV3(({ url }) => {
    if (url === 'identity/login') return { token: tokenUntil(now + 1_800_000), refreshToken: 'mock-refresh' };
    if (url === 'products/0') return { products: [sampleProduct] };
    if (url === 'products/100') return { products: [sampleProduct, { ...sampleProduct, productId: 7 }] };
    if (url === 'query/stock/111') return { stock: [] };
    assert.fail('Unexpected transport route: ' + url);
  }, () => now);
  const [product] = await gateway.getProducts();
  assert.equal(product.network, 'Universal');
  await gateway.getProducts(100);
  const specific = await gateway.getProducts(100, true);
  assert.deepEqual(specific.map(item => item.productId), [100]);
  await gateway.getProductStock(111);
  now += 121_000;
  await gateway.getProductStock(111);
  await gateway.getProducts();
  assert.equal(log.filter(call => call.url === 'query/stock/111').length, 2);
  assert.equal(log.filter(call => call.url === 'products/0').length, 1);
  assert.ok(gateway.getTelemetry().cacheHits >= 2);
});
