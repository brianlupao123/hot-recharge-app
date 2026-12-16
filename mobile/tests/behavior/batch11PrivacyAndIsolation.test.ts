import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import test from 'node:test';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { TransportError } from '../../src/core/http/apiClient';
import { readLocal, updateLocal } from '../../src/core/storage/localStorage';
import { getSavedMeters, saveSavedMeters } from '../../src/core/storage/meterFleetStorage';
import { decryptVaultSecret, hmacSha256Bytes, sha256Bytes } from '../../src/core/storage/protectedVaultCipher';
import { emptySession, expireSession, getSession, setSession } from '../../src/core/storage/secureSessionStore';
import { vaultStorage } from '../../src/core/storage/vaultStorage';
import { AuthService } from '../../src/data/repositories/authRepository';
import { createRechargeRepository } from '../../src/data/repositories/rechargeRepository';

function toHex(bytes: Uint8Array) {
  return Buffer.from(bytes).toString('hex');
}

test('Pure-TS SHA-256 and HMAC-SHA256 primitives match Node crypto test vectors', () => {
  for (const input of ['', 'abc', 'hot-recharge-zimbabwe-2026-' + 'x'.repeat(140)]) {
    const expectedHash = createHash('sha256').update(input).digest('hex');
    assert.equal(toHex(sha256Bytes(Buffer.from(input))), expectedHash);
    const key = Buffer.from('k'.repeat(72));
    const expectedHmac = createHmac('sha256', key).update(input).digest('hex');
    assert.equal(toHex(hmacSha256Bytes(key, Buffer.from(input))), expectedHmac);
  }
});

test('Vault encrypts ZESA tokens and voucher PINs per account using SecureStore and blocks cross-account decryption', async () => {
  await AsyncStorage.clear();
  (SecureStore as any).__reset();
  (globalThis as any).__SECURE_STORE_AVAILABLE__ = true;

  const vaultA = vaultStorage('acct:USR-ALICE');
  const vaultB = vaultStorage('acct:USR-BOB');

  await vaultA.save({
    id: 'HOT-VAULT-1',
    agentReference: 'APP-VAULT-1',
    type: 'ZESA',
    target: '04111111111',
    amount: 20,
    currency: 'USD',
    token: '4921-8832-1104-7729-3310',
    pin: '9988-7766-5544-1122',
    pinSerial: 'SER-77441',
    receiptNumber: 'REC-VAULT-1',
    status: 'SUCCESS',
    timestamp: new Date().toISOString()
  });

  const storeMap: Map<string, string> = (AsyncStorage as any).__store;
  const rawStored = storeMap.get('@hot_recharge_offline_vault:acct:USR-ALICE') ?? '';
  const rawBackup = storeMap.get('@hot_recharge_offline_vault:acct:USR-ALICE:bak') ?? '';
  assert.ok(rawStored.includes('enc:v1:'), 'persisted Vault fields must use authenticated cipher envelope');
  for (const secretFragment of ['4921-8832', '1104-7729', '9988-7766', '5544-1122', 'SER-77441']) {
    assert.ok(!rawStored.includes(secretFragment), `plaintext secret fragment ${secretFragment} must not exist in primary AsyncStorage`);
    assert.ok(!rawBackup.includes(secretFragment), `plaintext secret fragment ${secretFragment} must not exist in shadow backup`);
  }
  for (const rawEnvelope of [rawStored, rawBackup]) {
    const parsedEntries = JSON.parse(rawEnvelope) as Array<Record<string, string>>;
    assert.equal(parsedEntries.length, 1);
    assert.ok(parsedEntries[0].token?.startsWith('enc:v1:'), 'vault token field must be wrapped in enc:v1: envelope');
    assert.ok(parsedEntries[0].pin?.startsWith('enc:v1:'), 'vault pin field must be wrapped in enc:v1: envelope');
    assert.ok(parsedEntries[0].pinSerial?.startsWith('enc:v1:'), 'vault pinSerial field must be wrapped in enc:v1: envelope');
  }

  // Own account decrypts seamlessly
  const listedA = await vaultA.list();
  assert.equal(listedA.length, 1);
  assert.equal(listedA[0].token, '4921-8832-1104-7729-3310');
  assert.equal(listedA[0].pin, '9988-7766-5544-1122');
  assert.equal(listedA[0].pinSerial, 'SER-77441');

  // Another account cannot decrypt Alice's ciphertext even if it obtained the string
  const parsedRaw = JSON.parse(rawStored);
  assert.equal(await decryptVaultSecret(parsedRaw[0].token, 'acct:USR-BOB'), undefined);

  // User B's Vault is completely empty
  assert.deepEqual(await vaultB.list(), []);

  // Purge destroys both AsyncStorage entries and SecureStore key
  await vaultA.purge();
  assert.deepEqual(await vaultA.list(), []);
  assert.equal(await SecureStore.getItemAsync('hot_vault_key_v1_acct_USR-ALICE'), null);
});

test('Unprotected storage platforms omit plaintext tokens/PINs instead of falsely claiming encryption', async () => {
  await AsyncStorage.clear();
  (SecureStore as any).__reset();
  (globalThis as any).__SECURE_STORE_AVAILABLE__ = false;

  try {
    const vault = vaultStorage('acct:USR-WEB');
    await vault.save({
      id: 'HOT-WEB-1',
      agentReference: 'APP-WEB-1',
      type: 'ZESA',
      target: '04122222222',
      amount: 10,
      currency: 'USD',
      token: '1234-5678-9012-3456-7890',
      receiptNumber: 'REC-WEB-1',
      status: 'SUCCESS',
      timestamp: new Date().toISOString()
    });

    const storeMap: Map<string, string> = (AsyncStorage as any).__store;
    const raw = storeMap.get('@hot_recharge_offline_vault:acct:USR-WEB') ?? '';
    assert.ok(!raw.includes('1234-5678'));
    const items = await vault.list();
    assert.equal(items.length, 1);
    assert.equal(items[0].token, undefined);
    assert.match(items[0].storageWarning ?? '', /unavailable/i);
  } finally {
    (globalThis as any).__SECURE_STORE_AVAILABLE__ = true;
  }
});

test('Shared-device isolation: User A, logout, User B, Preview, and 401 session expiry never leak or misroute data', async () => {
  await AsyncStorage.clear();
  (SecureStore as any).__reset();
  await setSession(emptySession);

  // Seed legacy unattributed preview keys to confirm they NEVER migrate into authenticated accounts
  await AsyncStorage.setItem(
    '@hot_recharge_offline_vault',
    JSON.stringify([{ id: 'LEG-1', type: 'ZESA', target: '04100000000', amount: 5, currency: 'USD', receiptNumber: 'REC-LEG', timestamp: '2026-12-01T00:00:00.000Z' }])
  );
  await AsyncStorage.setItem(
    '@hot_recharge_saved_meters',
    JSON.stringify([{ id: 'm-leg', nickname: 'Legacy', meterNumber: '04100000000', customerName: 'Demo', address: 'Harare', estRemainingKwh: 0, lifelineEligible: false }])
  );

  // 1. User A signs in cleanly
  await AuthService.saveSession(
    { id: 'USR-A', name: 'Alice', phone: '0771000001', email: 'alice@africau.edu', walletBalanceUsd: 25, walletBalanceZig: 0 },
    'hdr.payA.sig'
  );
  let outboxCalls = 0;
  const repo = createRechargeRepository({
    hotV3: {
      async recharge(input: any) {
        outboxCalls++;
        return { reference: 'HOT-' + outboxCalls, agentReference: input.agentReference, status: 'SUCCESS', amount: input.amount, currency: input.currency, timestamp: new Date().toISOString() };
      },
      async accounts() {
        return [{ accountTypeId: 3, name: 'USD', balance: 25, currency: 'USD', isUtility: false, taxRule: '15% VAT' }];
      }
    } as any
  });

  await repo.saveToOfflineVault({
    id: 'VAULT-A-1',
    agentReference: 'APP-A-1',
    type: 'ZESA',
    target: '04199999991',
    amount: 15,
    currency: 'USD',
    token: '5555-6666-7777-8888-9999',
    receiptNumber: 'REC-A-1',
    status: 'SUCCESS',
    timestamp: new Date().toISOString()
  });
  await saveSavedMeters('acct:USR-A', [{ id: 'm-a', nickname: 'Alice Home', meterNumber: '04199999991', customerName: 'Alice', address: 'HRE', estRemainingKwh: 12, lifelineEligible: true }]);
  await repo.queueOutboxTransaction({ productId: 100, target: '0771000001', amount: 2, currency: 'USD', agentReference: 'OUT-A-1' });

  // 2. 401 session expiry for User A preserves acct:USR-A scope (NOT preview!) and blocks outbox replay
  await expireSession('hdr.payA.sig');
  const expired = await getSession();
  assert.equal(expired.user?.id, 'USR-A');
  assert.equal(expired.token, null);
  assert.equal(expired.tokenExpired, true);
  assert.equal(expired.mode, 'authenticated');
  assert.equal(await repo.syncOfflineOutbox(), 0);
  assert.equal(outboxCalls, 0);
  assert.equal((await repo.getOfflineVault()).length, 1);
  assert.equal((await repo.getOutboxQueue()).length, 1);

  // 3. User A signs out -> signed_out scope returns empty lists & refuses writes
  await AuthService.logout();
  assert.deepEqual(await repo.getOfflineVault(), []);
  assert.deepEqual(await repo.getSavedMeters(), []);
  assert.deepEqual(await repo.getOutboxQueue(), []);
  await assert.rejects(() => repo.queueOutboxTransaction({ productId: 100, target: '0771000001', amount: 1, currency: 'USD', agentReference: 'OUT-SIGNED-OUT' }), /Sign in required/i);

  // 4. User B signs in -> sees zero User A and zero legacy preview items
  await AuthService.saveSession(
    { id: 'USR-B', name: 'Bob', phone: '0772000002', email: 'bob@africau.edu', walletBalanceUsd: 10, walletBalanceZig: 0 },
    'hdr.payB.sig'
  );
  assert.deepEqual(await repo.getOfflineVault(), []);
  assert.deepEqual(await repo.getSavedMeters(), []);
  assert.deepEqual(await repo.getOutboxQueue(), []);
  assert.equal((await getSavedMeters('acct:USR-B')).length, 0);

  // 5. Preview mode keeps PREVIEW_USER.id isolated under 'preview' (not 'acct:USR-AU-001')
  await AuthService.preview();
  const previewVault = await repo.getOfflineVault();
  assert.equal(previewVault.some(v => v.id === 'VAULT-A-1'), false);
  assert.equal(previewVault.some(v => v.id === 'LEG-1'), true);
});

test('Low storage / corrupted primary JSON recovers from shadow backup and full-history analytics use server totals', async () => {
  await AsyncStorage.clear();
  (SecureStore as any).__reset();
  await setSession(emptySession);

  await updateLocal('@hot_resilient_test', { items: [] as string[] }, () => ({ items: ['REC-100', 'REC-101'] }));
  // Corrupt primary JSON
  await AsyncStorage.setItem('@hot_resilient_test', '{"items":["REC-100"');
  const recovered = await readLocal('@hot_resilient_test', { items: [] as string[] });
  assert.deepEqual(recovered.items, ['REC-100', 'REC-101']);

  // QuotaExceededError fails cleanly without wiping existing backup
  (globalThis as any).__FAIL_STORAGE_SET__ = true;
  try {
    await assert.rejects(
      () => updateLocal('@hot_resilient_test', { items: [] as string[] }, prev => ({ items: [...prev.items, 'REC-102'] })),
      /QuotaExceededError/
    );
  } finally {
    (globalThis as any).__FAIL_STORAGE_SET__ = false;
  }
  const intactAfterFailure = await readLocal('@hot_resilient_test', { items: [] as string[] });
  assert.deepEqual(intactAfterFailure.items, ['REC-100', 'REC-101']);

  // Authoritative server analytics across 115 historical transactions even on fresh reinstall (0 local Vault rows)
  let offlineAnalytics = false;
  const repo = createRechargeRepository({
    hotV3: {
      async analytics() {
        if (offlineAnalytics) throw new TransportError('Offline');
        return {
          transactionCount: 115,
          successCount: 115,
          totalSpentUsd: 555,
          totalSpentZig: 1500,
          zesaTotalUsd: 200,
          airtimeTotalUsd: 90,
          bundlesTotalUsd: 75,
          teloneTotal: { USD: 150, ZiG: 1000 },
          nyaradzoTotal: { USD: 40, ZiG: 500 },
          monthlySavingsLifeline: 40,
          topMeter: '04111111111'
        };
      },
      async transactions() {
        throw new Error('Should not rely on capped /transactions when /analytics succeeds');
      }
    } as any
  });

  const onlineSummary = await repo.getAnalytics();
  assert.equal(onlineSummary.isPartialOffline, false);
  assert.equal(onlineSummary.transactionCount, 115);
  assert.equal(onlineSummary.totalSpentUsd, 555);
  assert.equal(onlineSummary.topMeter, '04111111111');

  offlineAnalytics = true;
  const offlineSummary = await repo.getAnalytics();
  assert.equal(offlineSummary.isPartialOffline, true);
  assert.equal(offlineSummary.totalSpentUsd, 0);
});
