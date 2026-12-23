import assert from 'node:assert/strict';
import test from 'node:test';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HttpError, TransportError } from '../../src/core/http/apiClient';
import { createRechargeRepository } from '../../src/data/repositories/rechargeRepository';
import { nextPaymentAttempt } from '../../src/domain/services/paymentIntents';
import { classifyPurchaseOutcome } from '../../src/domain/services/purchaseOutcome';

const input = { productId: 100, target: '0770006010', amount: 2, currency: 'USD' as const };
const ok = (r: any) => ({ ...r, reference: 'SIM-' + r.agentReference, status: 'SUCCESS', timestamp: new Date().toISOString() });

test('MOB-001 different purchases, account switch, restart and status reconciliation preserve intent', async () => {
  await AsyncStorage.clear();
  let userId = 'acct1';
  let counter = 0;
  const calls: string[] = [];
  const checked: string[] = [];
  const deps = {
    uuid: () => String(++counter),
    getSession: async () => ({ user: { id: userId }, token: 'test', signedOut: false, tokenExpired: false } as any),
    hotV3: {
      async recharge(request: any) {
        calls.push(request.agentReference);
        if (calls.length === 1) throw new HttpError('Response missing', 502, null, 'UPSTREAM_UNCERTAIN');
        return ok(request);
      },
      async transaction(ref: string) {
        checked.push(ref);
        return ok({ ...input, agentReference: ref });
      }
    } as any
  };
  const first = createRechargeRepository(deps);
  await assert.rejects(first.recharge(input), /Response missing/);
  await first.recharge({ ...input, amount: 3 });
  userId = 'acct2';
  await first.recharge(input);
  userId = 'acct1';
  const resumed = createRechargeRepository(deps);
  const result = await resumed.recharge(input);
  assert.equal(result.agentReference, 'APP-1');
  assert.deepEqual(checked, ['APP-1']);
  assert.deepEqual(calls, ['APP-1', 'APP-2', 'APP-3']);
  const repeat = await resumed.recharge({ ...input, agentReference: 'EXPLICIT-NEW' });
  assert.equal(repeat.agentReference, 'EXPLICIT-NEW');
});

test('MOB-002 wait survives reopen and blocks only the deferred request', async () => {
  await AsyncStorage.clear();
  let time = 1800000000000;
  const attempts: string[] = [];
  const make = () => createRechargeRepository({
    now: () => time,
    hotV3: {
      async recharge(request: any) {
        attempts.push(request.agentReference);
        if (attempts.length === 1) throw new HttpError('Paused', 503, '120', 'PURCHASES_PAUSED');
        return ok(request);
      }
    } as any
  });
  const repo = make();
  await repo.queueOutboxTransaction({ ...input, agentReference: 'WAIT' });
  await repo.queueOutboxTransaction({ ...input, agentReference: 'OTHER' });
  await Promise.all([repo.syncOfflineOutbox(), repo.syncOfflineOutbox()]);
  time += 119999;
  assert.equal(await make().syncOfflineOutbox(), 0);
  assert.deepEqual(attempts, ['WAIT', 'OTHER']);
  time++;
  assert.equal(await make().syncOfflineOutbox(), 1);
  assert.deepEqual(attempts, ['WAIT', 'OTHER', 'WAIT']);
  assert.equal(nextPaymentAttempt(new Date(time + 60000).toUTCString(), 1, time), time + 60000);
  assert.equal(nextPaymentAttempt('invalid', 2, time, () => 0), time + 4000);
  assert.equal(nextPaymentAttempt(null, 40, time), time + 300000);
});

test('MOB-002 manual retry respects a throttle deadline and reuses its reference', async () => {
  await AsyncStorage.clear();
  let time = Date.now();
  const seen: string[] = [];
  const repo = createRechargeRepository({ now: () => time, hotV3: {
    async recharge(request: any) {
      seen.push(request.agentReference);
      if (seen.length === 1) throw new HttpError('Throttled', 429, '90');
      return ok(request);
    }
  } as any });
  await assert.rejects(repo.recharge(input), /Throttled/);
  await assert.rejects(repo.recharge(input), /wait until/);
  assert.equal(seen.length, 1);
  time += 90000;
  await repo.recharge(input);
  assert.equal(seen.length, 2);
  assert.equal(seen[0], seen[1]);
});

test('MOB-003 transport loss never implies no charge and queue checks status before retry', async () => {
  await AsyncStorage.clear();
  let sends = 0;
  const repo = createRechargeRepository({ hotV3: {
    async recharge() { sends++; throw new TransportError('Response lost'); },
    async transaction(agentReference: string) { return ok({ ...input, agentReference }); }
  } as any });
  const pending = await repo.recharge(input);
  assert.doesNotMatch(pending.message!, /not yet charged/i);
  assert.match(pending.message!, /do not pay again/i);
  assert.ok(pending.message?.includes(pending.agentReference));
  assert.equal(await repo.syncOfflineOutbox(), 1);
  assert.equal(sends, 1);
  assert.equal((await repo.getOutboxQueue()).length, 0);
  const failed = classifyPurchaseOutcome({ ...pending, status: 'FAILED', collection: { eventKey: 'pay' } });
  assert.equal(failed.doNotPayAgain, true);
  assert.match(failed.headline, /under review/i);
});
