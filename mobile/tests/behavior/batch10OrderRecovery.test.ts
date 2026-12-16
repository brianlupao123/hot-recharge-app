import assert from 'node:assert/strict';
import test from 'node:test';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HttpError, TransportError } from '../../src/core/http/apiClient';
import { createRechargeRepository } from '../../src/data/repositories/rechargeRepository';

test('ZimSwitch Card maps cleanly to Card rail and attaches idempotency key', async () => {
  await AsyncStorage.clear();
  let captured: any = null;
  const repo = createRechargeRepository({
    hotV3: {
      async payment(payload: any) {
        captured = payload;
        return { success: true, status: 'PENDING', paymentReference: 'PAY-1' };
      }
    } as any
  });

  await repo.initiateMobilePayment({
    method: 'ZimSwitch Card',
    phone: '0784529134',
    amount: 15,
    currency: 'USD',
    rechargeReference: 'RES-ZIM-1'
  });
  assert.equal(captured.paymentMethod, 'Card');
  assert.equal(captured.idempotencyKey, 'SET-RES-ZIM-1');
});

test('Pending agentReference stays stable across dropped recharge retry and HTTP 409 reconciles without blocking outbox', async () => {
  await AsyncStorage.clear();
  const seenRefs: string[] = [];
  let attempt = 0;

  const repo = createRechargeRepository({
    hotV3: {
      async recharge(input: any) {
        seenRefs.push(input.agentReference);
        attempt++;
        if (attempt === 1) throw new TransportError('Connection lost mid-flight');
        return {
          reference: 'HOT-REC-777',
          agentReference: input.agentReference,
          status: 'SUCCESS',
          timestamp: new Date().toISOString(),
          amount: input.amount,
          currency: input.currency
        };
      }
    } as any
  });

  // 1. First offline attempt queues with generated reference
  const queued = await repo.recharge({ productId: 100, target: '0772345678', amount: 5, currency: 'USD' });
  assert.equal(queued.status, 'PENDING');
  assert.equal(seenRefs.length, 1);

  // 2. Outbox contains the same reference and retries cleanly without changing ID
  const syncedCount = await repo.syncOfflineOutbox();
  assert.equal(syncedCount, 1);
  assert.equal(seenRefs[1], seenRefs[0]);

  // 3. Outbox HTTP 409 conflict on item 1 reconciles via transaction lookup without blocking item 2
  await repo.queueOutboxTransaction({ productId: 100, target: '0772345678', amount: 5, currency: 'USD', agentReference: 'REF-409-FIRST' });
  await repo.queueOutboxTransaction({ productId: 100, target: '0772345679', amount: 3, currency: 'USD', agentReference: 'REF-OK-SECOND' });

  const outboxRepo = createRechargeRepository({
    hotV3: {
      async recharge(input: any) {
        if (input.agentReference === 'REF-409-FIRST') {
          throw new HttpError('Agent reference already exists', 409, null);
        }
        return {
          reference: 'HOT-OK-2',
          agentReference: input.agentReference,
          status: 'SUCCESS',
          timestamp: new Date().toISOString(),
          amount: input.amount,
          currency: input.currency
        };
      },
      async transaction(ref: string) {
        return {
          reference: 'HOT-RECOVERED-1',
          agentReference: ref,
          status: 'SUCCESS',
          timestamp: new Date().toISOString(),
          productId: 100,
          target: '0772345678',
          amount: 5,
          currency: 'USD'
        };
      }
    } as any
  });

  const batchSynced = await outboxRepo.syncOfflineOutbox();
  assert.equal(batchSynced, 2);
  assert.equal((await outboxRepo.getOutboxQueue()).length, 0);
});
