import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readConfig } from '../../src/config';
import { RechargeRecoveryWorker } from '../../src/modules/recharges/recoveryWorker';
import { AtomicJsonLedgerStore } from '../../src/infrastructure/persistence/atomicJsonLedgerStore';
import { ledgerSeed } from '../../src/infrastructure/persistence/ledgerSeed';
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

    await t.test('Two PAID references for one deposit can credit only once', async () => {
      const orderId = 'C6-DEPOSIT';
      await db.upsertPaymentOrder({
        orderId, agentReference: orderId, userId: user.id, purpose: 'deposit',
        paymentMethod: 'EcoCash', amount: 2, currency: 'USD', accountTypeId: 3,
        status: 'COLLECTION_PENDING', walletDebited: false, walletRefunded: false,
        createdAt: at(), updatedAt: at()
      });
      const before = await wallet();
      const refs = ['PAY-A', 'PAY-B'];
      const results = await Promise.all(refs.map(ref => notify(ref, { clientCorrelator: orderId })));
      assert.equal(results.filter(r => r.settled).length, 1);
      assert.deepEqual((await Promise.all(refs.map(event))).map(e => e.status).sort(), ['MANUAL_REVIEW', 'PROCESSED']);
      assert.equal((await db.getPaymentOrder(orderId))?.status, 'DELIVERED');
      assert.equal(await wallet(), before + 2);
      assert.equal((await db.listRecoveryExceptions()).filter(r => r.orderId === orderId && !r.resolved).length, 1);
    });

    await t.test('Carrier success after a recorded refund creates a single durable reconciliation case', async () => {
      const orderId = 'C6-REFUNDED';
      await db.upsertPaymentOrder({
        orderId, agentReference: orderId, userId: user.id, purpose: 'recharge',
        paymentMethod: 'Wallet', amount: 2, currency: 'USD', accountTypeId: 3,
        status: 'REFUNDED', walletDebited: true, walletRefunded: true, createdAt: at(), updatedAt: at()
      });
      const before = await wallet();
      for (const handle of [db, other]) {
        const result = await handle.finalizeOrderRecovery({
          orderId, agentReference: orderId, outcome: 'SUCCESS', nowIso: at()
        });
        assert.equal(result.alreadyFinalized, true);
        assert.equal(result.settled, false);
      }
      assert.equal((await db.getPaymentOrder(orderId))?.status, 'REFUNDED');
      assert.equal(await wallet(), before);
      assert.equal((await other.listRecoveryExceptions()).filter(r => r.orderId === orderId && !r.resolved).length, 1);
    });

    await t.test('FIN-008 a fixed cap advances across restart with unresolved earlier items', async () => {
      for (let i = 1; i <= 3; i++) {
        const ref = 'FAIR-' + i;
        const stamp = at(-50 + i);
        await db.saveTransaction({
          id: 'TX-' + ref, userId: user.id, reference: ref, agentReference: ref, productId: 100,
          productName: 'Test', target: '0770006001', amount: 1, currency: 'USD', accountTypeId: 3,
          receiptNumber: 'R-' + ref, status: 'PENDING', vatRate: 0, vatAmount: 0, timestamp: stamp
        });
        await db.upsertPaymentOrder({
          orderId: 'ORDER-' + i, agentReference: 'ONLY-' + i, userId: user.id, purpose: 'recharge',
          paymentMethod: 'Wallet', amount: 1, currency: 'USD', accountTypeId: 3,
          status: 'FULFILLMENT_PENDING', walletDebited: true, walletRefunded: false,
          createdAt: stamp, updatedAt: stamp
        });
        await db.recordProviderEvent({
          eventKey: 'ecocash:' + ref + ':PAID', providerReference: ref, provider: 'ecocash',
          status: 'RECEIVED', userId: second.id, amount: 1, currency: 'USD',
          receivedAt: stamp, updatedAt: stamp, outcome: 'PAID'
        });
      }
      const calls: string[] = [];
      gateway.checkTransaction = async ref => {
        calls.push(ref);
        if (!ref.endsWith('-3')) return undefined;
        return { reference: ref, agentReference: ref, currency: 'USD', amount: 1, target: '0770006001',
          status: 'SUCCESS', timestamp: at(), message: 'delivered' };
      };
      const opts = { maxItemsPerCycle: 2, pageSize: 2, requiredWebhookSignature: true };
      await new RechargeRecoveryWorker(db, gateway, opts).runCycle();
      assert.equal(calls.includes('FAIR-3'), false);
      assert.equal(calls.includes('ONLY-3'), false);
      assert.equal((await event('FAIR-3')).status, 'RECEIVED');
      const restarted = createDatabaseService(cfg);
      try {
        await new RechargeRecoveryWorker(restarted, gateway, opts).runCycle();
      } finally { await restarted.store.close(); }
      assert.equal((await db.getTransactionByReference('FAIR-3'))?.status, 'SUCCESS');
      assert.equal((await db.getPaymentOrder('ONLY-3'))?.status, 'DELIVERED');
      assert.equal((await event('FAIR-3')).status, 'PROCESSED');
      assert.equal(await wallet(second.id), 7);
    });

    await t.test('FIN-008 all three queues advance beyond 500 equally dated items without increasing the cap', async () => {
      const stamp = at(-5000);
      const ref = (i: number) => 'BULK-' + String(i).padStart(3, '0');
      let store = db.store;
      if (pg) {
        const { Client } = require('pg');
        const sql = new Client({ connectionString: pg.url });
        await sql.connect();
        try {
          await sql.query(`CREATE TEMP TABLE fixture AS
            SELECT 'BULK-' || lpad(i::text, 3, '0') AS ref, $1::timestamptz AS stamp FROM generate_series(1, 501) i`, [stamp]);
          await sql.query(`
            INSERT INTO hot_ledger.transactions
              (id, reference, agent_reference, product_id, timestamp, amount_cents, currency, account_type_id, status, vat_rate, vat_cents, data)
            SELECT ref,ref,ref,100,stamp,100,'USD',3,'PENDING',0.15,13,
              jsonb_build_object('id',ref,'agentReference',ref,'timestamp',stamp,'status','PENDING') FROM fixture;
            INSERT INTO hot_ledger.payment_orders
              (order_id, agent_reference, purpose, payment_method, amount_cents, currency, account_type_id, status, created_at, data)
            SELECT ref,ref,'recharge','Wallet',100,'USD',3,'FULFILLMENT_PENDING',stamp,
              jsonb_build_object('orderId',ref,'createdAt',stamp,'status','FULFILLMENT_PENDING') FROM fixture;
            INSERT INTO hot_ledger.provider_events
              (event_key, provider, provider_reference, received_at, updated_at, outcome, status, data)
            SELECT ref,'ecocash',ref,stamp,stamp,'PAID','RECEIVED',
              jsonb_build_object('eventKey',ref,'providerReference',ref,'receivedAt',stamp) FROM fixture;
          `);
        } finally { await sql.end(); }
      } else {
        const seed = ledgerSeed(false);
        seed.transactions = [];
        seed.paymentOrders = {};
        seed.providerEvents = {};
        for (let i = 1; i <= 501; i++) {
          const key = ref(i);
          seed.transactions.push({
            id: key, reference: key, agentReference: key, productId: 100, productName: 'Bulk', target: '0770006010',
            currency: 'USD', amount: 1, receiptNumber: key, vatRate: 0.15, vatAmount: 0.13, timestamp: stamp, status: 'PENDING'
          });
          seed.paymentOrders[key] = { orderId: key, agentReference: key, purpose: 'recharge', paymentMethod: 'Wallet',
            amount: 1, currency: 'USD', accountTypeId: 3, status: 'FULFILLMENT_PENDING',
            walletDebited: true, walletRefunded: false, createdAt: stamp, updatedAt: stamp };
          seed.providerEvents[key] = { eventKey: key, provider: 'ecocash', providerReference: key,
            receivedAt: stamp, updatedAt: stamp, outcome: 'PAID', status: 'RECEIVED' };
        }
        store = new AtomicJsonLedgerStore(join(dir, 'bulk.json'), () => seed);
      }
      const head = await store.takeRecoveryBatch(at(), 500);
      const tail = await store.takeRecoveryBatch(at(), 500);
      assert.deepEqual([head.transactions.length, head.orders.length, head.events.length], [500, 500, 500]);
      assert.equal(tail.transactions[0].id, ref(501));
      assert.equal(tail.orders[0].orderId, ref(501));
      assert.equal(tail.events[0].eventKey, ref(501));
      if (!pg) await store.close();
    });
  });
}
