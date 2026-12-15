import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TransportError, HttpError } from '../../src/core/http/apiClient';
import { createRechargeRepository } from '../../src/data/repositories/rechargeRepository';
import { classifyPurchaseOutcome, formatUnitsLabel } from '../../src/domain/services/purchaseOutcome';
import { buildValidatedBatchPlan, executeResumableBatch } from '../../src/domain/services/batchPlan';
import { createVerificationTracker } from '../../src/domain/services/verificationTracker';
import { debitAccount } from '../../src/domain/validation/rechargeFormModel';

const here = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(here, '../../src');

test('Offline or pending POS sale reports QUEUED_OR_UNCERTAIN and never awards commission', async () => {
  await AsyncStorage.clear();
  const repo = createRechargeRepository({
    hotV3: {
      async recharge() { throw new TransportError('No connection'); }
    } as any
  });

  const res = await repo.recharge({
    productId: 100,
    target: '0772345678',
    amount: 5,
    currency: 'USD'
  });
  const outcome = classifyPurchaseOutcome(res, 100);
  assert.equal(res.status, 'PENDING');
  assert.equal(outcome.kind, 'QUEUED_OR_UNCERTAIN');
  assert.equal(outcome.earnedCommissionUsd, 0);
  assert.equal(outcome.isDelivered, false);
});

test('Device storage failure after a successful recharge preserves confirmed result and warns instead of reporting failure', async () => {
  await AsyncStorage.clear();
  (globalThis as any).__FAIL_STORAGE_SET__ = true;
  try {
    const repo = createRechargeRepository({
      hotV3: {
        async recharge(input: any) {
          return {
            reference: 'HOT-CONFIRMED-900',
            agentReference: input.agentReference,
            productId: input.productId,
            target: input.target,
            amount: input.amount,
            currency: input.currency,
            receiptNumber: 'REC-900',
            status: 'SUCCESS',
            timestamp: new Date().toISOString()
          };
        }
      } as any
    });

    const res = await repo.recharge({
      productId: 100,
      target: '0784529134',
      amount: 5,
      currency: 'USD'
    });
    assert.equal(res.status, 'SUCCESS');
    assert.equal(res.reference, 'HOT-CONFIRMED-900');
    assert.equal(res.storageSaved, false);
    assert.match(res.storageWarning ?? '', /could not be saved|Recover/i);
  } finally {
    (globalThis as any).__FAIL_STORAGE_SET__ = false;
  }
});

test('Confirmed ZESA payment without token classifies as FULFILLMENT_PENDING and preserves zero or unavailable units', () => {
  const missingToken = classifyPurchaseOutcome({
    reference: 'HOT-ZESA-1',
    agentReference: 'APP-ZESA-1',
    status: 'SUCCESS',
    amount: 20,
    currency: 'USD',
    target: '04192837461',
    timestamp: new Date().toISOString()
  }, 41);
  assert.equal(missingToken.kind, 'FULFILLMENT_PENDING');
  assert.equal(missingToken.isDelivered, false);

  assert.equal(formatUnitsLabel(undefined), 'Unavailable');
  assert.equal(formatUnitsLabel(0), '0 kWh');
  assert.equal(formatUnitsLabel(42.3), '42.3 kWh');
});

test('Transaction status lookup distinguishes SERVER_VERIFIED, LOCAL_CACHE, and NOT_FOUND_ON_SERVER', async () => {
  await AsyncStorage.clear();
  let mode: 'online' | 'offline' | 'missing' = 'online';
  const repo = createRechargeRepository({
    hotV3: {
      async recharge(input: any) {
        return {
          reference: 'HOT-TX-77',
          agentReference: input.agentReference,
          productId: 100,
          target: input.target,
          amount: input.amount,
          currency: 'USD',
          status: 'PENDING',
          timestamp: '2026-12-15T08:00:00.000Z'
        };
      },
      async transaction(ref: string) {
        if (mode === 'offline') throw new TransportError('Offline');
        if (mode === 'missing') throw new HttpError('Transaction not found', 404, null);
        return {
          reference: 'HOT-TX-77',
          agentReference: ref,
          productId: 100,
          target: '0784529134',
          amount: 5,
          currency: 'USD',
          status: 'SUCCESS',
          timestamp: '2026-12-15T08:01:00.000Z'
        };
      }
    } as any
  });

  const created = await repo.recharge({ productId: 100, target: '0784529134', amount: 5, currency: 'USD' });

  mode = 'offline';
  const cachedAudit = await repo.auditTransactionStatus(created.agentReference);
  assert.equal(cachedAudit.verificationSource, 'LOCAL_CACHE');
  assert.equal(cachedAudit.item?.status, 'PENDING');

  mode = 'missing';
  const missingAudit = await repo.auditTransactionStatus(created.agentReference);
  assert.equal(missingAudit.verificationSource, 'NOT_FOUND_ON_SERVER');
  assert.match(missingAudit.recoveryHint ?? '', /Reference|Outbox|support/i);

  mode = 'online';
  const liveAudit = await repo.auditTransactionStatus(created.agentReference);
  assert.equal(liveAudit.verificationSource, 'SERVER_VERIFIED');
  assert.equal(liveAudit.item?.status, 'SUCCESS');
  assert.ok(liveAudit.lastVerifiedAt);
});

test('Verification tracker discards out-of-order late responses and invalidates on target or currency edits', () => {
  const tracker = createVerificationTracker();
  const req1 = tracker.begin({ productId: 41, target: '04111111111', currency: 'USD' });
  const req2 = tracker.begin({ productId: 41, target: '04122222222', currency: 'USD' });

  // Late response for meter 1 arrives after user already edited to meter 2
  assert.equal(
    tracker.accept(req1, { productId: 41, accountNumber: '04111111111', customerName: 'Old Meter', isValid: true }),
    false
  );
  assert.equal(tracker.current(), null);

  assert.equal(
    tracker.accept(req2, { productId: 41, accountNumber: '04122222222', customerName: 'Current Meter', isValid: true }),
    true
  );
  assert.equal(tracker.matches({ productId: 41, target: '04122222222', currency: 'USD' }), true);
  // Currency switch to ZiG (productId 24) invalidates match immediately
  assert.equal(tracker.matches({ productId: 24, target: '04122222222', currency: 'ZiG' }), false);
});

test('Batch plan rejects USD 5 plus blank amount and resumable batch never double-submits settled items', async () => {
  const meters = [
    { id: 'm1', nickname: 'Home', meterNumber: '04111111111', customerName: 'Alice', address: 'Harare', estRemainingKwh: 10, lifelineEligible: true },
    { id: 'm2', nickname: 'Shop', meterNumber: '04122222222', customerName: 'Bob', address: 'Mutare', estRemainingKwh: 5, lifelineEligible: false }
  ];

  // USD 5 + blank must reject cleanly instead of displaying 20, totaling 5, and submitting 15
  const invalidPlan = buildValidatedBatchPlan(meters, { m1: true, m2: true }, { m1: '5', m2: '' }, 'USD');
  assert.equal(invalidPlan.ok, false);
  assert.ok(invalidPlan.errors.m2);

  const validPlan = buildValidatedBatchPlan(meters, { m1: true, m2: true }, { m1: '5', m2: '12.50' }, 'USD');
  assert.equal(validPlan.ok, true);
  assert.equal(validPlan.totalCents, 1750);
  assert.equal(validPlan.items.length, 2);

  // Partial failure followed by retry: m1 succeeds on run 1, m2 fails on run 1 and succeeds on run 2
  const calls: string[] = [];
  let failSecondOnce = true;
  let savedBatch: any = null;

  const firstRun = await executeResumableBatch({
    plan: validPlan,
    previousBatch: savedBatch,
    persist: async (state) => { savedBatch = state; },
    checkStatus: async () => ({ verificationSource: 'NOT_FOUND_ON_SERVER', item: undefined }),
    submitItem: async (item) => {
      calls.push(`${item.meterNumber}:${item.amountCents}:${item.agentReference}`);
      if (item.meterNumber === '04122222222' && failSecondOnce) {
        failSecondOnce = false;
        throw new HttpError('Upstream temporary decline', 422, null);
      }
      return {
        reference: 'HOT-' + item.meterNumber,
        agentReference: item.agentReference,
        productId: 41,
        target: item.meterNumber,
        amount: item.amountCents / 100,
        currency: 'USD',
        token: '1111-2222-3333-4444-5555',
        kwh: 25,
        receiptNumber: 'REC-' + item.meterNumber,
        status: 'SUCCESS',
        timestamp: new Date().toISOString()
      };
    }
  });

  assert.equal(firstRun.items[0].status, 'SUCCESS');
  assert.equal(firstRun.items[1].status, 'FAILED');
  assert.equal(calls.length, 2);

  // Retry same batch: m1 MUST NOT be called again; only m2 is retried
  const secondRun = await executeResumableBatch({
    plan: validPlan,
    previousBatch: savedBatch,
    persist: async (state) => { savedBatch = state; },
    checkStatus: async () => ({ verificationSource: 'NOT_FOUND_ON_SERVER', item: undefined }),
    submitItem: async (item) => {
      calls.push(`${item.meterNumber}:${item.amountCents}:${item.agentReference}`);
      return {
        reference: 'HOT-' + item.meterNumber,
        agentReference: item.agentReference,
        productId: 41,
        target: item.meterNumber,
        amount: item.amountCents / 100,
        currency: 'USD',
        token: '6666-7777-8888-9999-0000',
        kwh: 55,
        receiptNumber: 'REC-2-' + item.meterNumber,
        status: 'SUCCESS',
        timestamp: new Date().toISOString()
      };
    }
  });

  assert.equal(secondRun.items[0].status, 'SUCCESS');
  assert.equal(secondRun.items[1].status, 'SUCCESS');
  const m1Calls = calls.filter(c => c.startsWith('04111111111:'));
  assert.equal(m1Calls.length, 1, 'already settled meter m1 must never be debited a second time');

  const acct = debitAccount({
    service: 'ZETDC Batch',
    productId: 41,
    target: '2 meters',
    amount: 17.5,
    currency: 'USD',
    paymentMethod: 'USD Utility StockAccount (#4)'
  });
  assert.equal(acct.id, 4);
});

test('Live screens and ViewModels eliminate fabricated tokens, fake 114.5 kWh, fake 19 sales, and missing paymentMethod rows', async () => {
  const agentScreen = await readFile(path.join(srcRoot, 'screens/AgentScreen.tsx'), 'utf8');
  const tokenModal = await readFile(path.join(srcRoot, 'components/zesa/TokenSuccessModal.tsx'), 'utf8');
  const vaultCard = await readFile(path.join(srcRoot, 'components/vault/VaultTokenCard.tsx'), 'utf8');
  const fiscalCard = await readFile(path.join(srcRoot, 'components/analytics/FiscalInvoiceCard.tsx'), 'utf8');
  const fleetScreen = await readFile(path.join(srcRoot, 'screens/MeterFleetScreen.tsx'), 'utf8');
  const preDebit = await readFile(path.join(srcRoot, 'components/PreDebitConfirmModal.tsx'), 'utf8');

  assert.doesNotMatch(agentScreen, /540\.25|48\.60|\|\|\s*19\b|HOT-TILL-8842/);
  assert.doesNotMatch(tokenModal, /4921-8832-1094-5531-2849|114\.5/);
  assert.doesNotMatch(vaultCard, /114\.5/);
  assert.doesNotMatch(fiscalCard, /114\.5|\*\s*0\.85|\*\s*0\.15/);
  assert.doesNotMatch(fleetScreen, /114\.5|\|\|\s*['"]20['"]/);
  assert.match(preDebit, /Payment method/i);
});
