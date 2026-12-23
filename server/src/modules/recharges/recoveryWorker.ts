import type { Config } from '../../config';
import type { DbTransaction } from '../../domain/entities/ledger';
import type { IHotV3Gateway } from '../../domain/repositories/IHotV3Gateway';
import { completionReference } from '../../infrastructure/hot-v3/hotRechargeV3Adapter';
import type { DatabaseService } from '../../services/database';
import { ProviderEventProcessor } from '../fiscal/providerEventProcessor';

export interface RecoveryCycleSummary {
  expiredReservations: number;
  settled: number;
  refunded: number;
  stillPending: number;
  eventsRecovered: number;
}

export class RechargeRecoveryWorker {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;
  private activeCycle: Promise<RecoveryCycleSummary> | null = null;
  private readonly eventProcessor: ProviderEventProcessor;

  constructor(
    private readonly database: DatabaseService,
    private readonly gateway: IHotV3Gateway,
    private readonly options: {
      intervalMs?: number;
      staleExceptionMs?: number;
      dispatchLeaseMs?: number;
      pageSize?: number;
      maxItemsPerCycle?: number;
      config?: Config;
      requiredWebhookSignature?: boolean;
      instanceId?: string;
    } = {}
  ) {
    this.eventProcessor = new ProviderEventProcessor(database, gateway, {
      config: options.config,
      required: options.requiredWebhookSignature,
      instanceId: options.instanceId
    });
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.scheduleNext();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.activeCycle) {
      await this.activeCycle.catch(() => undefined);
    }
  }

  private scheduleNext(): void {
    if (this.stopped) return;
    const base = this.options.intervalMs ?? 30_000;
    const jitter = Math.round(Math.random() * 5_000);
    this.timer = setTimeout(() => {
      void this.runCycle()
        .catch(() => console.error('[Recovery] Cycle failed. Inspect the ledger and worker health.'))
        .finally(() => this.scheduleNext());
    }, base + jitter);
    this.timer.unref?.();
  }

  runCycle(nowIso = new Date().toISOString()): Promise<RecoveryCycleSummary> {
    if (this.activeCycle) return this.activeCycle;
    const cycle = this.executeCycle(nowIso).finally(() => {
      if (this.activeCycle === cycle) this.activeCycle = null;
    });
    this.activeCycle = cycle;
    return cycle;
  }

  private async executeCycle(nowIso: string): Promise<RecoveryCycleSummary> {
    const expiredReservations = await this.database.expireStaleReservations(nowIso);
    // Each queue has its own durable keyset cursor. Freeze the scan horizon
    // until wraparound so a stream of new orders cannot starve older retries.
    const maxItems = Math.max(1, Math.min(5000, Math.trunc(this.options.maxItemsPerCycle ?? 500)));
    const { transactions: pendingTxs, orders: pendingOrders, events: recoverableEvents } =
      await this.database.store.takeRecoveryBatch(nowIso, maxItems);
    const seenAgentRefs = new Set<string>();
    const staleThresholdMs = this.options.staleExceptionMs ?? 10 * 60_000;
    const dispatchLeaseMs = this.options.dispatchLeaseMs ?? 2 * 60_000;
    const nowMs = Date.parse(nowIso);

    let settled = 0;
    let refunded = 0;
    let stillPending = 0;
    let eventsRecovered = 0;

    for (const tx of pendingTxs) {
      try {
        seenAgentRefs.add(tx.agentReference);
        const completion = await this.database.hasIdempotencyKey('complete:' + tx.agentReference);
        const recovered = await this.gateway.checkTransaction(completion ? completionReference(tx.agentReference) : tx.agentReference).catch(() => undefined);

        if (!recovered || (recovered.status !== 'SUCCESS' && recovered.status !== 'FAILED')) {
          stillPending++;
          if (nowMs - Date.parse(tx.timestamp) >= staleThresholdMs) {
            await this.database.recordRecoveryException({
              id: `EXC-TIMEOUT-${tx.agentReference}`,
              agentReference: tx.agentReference,
              userId: tx.userId,
              category: 'UPSTREAM_TIMEOUT_PENDING',
              amount: tx.amount,
              currency: tx.currency,
              resolved: false,
              createdAt: nowIso,
              detail: `Transaction ${tx.agentReference} remains unconfirmed upstream beyond reconciliation window.`
            });
          }
          continue;
        }

        const linkedOrder = await this.database.getPaymentOrder(tx.agentReference);
        const resolvedTx: DbTransaction = {
          ...tx,
          reference: recovered.reference || tx.reference,
          status: recovered.status,
          message: recovered.message,
          receiptNumber: recovered.receiptNumber || tx.receiptNumber,
          token: recovered.token || tx.token,
          pin: recovered.pin || tx.pin,
          pinSerial: recovered.pinSerial || tx.pinSerial,
          kwh: recovered.kwh ?? tx.kwh
        };

        if (linkedOrder) {
          const outcome = await this.database.finalizeOrderRecovery({
            orderId: linkedOrder.orderId,
            agentReference: tx.agentReference,
            outcome: recovered.status === 'SUCCESS' ? 'SUCCESS' : 'FAILED',
            nowIso,
            transaction: resolvedTx,
            reason: recovered.message || (recovered.status === 'FAILED' ? 'Refunded automatically after background upstream failure check.' : undefined),
            idempotencyKey: completion ? 'complete:' + tx.agentReference : 'recharge:' + tx.agentReference,
            idempotencyOwner: tx.userId
          });
          if (outcome.settled) settled++;
          if (outcome.refunded) refunded++;
          continue;
        }

        const finalTx = await this.database.reconcilePendingTransaction(
          tx.agentReference,
          current => ({
            ...current,
            reference: recovered.reference || current.reference,
            status: recovered.status,
            message: recovered.message,
            receiptNumber: recovered.receiptNumber || current.receiptNumber,
            token: recovered.token || current.token,
            pin: recovered.pin || current.pin,
            pinSerial: recovered.pinSerial || current.pinSerial,
            kwh: recovered.kwh ?? current.kwh
          }),
          {
            completionKey: completion ? 'complete:' + tx.agentReference : undefined,
            fallbackKey: 'recharge:' + tx.agentReference
          }
        );
        if (finalTx?.status === 'SUCCESS') settled++;
      } catch {
        stillPending++;
        await this.database.recordRecoveryException({
          id: 'EXC-RECOVERY-TX-' + tx.agentReference,
          category: 'PROVIDER_EVENT_RECOVERY_FAILED', resolved: false, createdAt: nowIso,
          userId: tx.userId, agentReference: tx.agentReference,
          amount: tx.amount, currency: tx.currency,
          detail: 'Unable to reconcile this transaction. Verify the upstream result before taking further action.'
        });
      }
    }

    // Crash recovery for WALLET_DEBITED / FULFILLMENT_PENDING orders whose transaction row was interrupted before write
    for (const order of pendingOrders) {
      try {
        if (seenAgentRefs.has(order.agentReference)) continue;
        if (order.status !== 'WALLET_DEBITED' && order.status !== 'FULFILLMENT_PENDING') continue;
        const existingTx = await this.database.getTransactionByReference(order.agentReference);
        // The transaction queue owns confirmation even if this order was selected
        // on a different cursor. Never refund a transaction that is still pending.
        if (existingTx?.status === 'PENDING') continue;
        if (existingTx && existingTx.status === 'SUCCESS') {
          const res = await this.database.finalizeOrderRecovery({
            orderId: order.orderId,
            agentReference: order.agentReference,
            outcome: 'SUCCESS',
            nowIso,
            reason: existingTx.message
          });
          if (res.settled) settled++;
          continue;
        }

        const recovered = await this.gateway.checkTransaction(order.agentReference).catch(() => undefined);
        if (recovered?.status === 'SUCCESS') {
          const tx: DbTransaction = {
            id: 'TXN-' + order.agentReference,
            userId: order.userId,
            reference: recovered.reference || order.agentReference,
            agentReference: order.agentReference,
            productId: order.productId ?? 100,
            productName: 'Recovered Order #' + (order.productId ?? 100),
            target: order.target ?? '',
            amount: order.amount,
            currency: order.currency,
            accountTypeId: order.accountTypeId,
            receiptNumber: recovered.receiptNumber || recovered.reference || order.agentReference,
            status: 'SUCCESS',
            vatRate: 0,
            vatAmount: 0,
            message: recovered.message,
            timestamp: recovered.timestamp || order.createdAt,
            token: recovered.token,
            pin: recovered.pin,
            pinSerial: recovered.pinSerial,
            kwh: recovered.kwh,
            paymentRail: order.paymentMethod
          };
          const res = await this.database.finalizeOrderRecovery({
            orderId: order.orderId,
            agentReference: order.agentReference,
            outcome: 'SUCCESS',
            nowIso,
            transaction: tx,
            reason: recovered.message,
            idempotencyKey: 'recharge:' + order.agentReference,
            idempotencyOwner: order.userId,
            idempotencyResponse: { success: true, recharge: tx }
          });
          if (res.settled) settled++;
        } else if (recovered?.status === 'FAILED') {
          const tx: DbTransaction = {
            id: 'TXN-' + order.agentReference,
            userId: order.userId,
            reference: recovered.reference || order.agentReference,
            agentReference: order.agentReference,
            productId: order.productId ?? 100,
            productName: 'Recovered Order #' + (order.productId ?? 100),
            target: order.target ?? '',
            amount: order.amount,
            currency: order.currency,
            accountTypeId: order.accountTypeId,
            receiptNumber: order.agentReference,
            status: 'FAILED',
            vatRate: 0,
            vatAmount: 0,
            message: recovered.message,
            timestamp: nowIso,
            paymentRail: order.paymentMethod
          };
          const res = await this.database.finalizeOrderRecovery({
            orderId: order.orderId,
            agentReference: order.agentReference,
            outcome: 'FAILED',
            nowIso,
            transaction: tx,
            reason: recovered.message || 'Crash recovery refund after upstream failure.',
            idempotencyKey: 'recharge:' + order.agentReference,
            idempotencyOwner: order.userId,
            idempotencyResponse: { success: false, recharge: tx }
          });
          if (res.refunded) refunded++;
        } else if (order.status === 'WALLET_DEBITED' && nowMs - Date.parse(order.updatedAt) >= dispatchLeaseMs) {
          // Order never transitioned to FULFILLMENT_PENDING (crash occurred between local debit commit and dispatch arming).
          const tx: DbTransaction = {
            id: 'TXN-' + order.agentReference,
            userId: order.userId,
            reference: order.agentReference,
            agentReference: order.agentReference,
            productId: order.productId ?? 100,
            productName: 'Recovered Order #' + (order.productId ?? 100),
            target: order.target ?? '',
            amount: order.amount,
            currency: order.currency,
            accountTypeId: order.accountTypeId,
            receiptNumber: order.agentReference,
            status: 'FAILED',
            vatRate: 0,
            vatAmount: 0,
            message: 'Refunded automatically: gateway restarted before upstream dispatch began.',
            timestamp: nowIso,
            paymentRail: order.paymentMethod
          };
          const res = await this.database.finalizeOrderRecovery({
            orderId: order.orderId,
            agentReference: order.agentReference,
            outcome: 'PRE_DISPATCH_REFUND',
            nowIso,
            transaction: tx,
            reason: 'Refunded automatically: order remained WALLET_DEBITED past dispatch lease with no upstream record.',
            idempotencyKey: 'recharge:' + order.agentReference,
            idempotencyOwner: order.userId,
            idempotencyResponse: { success: false, recharge: tx },
            refundExceptionCategory: 'PRE_DISPATCH_CRASH_REFUND'
          });
          if (res.refunded) refunded++;
          else stillPending++;
        } else {
          stillPending++;
          if (order.status === 'FULFILLMENT_PENDING' && nowMs - Date.parse(order.createdAt) >= staleThresholdMs) {
            await this.database.recordRecoveryException({
              id: `EXC-TIMEOUT-${order.agentReference}`,
              orderId: order.orderId,
              agentReference: order.agentReference,
              userId: order.userId,
              category: 'UPSTREAM_TIMEOUT_PENDING',
              amount: order.amount,
              currency: order.currency,
              resolved: false,
              createdAt: nowIso,
              detail: `Order ${order.agentReference} remains FULFILLMENT_PENDING beyond reconciliation window.`
            });
          }
        }
      } catch {
        stillPending++;
        await this.database.recordRecoveryException({
          id: 'EXC-RECOVERY-ORDER-' + order.agentReference,
          category: 'PROVIDER_EVENT_RECOVERY_FAILED', resolved: false, createdAt: nowIso,
          userId: order.userId, agentReference: order.agentReference,
          amount: order.amount, currency: order.currency,
          detail: 'Unable to reconcile this order. Verify the upstream result before taking further action.'
        });
      }
    }

    // Recover durable provider callbacks stuck in RECEIVED / RETRY_PENDING / expired PROCESSING leases
    // A suspended merchant integration must not redispatch via the background worker.
    for (const evt of this.options.config?.restricted ? [] : recoverableEvents) {
      try {
        const applied = await this.eventProcessor.recoverEvent(evt, nowIso);
        if (applied) eventsRecovered++;
      } catch {
        stillPending++;
      }
    }

    return { expiredReservations, settled, refunded, stillPending, eventsRecovered };
  }
}
