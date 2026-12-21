import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { readConfig } from '../../src/config';
import type { RechargeResponse } from '../../src/domain/entities/hotV3';
import type { IHotV3Gateway } from '../../src/domain/repositories/IHotV3Gateway';
import { RechargeRecoveryWorker } from '../../src/modules/recharges/recoveryWorker';
import { RechargeService } from '../../src/modules/recharges/service';
import { createDatabaseService } from '../../src/services/database';
import { startTempPostgres } from '../helpers/tempPostgres';

for (const driver of ['json', 'postgres'] as const) {
  test('Checkpoint 10 [' + driver + '] late success and decline survive pause, restart and competing recovery', async t => {
    const dir = await mkdtemp(join(tmpdir(), 'hot-late-result-'));
    const pg = driver === 'postgres' ? await startTempPostgres('hot_late_result') : null;
    if (driver === 'postgres') assert.ok(pg, 'Disposable PostgreSQL required');
    const config = readConfig({ NODE_ENV: 'test', STORE_DRIVER: driver, DATABASE_URL: pg?.url,
      LEDGER_PATH: join(dir, 'synthetic.json'), HOT_RECHARGE_API_TOKEN: 'synthetic-local-only',
      HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/' });
    const db = createDatabaseService(config);
    const reopened = createDatabaseService(config);
    const peer = createDatabaseService(config);
    t.after(async () => {
      await Promise.all([db.store.close(), reopened.store.close(), peer.store.close()]);
      await pg?.close();
      await rm(dir, { recursive: true, force: true });
    });

    const user = await db.registerUser('Synthetic', '0770001000', 'delayed@example.invalid', '643212');
    assert.equal(user.walletBalanceUsd, 0, 'The test wallet must start empty');
    await db.depositUserBalance(user.id, 12, 'USD');
    const references = ['C10-LATE-OK', 'C10-LATE-FAIL'];
    const sent: string[] = [];
    const outcomes = new Map<string, RechargeResponse>();
    const simulator = {
      getProducts: async () => [{ productId: 100, name: 'Test', minAmount: 1, maxAmount: 10,
        accountTypeId: 3, currency: 'USD' }],
      recharge: async ({ agentReference }: { agentReference: string }) => {
        sent.push(agentReference);
        await wait(80);
        throw Object.assign(new Error('Lost acknowledgement'), { code: 'ETIMEDOUT' });
      },
      checkTransaction: async (ref: string) => {
        await wait(30);
        return outcomes.get(ref);
      }
    } as unknown as IHotV3Gateway;
    const service = new RechargeService(db, simulator, user.id);
    const request = (agentReference: string) => ({ agentReference, amount: 2, currency: 'USD' as const,
      target: '0770001000', productId: 100, paymentMethod: 'Wallet' as const });
    for (const ref of references) {
      await assert.rejects(service.submit(request(ref)), { code: 'UPSTREAM_UNCERTAIN' });
      assert.equal((await db.getTransactionByReference(ref))?.status, 'PENDING');
    }
    assert.equal((await db.getUserById(user.id))?.walletBalanceUsd, 8);
    await db.setSystemControls({ purchasesPaused: true, pauseReason: 'Test interruption' });
    await db.store.close();
    const restarted = new RechargeService(reopened, simulator, user.id);
    const workers = [reopened, peer].map(store => new RechargeRecoveryWorker(store, simulator));
    await workers[0].runCycle();
    for (const ref of references) {
      await assert.rejects(restarted.submit(request(ref)), { status: 409 });
      outcomes.set(ref, { ...request(ref), reference: 'SIM-' + ref, message: 'Delayed result',
        status: ref.endsWith('OK') ? 'SUCCESS' : 'FAILED', timestamp: new Date().toISOString() });
    }
    await Promise.all(workers.map(worker => worker.runCycle()));
    const repeat = await workers[0].runCycle();
    assert.equal(repeat.refunded + repeat.settled + repeat.stillPending, 0);
    for (const ref of references) {
      const ok = ref.endsWith('OK');
      const order = await reopened.getPaymentOrder(ref);
      assert.equal(order?.status, ok ? 'DELIVERED' : 'REFUNDED');
      assert.equal(order?.walletRefunded, !ok);
      assert.equal((await restarted.transaction(ref)).status, ok ? 'SUCCESS' : 'FAILED');
    }
    assert.equal((await reopened.getUserById(user.id))?.walletBalanceUsd, 10);
    assert.equal((await reopened.getSystemControls()).purchasesPaused, true);
    assert.equal((await reopened.getOperationalMetrics()).unresolvedRecoveryExceptions, 0);
    assert.deepEqual(sent, references);
  });
}
