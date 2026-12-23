import { randomUUID } from 'node:crypto';
import type { Config } from '../../config';
import type { DbProviderEvent } from '../../domain/entities/ledger';
import type { IHotV3Gateway } from '../../domain/repositories/IHotV3Gateway';
import { OrderSettlementConflict } from '../../domain/services/providerEventGuard';
import { Money } from '../../domain/value-objects/Money';
import { HttpError } from '../../middleware/errorHandler';
import type { DatabaseService } from '../../services/database';
import { RechargeService } from '../recharges/service';

export interface ProviderEventProcessResult {
  httpStatus: number;
  duplicate: boolean;
  settled: boolean;
  responseCode: '00' | '01';
  message: string;
}

export class ProviderEventProcessor {
  private readonly instanceId: string;

  constructor(
    private readonly database: DatabaseService,
    private readonly liveGateway: IHotV3Gateway,
    private readonly options: { required?: boolean; config?: Config; instanceId?: string } = {}
  ) {
    this.instanceId = options.instanceId ?? 'GW-' + randomUUID().slice(0, 8);
  }

  private get required(): boolean {
    if (this.options.required !== undefined) return this.options.required;
    const mode = (this.liveGateway as Partial<{ getAuthStatus(): { mode?: string } }>).getAuthStatus?.().mode;
    return Boolean(this.options.config?.production || mode === 'LIVE_HOT_V3');
  }

  async processWebhookPayload(
    provider: 'ecocash' | 'onemoney',
    body: Record<string, any>,
    options: { nowIso?: string; leaseMs?: number; fromRecovery?: boolean } = {}
  ): Promise<ProviderEventProcessResult> {
    const eco = provider === 'ecocash';
    const rawStatus = String((eco ? body.transactionStatus : body.status) ?? '').toUpperCase();
    const paid = eco ? ['COMPLETED', 'PAID'].includes(rawStatus) : ['SUCCESS', '00'].includes(rawStatus);
    const isPendingStatus = ['PENDING', 'INITIATED', 'PROCESSING'].includes(rawStatus);
    const paymentRef = eco ? body.referenceCode : body.reference;
    const related = eco ? body.clientCorrelator : body.agentReference;
    const nowIso = options.nowIso ?? new Date().toISOString();
    const leaseMs = options.leaseMs ?? 30_000;

    if (typeof paymentRef !== 'string' || !paymentRef.trim() || paymentRef.length > 128) {
      throw new HttpError(400, 'Payment reference is required.');
    }
    const cleanRef = paymentRef.trim();

    let amount: number | undefined;
    let currency: 'USD' | 'ZiG' | undefined;
    if (paid) {
      amount = Number(body.amount);
      currency = (body.currency === 'ZWG' ? 'ZiG' : body.currency) as 'USD' | 'ZiG';
      try {
        Money.recharge(amount, currency);
      } catch {
        throw new HttpError(400, 'Invalid payment amount or currency.');
      }
    } else if (body.amount !== undefined && Number.isFinite(Number(body.amount))) {
      amount = Number(body.amount);
      if (body.currency === 'USD' || body.currency === 'ZiG' || body.currency === 'ZWG') {
        currency = body.currency === 'ZWG' ? 'ZiG' : body.currency;
      }
    }

    await this.database.expireStaleReservations(nowIso);

    const outcomeLabel = paid ? 'PAID' : isPendingStatus ? 'PENDING' : rawStatus || 'FAILED';
    const eventKey = `${provider}:${cleanRef}:${outcomeLabel}`;
    const eventRecord: DbProviderEvent = {
      eventKey,
      provider,
      providerReference: cleanRef,
      orderId: typeof related === 'string' && related ? related : undefined,
      userId: typeof body.userId === 'string' && body.userId ? body.userId : undefined,
      amount,
      currency,
      receivedAt: nowIso,
      updatedAt: nowIso,
      outcome: outcomeLabel,
      payloadSummary: {
        rawStatus,
        ...Object.fromEntries(['paymentMethod', 'purpose', 'reservationReference']
          .filter(key => typeof body[key] === 'string').map(key => [key, body[key]])),
        ...(amount !== undefined ? { amount } : {}),
        ...(currency ? { currency } : {}),
        ...(typeof related === 'string' && related ? { related } : {}),
        ...(typeof body.userId === 'string' && body.userId ? { userId: body.userId } : {})
      }
    };

    // A fresh token fences abandoned attempts even on the same server.
    const claimId = this.instanceId + ':' + randomUUID();
    const claim = await this.database.claimProviderEvent(eventRecord, claimId, leaseMs, nowIso);
    if (claim.kind === 'already_processed') {
      return {
        httpStatus: 200,
        duplicate: true,
        settled: false,
        responseCode: '00',
        message: 'Duplicate callback acknowledged.'
      };
    }
    if (claim.kind === 'in_progress') {
      for (let i = 0; i < 3; i++) {
        await new Promise(r => setTimeout(r, 25));
        const rows = await this.database.listProviderEventsByReference(provider, cleanRef);
        if (rows.find(r => r.eventKey === eventKey)?.status === 'PROCESSED') {
          return {
            httpStatus: 200,
            duplicate: true,
            settled: false,
            responseCode: '00',
            message: 'Duplicate callback acknowledged.'
          };
        }
      }
      return {
        httpStatus: 503,
        duplicate: false,
        settled: false,
        responseCode: '01',
        message: 'Callback processing in progress; retry shortly.'
      };
    }
    if (claim.kind === 'conflict') {
      await this.database.recordRecoveryException({
        id: `EXC-CONFLICT-EVT-${provider}-${cleanRef}`,
        orderId: typeof related === 'string' ? related : undefined,
        agentReference: typeof related === 'string' ? related : undefined,
        userId: typeof body.userId === 'string' ? body.userId : undefined,
        category: 'CONFLICTING_PROVIDER_CALLBACK',
        amount: amount ?? 0,
        currency: currency ?? 'USD',
        resolved: false,
        createdAt: nowIso,
        detail: claim.reason
      });
      throw new HttpError(400, claim.reason);
    }
    if (claim.kind === 'terminal_rejected') {
      throw new HttpError(409, 'Provider callback previously routed for manual review.');
    }

    try {
      if (isPendingStatus) {
        await this.database.markProviderEventStatus(eventKey, 'PROCESSED', {
          claimId, nowIso,
          purpose: 'status_update',
          lastError: null
        });
        return {
          httpStatus: 200,
          duplicate: false,
          settled: false,
          responseCode: '01',
          message: 'Pending provider status recorded.'
        };
      }

      if (!paid) {
        const priorEvents = await this.database.listProviderEventsByReference(provider, cleanRef);
        const alreadyPaid = priorEvents.some(e => e.outcome === 'PAID' && e.status === 'PROCESSED');
        const [tx, order] =
          typeof related === 'string' && related
            ? await Promise.all([
                this.database.getTransactionByReference(related),
                this.database.getPaymentOrder(related)
              ])
            : [undefined, undefined];

        if (alreadyPaid || tx?.status === 'SUCCESS' || order?.status === 'DELIVERED' || order?.status === 'REFUNDED') {
          await this.database.recordRecoveryException({
            id: `EXC-CONFLICT-${provider}-${cleanRef}`,
            orderId: order?.orderId,
            agentReference: tx?.agentReference ?? order?.agentReference,
            userId: tx?.userId ?? order?.userId,
            category: 'CONFLICTING_PROVIDER_CALLBACK',
            amount: amount ?? order?.amount ?? tx?.amount ?? 0,
            currency: (currency ?? order?.currency ?? tx?.currency ?? 'USD') as 'USD' | 'ZiG',
            resolved: false,
            createdAt: nowIso,
            detail: `Late FAILED callback (${rawStatus}) received after order already finalized as ${order?.status ?? tx?.status ?? 'PAID'}.`
          });
          await this.database.markProviderEventStatus(eventKey, 'MANUAL_REVIEW', {
            claimId, nowIso,
            orderId: order?.orderId,
            lastError: `Conflicting FAILED (${rawStatus}) after settled payment.`
          });
        } else if (tx?.status === 'RESERVED' && tx.userId) {
          await new RechargeService(this.database, this.liveGateway, tx.userId).complete({
            agentReference: tx.agentReference,
            confirmed: false,
            confirmationData: `Provider reported ${rawStatus}`
          }, { eventKey, claimId });
          await this.database.markProviderEventStatus(eventKey, 'PROCESSED', {
            claimId, nowIso,
            orderId: order?.orderId,
            reservationReference: tx.agentReference,
            purpose: 'recharge_settlement',
            lastError: null
          });
        } else if (order) {
          await this.database.completeProviderEventWithEffects({
            claimId, eventKey,
            nowIso,
            orderId: order.orderId,
            userId: order.userId,
            purpose: order.purpose === 'deposit' ? 'deposit' : 'recharge_settlement',
            orderStatusUpdate: {
              orderId: order.orderId,
              status: 'FAILED',
              statusReason: `Provider reported ${rawStatus}`
            }
          });
        } else {
          await this.database.markProviderEventStatus(eventKey, 'PROCESSED', {
            claimId, nowIso,
            purpose: 'status_update',
            lastError: null
          });
        }
        return {
          httpStatus: 200,
          duplicate: false,
          settled: false,
          responseCode: '01',
          message: eco ? 'Status recorded' : 'OneMoney webhook acknowledged'
        };
      }

      // PAID path
      const validAmount = amount!;
      const validCurrency = currency!;
      const [directTx, linkedOrder, directRes] =
        typeof related === 'string' && related
          ? await Promise.all([
              this.database.getTransactionByReference(related),
              this.database.getPaymentOrder(related),
              this.database.getReservation(related)
            ])
          : [undefined, undefined, undefined];

      const reservationRef = directTx?.agentReference ?? linkedOrder?.rechargeReference;
      const transaction =
        directTx ??
        (reservationRef ? await this.database.getTransactionByReference(reservationRef) : undefined);
      const reservation =
        directRes ??
        (reservationRef ? await this.database.getReservation(reservationRef) : undefined);

      const allowPreviewFallback = !this.required && !this.options.config?.restricted;
      const userId = transaction?.userId ?? linkedOrder?.userId ?? body.userId ?? (allowPreviewFallback ? 'USR-AU-001' : undefined);
      const conflictingLink =
        (body.userId !== undefined && body.userId !== userId) ||
        (related && !transaction && !linkedOrder) ||
        (linkedOrder && linkedOrder.paymentMethod.toLowerCase() !== provider) ||
        (body.paymentMethod && String(body.paymentMethod).toLowerCase() !== provider) ||
        (body.purpose && body.purpose !== (transaction ? 'recharge_settlement' : linkedOrder?.purpose ?? 'deposit')) ||
        (body.reservationReference && body.reservationReference !== reservationRef);
      if (conflictingLink || typeof userId !== 'string' || !userId.trim()) {
        const msg = conflictingLink ? 'Payment identity does not match the linked order.' : 'Payment recipient is required.';
        await this.database.recordRecoveryException({
          id: `EXC-REVIEW-${provider}-${cleanRef}`,
          orderId: linkedOrder?.orderId,
          agentReference: reservationRef ?? (typeof related === 'string' ? related : undefined),
          category: 'PROVIDER_EVENT_MANUAL_REVIEW',
          amount: validAmount,
          currency: validCurrency,
          resolved: false,
          createdAt: nowIso,
          detail: msg
        });
        await this.database.markProviderEventStatus(eventKey, 'MANUAL_REVIEW', { claimId, nowIso, lastError: msg });
        throw new HttpError(400, msg);
      }

      // Throws on transient DB outage -> caught below -> RETRY_PENDING + HTTP 500
      const recipient = await this.database.getUserById(userId);
      if (!recipient) {
        const msg = 'Payment recipient is required.';
        await this.database.recordRecoveryException({
          id: `EXC-REVIEW-${provider}-${cleanRef}`,
          orderId: linkedOrder?.orderId,
          agentReference: reservationRef ?? (typeof related === 'string' ? related : undefined),
          userId,
          category: 'PROVIDER_EVENT_MANUAL_REVIEW',
          amount: validAmount,
          currency: validCurrency,
          resolved: false,
          createdAt: nowIso,
          detail: `Unknown payment recipient ${userId} for ${provider} ${cleanRef}.`
        });
        await this.database.markProviderEventStatus(eventKey, 'MANUAL_REVIEW', { claimId, nowIso, userId, lastError: msg });
        throw new HttpError(400, msg);
      }

      // Binding check against linked order if present
      if (linkedOrder) {
        if (linkedOrder.status === 'REFUNDED') {
          await this.database.recordRecoveryException({
            id: `EXC-CONFLICT-${provider}-${cleanRef}`,
            orderId: linkedOrder.orderId,
            agentReference: linkedOrder.agentReference,
            userId,
            category: 'CONFLICTING_PROVIDER_CALLBACK',
            amount: validAmount,
            currency: validCurrency,
            resolved: false,
            createdAt: nowIso,
            detail: 'Duplicate PAID callback received after order was already refunded.'
          });
          await this.database.markProviderEventStatus(eventKey, 'MANUAL_REVIEW', {
            claimId, nowIso,
            userId,
            orderId: linkedOrder.orderId,
            lastError: 'PAID callback arrived after order was already REFUNDED.'
          });
          return {
            httpStatus: 200,
            duplicate: false,
            settled: false,
            responseCode: '00',
            message: 'Conflict audited without double-credit.'
          };
        }
        const orderMismatch =
          Money.minorUnits(linkedOrder.amount) !== Money.minorUnits(validAmount)
          || linkedOrder.currency !== validCurrency
          || (linkedOrder.userId && linkedOrder.userId !== userId);
        if (orderMismatch) {
          const msg = 'Payment does not match linked order.';
          await this.database.recordRecoveryException({
            id: `EXC-CONFLICT-${provider}-${cleanRef}`,
            orderId: linkedOrder.orderId,
            agentReference: linkedOrder.agentReference,
            userId,
            category: 'CONFLICTING_PROVIDER_CALLBACK',
            amount: validAmount,
            currency: validCurrency,
            resolved: false,
            createdAt: nowIso,
            detail: `${msg} Expected ${linkedOrder.currency} ${linkedOrder.amount}, received ${validCurrency} ${validAmount}.`
          });
          await this.database.markProviderEventStatus(eventKey, 'MANUAL_REVIEW', {
            claimId, nowIso,
            userId,
            orderId: linkedOrder.orderId,
            lastError: msg
          });
          throw new HttpError(400, msg);
        }
      }

      // Branch A: Linked transaction / reservation settlement (never double-credits wallet alongside fulfillment)
      if (transaction || linkedOrder?.purpose === 'recharge_settlement') {
        if (!transaction) {
          const msg = 'Linked reservation transaction not found for recharge_settlement callback.';
          await this.database.recordRecoveryException({
            id: `EXC-REVIEW-${provider}-${cleanRef}`,
            orderId: linkedOrder?.orderId,
            agentReference: reservationRef,
            userId,
            category: 'PROVIDER_EVENT_MANUAL_REVIEW',
            amount: validAmount,
            currency: validCurrency,
            resolved: false,
            createdAt: nowIso,
            detail: msg
          });
          await this.database.markProviderEventStatus(eventKey, 'MANUAL_REVIEW', {
            claimId, nowIso,
            userId,
            orderId: linkedOrder?.orderId,
            lastError: msg
          });
          throw new HttpError(400, msg);
        }

        if (Money.minorUnits(transaction.amount) !== Money.minorUnits(validAmount) || transaction.currency !== validCurrency) {
          const msg = 'Payment does not match the reservation.';
          await this.database.recordRecoveryException({
            id: `EXC-CONFLICT-${provider}-${cleanRef}`,
            orderId: linkedOrder?.orderId,
            agentReference: transaction.agentReference,
            userId,
            category: 'CONFLICTING_PROVIDER_CALLBACK',
            amount: validAmount,
            currency: validCurrency,
            resolved: false,
            createdAt: nowIso,
            detail: `${msg} Expected ${transaction.currency} ${transaction.amount}, received ${validCurrency} ${validAmount}.`
          });
          await this.database.markProviderEventStatus(eventKey, 'MANUAL_REVIEW', {
            claimId, nowIso,
            userId,
            orderId: linkedOrder?.orderId,
            reservationReference: transaction.agentReference,
            lastError: msg
          });
          throw new HttpError(400, msg);
        }

        const isReservationLive =
          transaction.status === 'RESERVED'
          && reservation?.status === 'RESERVED'
          && Date.parse(reservation.expiresAt) > Date.parse(nowIso);

        const settlement = {
          claimId, nowIso, userId, orderId: linkedOrder?.orderId,
          reservationReference: transaction.agentReference, purpose: 'recharge_settlement' as const,
          amount: validAmount, currency: validCurrency
        };
        const review = async (detail: string): Promise<ProviderEventProcessResult> => {
          // The transaction write also records a definitive decline atomically. Replays
          // and historical incomplete attempts converge on the same case identifier.
          await this.database.recordRecoveryException({
            id: 'EXC-COLLECTION-' + eventKey, orderId: linkedOrder?.orderId,
            userId, agentReference: transaction.agentReference, amount: validAmount, currency: validCurrency,
            category: 'PROVIDER_EVENT_MANUAL_REVIEW', resolved: false, createdAt: nowIso,
            detail: detail + ' Collection ' + eventKey + ' requires reconciliation before compensation.'
          });
          await this.database.markProviderEventStatus(eventKey, 'MANUAL_REVIEW', { ...settlement, lastError: detail });
          return { httpStatus: 200, duplicate: false, settled: false, responseCode: '01', message: detail };
        };
        if (transaction.collection && transaction.collection.eventKey !== eventKey) {
          return review('Another collection already exists for this reservation.');
        }

        const dispatched = await this.database.hasIdempotencyKey('complete:' + transaction.agentReference);
        let outcome = transaction.status;
        if (isReservationLive && !dispatched) {
          // Revalidate ownership before dispatch. The service validates it again
          // under the same lock as the transaction and order writes.
          await this.database.markProviderEventStatus(eventKey, 'PROCESSING', settlement);
          const result = await new RechargeService(this.database, this.liveGateway, transaction.userId).complete({
            agentReference: transaction.agentReference,
            confirmed: true,
            confirmationData: provider + ':' + cleanRef
          }, { eventKey, claimId });
          outcome = result.recharge.status;
        }
        if (outcome === 'FAILED') return review('Payment collected but carrier fulfillment failed.');
        if (outcome === 'PENDING' || outcome === 'SUCCESS') {
          // PROCESSED acknowledges the receipt. PENDING stays in the transaction
          // recovery queue under the same completion reference until confirmed.
          await this.database.markProviderEventStatus(eventKey, 'PROCESSED', { ...settlement, lastError: null });
          const delivered = outcome === 'SUCCESS';
          return {
            httpStatus: 200, duplicate: false, settled: delivered, responseCode: delivered ? '00' : '01',
            message: delivered ? 'Delivery confirmed.' : 'Payment received. Awaiting carrier confirmation.'
          };
        }
        if (dispatched || reservation?.status !== 'EXPIRED' || transaction.status !== 'RESERVED' ||
            (linkedOrder && linkedOrder.status !== 'EXPIRED')) {
          return review('Unable to prove expiry before carrier dispatch.');
        }
        // Only a confirmed pre-dispatch expiry can use the late-payment credit.
        await this.database.completeProviderEventWithEffects({
          claimId, eventKey,
          nowIso,
          userId,
          orderId: linkedOrder?.orderId,
          reservationReference: transaction.agentReference,
          purpose: 'late_expiry_refund',
          amount: validAmount,
          currency: validCurrency,
          balanceAdjustment: {
            userId,
            currency: validCurrency,
            delta: validAmount,
            accountTypeId: validCurrency === 'USD' ? 3 : 1
          },
          orderStatusUpdate: linkedOrder
            ? {
                orderId: linkedOrder.orderId,
                status: 'REFUNDED',
                walletRefunded: true,
                statusReason: `Late ${provider} confirmation after reservation ${transaction.status}; credited to wallet.`
              }
            : undefined,
          recoveryException: {
            id: `EXC-LATE-${provider}-${cleanRef}`,
            orderId: linkedOrder?.orderId,
            agentReference: transaction.agentReference,
            userId,
            category: 'LATE_PAYMENT_AFTER_EXPIRY',
            amount: validAmount,
            currency: validCurrency,
            resolved: true,
            createdAt: nowIso,
            detail: `Late ${provider} payment ${cleanRef} arrived after reservation status ${reservation?.status ?? transaction.status}; credited customer wallet without fulfilling expired order.`
          }
        });
        return {
          httpStatus: 200,
          duplicate: false,
          settled: true,
          responseCode: '00',
          message: eco ? 'EcoCash payment reconciled' : 'OneMoney webhook reconciled'
        };
      }

      // Branch B: Standalone deposit -> atomic wallet credit + order DELIVERED + event PROCESSED
      await this.database.completeProviderEventWithEffects({
        claimId, eventKey,
        nowIso,
        userId,
        orderId: linkedOrder?.orderId,
        purpose: 'deposit',
        amount: validAmount,
        currency: validCurrency,
        balanceAdjustment: {
          userId,
          currency: validCurrency,
          delta: validAmount,
          accountTypeId: validCurrency === 'USD' ? 3 : 1
        },
        orderStatusUpdate: linkedOrder
          ? {
              orderId: linkedOrder.orderId,
              status: 'DELIVERED',
              statusReason: `Deposit settled via ${provider} callback ${cleanRef}.`
            }
          : undefined
      });
      return {
        httpStatus: 200,
        duplicate: false,
        settled: true,
        responseCode: '00',
        message: eco
          ? 'EcoCash payment confirmed and settled into Hot Recharge ledger'
          : 'OneMoney webhook acknowledged'
      };
    } catch (error) {
      if (error instanceof OrderSettlementConflict) {
        await this.database.recordRecoveryException({
          id: 'EXC-ORDER-' + eventKey, orderId: error.orderId, userId: eventRecord.userId,
          amount: amount ?? 0, currency: currency ?? 'USD', createdAt: nowIso, resolved: false,
          category: 'CONFLICTING_PROVIDER_CALLBACK', detail: error.message
        });
        await this.database.markProviderEventStatus(eventKey, 'MANUAL_REVIEW', {
          claimId, nowIso, lastError: error.message, orderId: error.orderId
        });
        return { httpStatus: 200, duplicate: false, settled: false, responseCode: '01', message: error.message };
      }
      if (error instanceof HttpError && error.status < 500 && error.status !== 409) {
        throw error;
      }
      if (options.fromRecovery && (claim.event.attemptCount ?? 0) >= 8) {
        const detail = 'Repeated callback recovery failures require operator review for ' + eventKey;
        await this.database.recordRecoveryException({
          id: 'EXC-RETRY-' + eventKey, category: 'PROVIDER_EVENT_RECOVERY_FAILED',
          orderId: claim.event.orderId, userId: claim.event.userId, amount: amount ?? 0,
          currency: currency ?? 'USD', resolved: false, createdAt: nowIso, detail
        });
        await this.database.markProviderEventStatus(eventKey, 'MANUAL_REVIEW', { claimId, nowIso, lastError: detail });
        throw error;
      }
      await this.database.markProviderEventStatus(eventKey, 'RETRY_PENDING', {
        claimId, nowIso,
        lastError: error instanceof Error ? error.message : 'Transient provider event failure.'
      }).catch(() => undefined);
      throw error;
    }
  }

  async recoverEvent(event: DbProviderEvent, nowIso = new Date().toISOString()): Promise<boolean> {
    if (event.provider !== 'ecocash' && event.provider !== 'onemoney') return false;
    const summary = event.payloadSummary ?? {};
    const eco = event.provider === 'ecocash';
    const body: Record<string, any> = eco
      ? {
          referenceCode: event.providerReference,
          transactionStatus: summary.rawStatus ?? (event.outcome === 'PAID' ? 'COMPLETED' : event.outcome),
          amount: event.amount ?? summary.amount,
          currency: event.currency ?? summary.currency,
          clientCorrelator: summary.related ?? event.orderId,
          userId: event.userId ?? summary.userId
        }
      : {
          reference: event.providerReference,
          status: summary.rawStatus ?? (event.outcome === 'PAID' ? 'SUCCESS' : event.outcome),
          amount: event.amount ?? summary.amount,
          currency: event.currency ?? summary.currency,
          agentReference: summary.related ?? event.orderId,
          userId: event.userId ?? summary.userId
        };

    for (const field of ['paymentMethod', 'purpose', 'reservationReference']) {
      if (summary[field] !== undefined) body[field] = summary[field];
    }
    const result = await this.processWebhookPayload(event.provider, body, { nowIso, fromRecovery: true });
    return result.settled;
  }
}
