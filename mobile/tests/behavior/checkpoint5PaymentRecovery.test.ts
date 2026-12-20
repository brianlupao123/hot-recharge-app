import assert from 'node:assert/strict';
import test from 'node:test';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HttpError } from '../../src/core/http/apiClient';
import { createRechargeRepository } from '../../src/data/repositories/rechargeRepository';
import { classifyPurchaseError, classifyPurchaseOutcome } from '../../src/domain/services/purchaseOutcome';

test('Checkpoint 5 mobile pause retry preserves exact agentReference directly and does not block outbox', async () => {
  await AsyncStorage.clear();

  // 1. Direct recharge hits 503 PURCHASES_PAUSED -> retry reuses exact same agentReference and succeeds on resume
  let paused = true;
  const directRefs: string[] = [];
  const directRepo = createRechargeRepository({
    hotV3: {
      async recharge(input: any) {
        directRefs.push(input.agentReference);
        if (paused) {
          throw new HttpError('Maintenance window', 503, null, 'PURCHASES_PAUSED');
        }
        return {
          reference: 'HOT-RESUMED-1',
          agentReference: input.agentReference,
          status: 'SUCCESS',
          productId: input.productId,
          target: input.target,
          amount: input.amount,
          currency: input.currency,
          timestamp: new Date().toISOString()
        };
      }
    } as any
  });

  await assert.rejects(
    () => directRepo.recharge({ productId: 100, target: '0772345678', amount: 5, currency: 'USD' }),
    (err: any) => err instanceof HttpError && err.status === 503 && err.code === 'PURCHASES_PAUSED'
  );
  paused = false;
  const resumed = await directRepo.recharge({ productId: 100, target: '0772345678', amount: 5, currency: 'USD' });
  assert.equal(resumed.status, 'SUCCESS');
  assert.equal(directRefs.length, 2);
  assert.equal(directRefs[1], directRefs[0], 'Retry after PURCHASES_PAUSED must keep original agentReference');

  // 2. Offline outbox: item 1 hits PURCHASES_PAUSED -> stays queued with paused=true; item 2 still reconciles cleanly!
  await AsyncStorage.clear();
  const outboxRefs: string[] = [];
  let item1Paused = true;
  const outboxRepo = createRechargeRepository({
    hotV3: {
      async recharge(input: any) {
        outboxRefs.push(input.agentReference);
        if (input.agentReference === 'Q-PAUSED-1' && item1Paused) {
          throw new HttpError('Purchases temporarily paused', 503, null, 'PURCHASES_PAUSED');
        }
        return {
          reference: 'HOT-' + input.agentReference,
          agentReference: input.agentReference,
          status: 'SUCCESS',
          productId: input.productId,
          target: input.target,
          amount: input.amount,
          currency: input.currency,
          timestamp: new Date().toISOString()
        };
      }
    } as any
  });

  await outboxRepo.queueOutboxTransaction({ productId: 100, target: '0772345678', amount: 2, currency: 'USD', agentReference: 'Q-PAUSED-1' });
  await outboxRepo.queueOutboxTransaction({ productId: 100, target: '0772345679', amount: 3, currency: 'USD', agentReference: 'Q-OK-2' });

  const firstPass = await outboxRepo.syncOfflineOutbox();
  assert.equal(firstPass, 1, 'Paused item 1 must not block unrelated item 2');
  const remaining = await outboxRepo.getOutboxQueue();
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, 'Q-PAUSED-1');
  assert.equal(remaining[0].paused, true);

  item1Paused = false;
  const secondPass = await outboxRepo.syncOfflineOutbox();
  assert.equal(secondPass, 1);
  assert.equal((await outboxRepo.getOutboxQueue()).length, 0);
  assert.deepEqual(outboxRefs, ['Q-PAUSED-1', 'Q-OK-2', 'Q-PAUSED-1']);
});

test('Checkpoint 5 mobile distinguishes all 9 customer-facing payment outcome states safely', () => {
  const paused = classifyPurchaseError({ status: 503, code: 'PURCHASES_PAUSED', message: 'Scheduled maintenance' }, 'REF-1');
  assert.equal(paused.kind, 'PAUSED');
  assert.equal(paused.safeToRetrySameReference, true);
  assert.equal(paused.doNotPayAgain, false);

  const queued = classifyPurchaseOutcome({ reference: 'REF-2', status: 'PENDING', syncStatus: 'QUEUED_OFFLINE', amount: 5, currency: 'USD' }, 100);
  assert.equal(queued.kind, 'QUEUED_OR_UNCERTAIN');
  assert.equal(queued.doNotPayAgain, true);

  const pending = classifyPurchaseOutcome({ reference: 'REF-3', status: 'PENDING', amount: 5, currency: 'USD' }, 100);
  assert.equal(pending.kind, 'QUEUED_OR_UNCERTAIN');
  assert.equal(pending.doNotPayAgain, true);

  const awaitingProvider = classifyPurchaseOutcome({ reference: 'REF-4', status: 'PENDING', orderStatus: 'COLLECTION_PENDING', amount: 5, currency: 'USD' }, 100);
  assert.equal(awaitingProvider.kind, 'AWAITING_PROVIDER');
  assert.equal(awaitingProvider.doNotPayAgain, true);

  const delivered = classifyPurchaseOutcome({ reference: 'REF-5', status: 'SUCCESS', amount: 5, currency: 'USD', productId: 100 }, 100);
  assert.equal(delivered.kind, 'DELIVERED');
  assert.equal(delivered.isDelivered, true);
  assert.equal(delivered.doNotPayAgain, false);

  const failed = classifyPurchaseOutcome({ reference: 'REF-6', status: 'FAILED', message: 'Subscriber invalid', amount: 5, currency: 'USD' }, 100);
  assert.equal(failed.kind, 'DECLINED');
  assert.equal(failed.isDelivered, false);

  const refundPending = classifyPurchaseOutcome({ reference: 'REF-7', status: 'FAILED', orderStatus: 'REFUND_PENDING', amount: 5, currency: 'USD' }, 100);
  assert.equal(refundPending.kind, 'REFUND_PENDING');
  assert.equal(refundPending.doNotPayAgain, true);

  const refunded = classifyPurchaseOutcome({ reference: 'REF-8', status: 'FAILED', orderStatus: 'REFUNDED', walletRefunded: true, amount: 5, currency: 'USD' }, 100);
  assert.equal(refunded.kind, 'REFUNDED');
  assert.equal(refunded.doNotPayAgain, false);

  const storageFailed = classifyPurchaseOutcome(
    {
      reference: 'REF-9',
      status: 'SUCCESS',
      amount: 5,
      currency: 'USD',
      productId: 100,
      storageSaved: false,
      storageWarning: 'Confirmed on server; do NOT pay again.'
    },
    100
  );
  assert.equal(storageFailed.kind, 'DELIVERED');
  assert.equal(storageFailed.receiptStorageFailed, true);
  assert.equal(storageFailed.doNotPayAgain, true);
});
