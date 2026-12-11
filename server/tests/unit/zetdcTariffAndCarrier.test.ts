import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateZesaUnits } from '../../src/domain/tariffs/zetdcTariffEngine';
import { carrierPrefixResolver } from '../../src/domain/telecom/carrierPrefixResolver';

test('ZETDC bounds produce exact tier 1 and 2 totals', () => {
  assert.equal(calculateZesaUnits(0).kwh, 0);
  assert.equal(calculateZesaUnits(3).kwh, 50);
  assert.equal(calculateZesaUnits(21).kwh, 200);
});
test('ZETDC tier 3 adds units using the marginal tariff', () => {
  const estimate = calculateZesaUnits(22.90);
  assert.equal(estimate.kwh, 210);
  assert.match(estimate.tariffTier, /Tier 3/);
});
test('Carrier prefixes handle all four carriers and country codes', () => {
  assert.equal(carrierPrefixResolver('+263 78 111 2345'), 'Econet');
  assert.equal(carrierPrefixResolver('00263 71 111 2345'), 'NetOne');
  assert.equal(carrierPrefixResolver('0731112345'), 'Telecel');
  assert.equal(carrierPrefixResolver('0242112345'), 'TelOne');
  assert.equal(carrierPrefixResolver('0761112345'), 'Unknown');
});
