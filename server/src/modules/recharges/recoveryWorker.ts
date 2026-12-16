import type { IHotV3Gateway } from '../../domain/repositories/IHotV3Gateway';
import { completionReference } from '../../infrastructure/hot-v3/hotRechargeV3Adapter';
import type { DatabaseService } from '../../services/database';

export interface RecoveryCycleSummary {
  expiredReservations: number;
  settled: number;
  refunded: number;
  stillPending: number;
}

export class RechargeRecoveryWorker {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;
  private activeCycle: Promise<RecoveryCycleSummary> | null = null;

  constructor(
    private readonly database: DatabaseService,
    private readonly gateway: IHotV3Gateway,
    private readonly options: { intervalMs?: number; staleExceptionMs?: number } = {}
  ) {}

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
        .catch(() => undefined)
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
    const pendingTxs = await this.database.getTransactions(100, undefined, { status: 'PENDING' });
    const pendingOrders = await this.database.listPendingOrders(100);
    const seenAgentRefs = new Set<string>();
    const staleThresholdMs = this.options.staleExceptionMs ?? 10 * 60_000;
    const nowMs = Date.parse(nowIso);

    let settled = 0;
    let refunded = 0;
    let stillPending = 0;

    for (const tx of pendingTxs) {
      seenAgentRefs.add(tx.agentReference);
      const completion = await this.database.hasIdempotencyKey('complete:' + tx.agentReference);
      const recovered = await this.gateway.checkTransaction(completion ? completionReference(tx.agentReference) : tx.agentReference).catch(() => undefined);

      if (!recovered || recovered.status === 'PENDING') {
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

      const linkedOrder = await this.database.getPaymentOrder(tx.agentReference);
      if (finalTx?.status === 'SUCCESS') {
        settled++;
        if (linkedOrder) {
          await this.database.upsertPaymentOrder({
            ...linkedOrder,
            status: 'DELIVERED',
            updatedAt: nowIso,
            statusReason: finalTx.message
          });
        }
      } else if (finalTx?.status === 'FAILED') {
        if (linkedOrder && linkedOrder.walletDebited && !linkedOrder.walletRefunded) {
          const outcome = await this.database.refundOrderToWallet(
            linkedOrder.orderId,
            finalTx.message || 'Refunded automatically after background upstream failure check.'
          );
          if (outcome.refunded) refunded++;
        } else if (linkedOrder) {
          await this.database.upsertPaymentOrder({
            ...linkedOrder,
            status: 'FAILED',
            updatedAt: nowIso,
            statusReason: finalTx.message
          });
        }
      }
    }

    // Crash recovery for WALLET_DEBITED / FULFILLMENT_PENDING orders whose transaction row was interrupted before write
    for (const order of pendingOrders) {
      if (seenAgentRefs.has(order.agentReference)) continue;
      if (order.status !== 'WALLET_DEBITED' && order.status !== 'FULFILLMENT_PENDING') continue;
      const existingTx = await this.database.getTransactionByReference(order.agentReference);
      if (existingTx && existingTx.status === 'SUCCESS') {
        await this.database.upsertPaymentOrder({ ...order, status: 'DELIVERED', updatedAt: nowIso });
        settled++;
        continue;
      }

      const recovered = await this.gateway.checkTransaction(order.agentReference).catch(() => undefined);
      if (recovered?.status === 'SUCCESS') {
        await this.database.saveTransaction({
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
        });
        await this.database.upsertPaymentOrder({
          ...order,
          status: 'DELIVERED',
          updatedAt: nowIso,
          statusReason: recovered.message
        });
        settled++;
      } else if (recovered?.status === 'FAILED') {
        await this.database.saveTransaction({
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
        });
        if (order.walletDebited && !order.walletRefunded) {
          const outcome = await this.database.refundOrderToWallet(
            order.orderId,
            recovered.message || 'Crash recovery refund after upstream failure.'
          );
          if (outcome.refunded) refunded++;
        }
      } else {
        stillPending++;
      }
    }

    return { expiredReservations, settled, refunded, stillPending };
  }
}
