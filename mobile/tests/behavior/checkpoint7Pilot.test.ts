import assert from 'node:assert/strict';
import test from 'node:test';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HttpError, TransportError } from '../../src/core/http/apiClient';
import { createRechargeRepository } from '../../src/data/repositories/rechargeRepository';
import { paymentCapabilities } from '../../src/domain/services/paymentCapabilities';

test('Pilot shows only an explicitly active wallet and ignores misleading external rails', () => {
  const wallet = { method: 'Wallet', mode: 'LIVE_PROVIDER', available: true };
  const external = { method: 'EcoCash', mode: 'LIVE_PROVIDER', available: true };
  const active = { success: true, mode: 'WALLET_PILOT', methods: [wallet, external] };
  assert.deepEqual(paymentCapabilities(active).methods, ['Wallet']);
  for (const value of [null, {}, { ...active, success: false }, { ...active, mode: 'LOCKED' },
    { ...active, paused: true }, { ...active, methods: [external] }, { ...active, mode: 'UNKNOWN' }]) {
    assert.deepEqual(paymentCapabilities(value).methods, []);
  }
  const preview = paymentCapabilities({ success: true, mode: 'SANDBOX_FALLBACK',
    methods: [{ ...external, mode: 'SANDBOX_SIMULATED' }, wallet] });
  assert.deepEqual(preview.methods, ['EcoCash']);
  assert.match(preview.message, /Preview/);
});

test('Unavailable methods fail closed even when the gateway is offline', async () => {
  const repo = createRechargeRepository({ hotV3: { async methods() { throw new TransportError('offline'); } } as any });
  assert.deepEqual((await repo.paymentMethods()).methods, []);
});

test('Production outbox checks status without submitting an older offline instruction', async () => {
  await AsyncStorage.clear();
  let sends = 0;
  let verified = false;
  let now = Date.now();
  const input = { productId: 100, target: '0770007000', amount: 1, currency: 'USD' as const, agentReference: 'OLDER' };
  const repo = createRechargeRepository({
    now: () => now,
    getSession: async () => ({ user: { id: 'pilot-operator' }, token: 'test' } as any),
    hotV3: {
      statusOnlyOutbox: true,
      async recharge() { sends++; },
      async transaction() {
        if (!verified) throw new HttpError('Not present', 404, null);
        return { ...input, reference: 'EXISTING', status: 'SUCCESS', timestamp: new Date().toISOString() };
      }
    } as any
  });
  await repo.queueOutboxTransaction(input);
  assert.equal(await repo.syncOfflineOutbox(), 0);
  assert.equal((await repo.getOutboxQueue()).length, 1);
  verified = true;
  now += 600000;
  assert.equal(await repo.syncOfflineOutbox(), 1);
  assert.equal((await repo.getOutboxQueue()).length, 0);
  assert.equal(sends, 0);
});
