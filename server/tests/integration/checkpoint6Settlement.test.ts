import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readConfig } from '../../src/config';
import { RechargeRecoveryWorker } from '../../src/modules/recharges/recoveryWorker';
import { ProviderEventProcessor } from '../../src/modules/fiscal/providerEventProcessor';
import type { IHotV3Gateway } from '../../src/domain/repositories/IHotV3Gateway';
import type { DbProviderEvent } from '../../src/domain/entities/ledger';
import { createDatabaseService } from '../../src/services/database';
import { startTempPostgres } from '../helpers/tempPostgres';

const at = (seconds = 0) => new Date(Date.now() + seconds * 1000).toISOString();

for (const driver of ['json', 'postgres'] as const) {
  test('Checkpoint 6 [' + driver + '] settlement integrity', async t => {
    const pg = driver === 'postgres' ? await startTempPostgres('hot_checkpoint6') : null;
    if (driver === 'postgres') assert.ok(pg, 'Use disposable PostgreSQL 16');
    const dir = await mkdtemp(join(tmpdir(), 'hot-checkpoint6-'));
    const cfg = readConfig({
      NODE_ENV: 'test', STORE_DRIVER: driver, DATABASE_URL: pg?.url, LEDGER_PATH: join(dir, 'ledger.json'),
      JWT_SECRET: 'checkpoint6-local-disposable-test-secret',
      HOT_RECHARGE_API_TOKEN: 'synthetic-local-only'
    });
    const db = createDatabaseService(cfg);
    const other = createDatabaseService(cfg);
    t.after(async () => {
      await Promise.all([db.store.close(), other.store.close()]);
      await pg?.close();
      await rm(dir, { recursive: true, force: true });
    });
    const user = await db.registerUser('Test A', '0770006001', 'a6@example.invalid', '654321');
    const second = await db.registerUser('Test B', '0770006002', 'b6@example.invalid', '654321');
    await db.depositUserBalance(user.id, 4, 'USD');
    await db.depositUserBalance(second.id, 4, 'USD');
    const wallet = async (id = user.id) => (await db.getUserById(id))!.walletBalanceUsd;
    const gateway = { checkTransaction: async () => undefined } as unknown as IHotV3Gateway;
    const notify = (referenceCode: string, changes: Record<string, unknown> = {}) =>
      new ProviderEventProcessor(db, gateway, { required: true }).processWebhookPayload('ecocash', {
        referenceCode, transactionStatus: 'COMPLETED', userId: user.id, amount: 2, currency: 'USD', ...changes
      });
    const event = async (ref: string) => (await db.listProviderEventsByReference('ecocash', ref))[0];

    await t.test('FIN-004 retry cannot change beneficiary or payment identity', async () => {
      const lookup = db.getUserById.bind(db);
      db.getUserById = async () => { throw new Error('interrupted lookup'); };
      try {
        await assert.rejects(notify('IDENTITY'), /interrupted lookup/);
      } finally { db.getUserById = lookup; }
      assert.equal((await event('IDENTITY')).status, 'RETRY_PENDING');
      await assert.rejects(notify('IDENTITY', { userId: second.id }), /Conflicting/);
      assert.equal((await event('IDENTITY')).status, 'MANUAL_REVIEW');
      assert.equal((await event('IDENTITY')).userId, user.id);
      assert.equal(await wallet(second.id), 4);
      assert.equal(await wallet(), 4);

      assert.equal((await notify('PAID', { amount: 5 })).settled, true);
      for (const mutation of [{ userId: second.id }, { amount: 3 }, { currency: 'ZiG' },
        { purpose: 'recharge_settlement' }, { paymentMethod: 'OneMoney' },
        { clientCorrelator: 'another-order' }, { reservationReference: 'another-reservation' }]) {
        await assert.rejects(notify('PAID', { amount: 5, ...mutation }), /Conflicting/);
      }
      assert.equal((await notify('PAID', { amount: 5 })).duplicate, true);
      assert.equal(await wallet(), 9);
      assert.equal(await wallet(second.id), 4);
    });

    await t.test('FIN-007 conflict and lease takeover fence the original writer', async () => {
      const original: DbProviderEvent = { eventKey: 'ecocash:STALE:PAID', provider: 'ecocash',
        providerReference: 'STALE', userId: user.id, amount: 2, currency: 'USD', receivedAt: at(), outcome: 'PAID' };
      const params = { eventKey: original.eventKey, claimId: 'old', nowIso: at(),
        balanceAdjustment: { userId: user.id, currency: 'USD' as const, delta: 2, accountTypeId: 3 as const } };
      await db.claimProviderEvent(original, 'old', 1000, at(-5));
      assert.equal((await other.claimProviderEvent(original, 'new', 60000)).kind, 'claimed');
      await assert.rejects(db.completeProviderEventWithEffects(params), /claim/);
      await assert.rejects(db.markProviderEventStatus(original.eventKey, 'RETRY_PENDING', { claimId: 'old' }), /claim/);
      assert.equal((await event('STALE')).leaseOwner, 'new');
      assert.equal((await db.claimProviderEvent({ ...original, amount: 3 }, 'conflict', 60000)).kind, 'conflict');
      await assert.rejects(other.completeProviderEventWithEffects({ ...params, claimId: 'new' }), /claim/);
      assert.equal((await event('STALE')).status, 'MANUAL_REVIEW');
      assert.equal(await wallet(), 9);
    });

    await t.test('FIN-005/006 pending receipt replay, carrier outcomes and compensation ownership', async () => {
      const worker = new RechargeRecoveryWorker(db, gateway, { requiredWebhookSignature: true });
      for (const mode of ['resume', 'decline', 'late-decline', 'timeout'] as const) {
        const ref = 'RES-' + mode;
        const orderId = 'ORD-' + ref;
        await db.saveTransaction({
          id: 'TX-' + ref, userId: user.id, reference: ref, agentReference: ref, productId: 41,
          productName: 'Test', target: '04192837461', amount: 2, currency: 'USD', accountTypeId: 4,
          receiptNumber: 'R-' + ref, status: 'RESERVED', vatRate: 0, vatAmount: 0, timestamp: at()
        });
        await db.saveReservation({
          reference: ref, productId: 41, target: '04192837461', amount: 2, currency: 'USD',
          reservedAt: at(), expiresAt: at(900), status: 'RESERVED'
        });
        await db.upsertPaymentOrder({
          orderId, agentReference: orderId, userId: user.id, purpose: 'recharge_settlement',
          paymentMethod: 'EcoCash', amount: 2, currency: 'USD', accountTypeId: 3,
          rechargeReference: ref, status: 'COLLECTION_PENDING', walletDebited: false,
          walletRefunded: false, createdAt: at(), updatedAt: at()
        });
        let dispatched = 0;
        const response = { reference: 'HOT-' + ref, agentReference: ref, message: 'mock',
          amount: 2, currency: 'USD' as const, target: '04192837461', timestamp: at() };
        gateway.checkTransaction = async () => undefined;
        gateway.completeReservedRecharge = async () => {
          dispatched++;
          if (mode === 'timeout') throw new Error('lost carrier response');
          return { ...response, status: mode === 'decline' ? 'FAILED' : 'PENDING' };
        };
        const mark = db.markProviderEventStatus.bind(db);
        let interrupted = false;
        db.markProviderEventStatus = async (key, status, opts) => {
          if (mode === 'resume' && status === 'PROCESSED' && !interrupted) {
            interrupted = true;
            throw new Error('receipt write interrupted');
          }
          return mark(key, status, opts);
        };
        const callback = () => notify(mode, { clientCorrelator: orderId });
        if (mode === 'resume') await assert.rejects(callback(), /interrupted/);
        db.markProviderEventStatus = mark;
        assert.equal((await callback()).settled, false);
        assert.equal(interrupted, mode === 'resume');
        assert.equal(await wallet(), 9);
        gateway.checkTransaction = async () => ({ ...response, status: mode === 'late-decline' ? 'FAILED' : 'SUCCESS' });
        await worker.runCycle();
        await worker.runCycle();
        assert.equal(dispatched, 1);
        const failed = mode.includes('decline');
        const cases = (await db.listRecoveryExceptions()).filter(r => r.agentReference === ref && !r.resolved);
        assert.equal(cases.length, failed ? 1 : 0);
        assert.equal((await db.getTransactionByReference(ref))?.status, failed ? 'FAILED' : 'SUCCESS');
        assert.equal((await db.getPaymentOrder(orderId))?.status, failed ? 'FAILED' : 'DELIVERED');
        assert.equal(await wallet(), 9);
      }
    });
  });
}
