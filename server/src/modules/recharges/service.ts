import { randomUUID } from 'node:crypto';
import type { RechargeRequest, RechargeResponse } from '../../domain/entities/hotV3';
import type { DbPaymentOrder, DbTransaction, PaymentMethodType } from '../../domain/entities/ledger';
import type { IHotV3Gateway } from '../../domain/repositories/IHotV3Gateway';
import { Money } from '../../domain/value-objects/Money';
import { completionReference } from '../../infrastructure/hot-v3/hotRechargeV3Adapter';
import { HttpError } from '../../middleware/errorHandler';
import { idempotency } from '../../middleware/idempotency';
import type { DatabaseService } from '../../services/database';
import type { completeSchema } from './schema';

export class RechargeService {
  constructor(private readonly database: DatabaseService, private readonly gateway: IHotV3Gateway, private readonly userId?: string) {}

  submit(input: RechargeRequest & { paymentMethod?: PaymentMethodType }, forceReservation = false) {
    const reserve = forceReservation || input.rechargeOptions?.makeReservation === true;
    const { paymentMethod: requestedMethod, ...rawRequest } = input;
    const body: RechargeRequest = {
      ...rawRequest,
      agentReference: rawRequest.agentReference || (reserve ? 'RES-' : 'APP-') + randomUUID(),
      rechargeOptions: { ...rawRequest.rechargeOptions, makeReservation: reserve }
    };
    const reference = body.agentReference;
    const paymentMethod: PaymentMethodType = requestedMethod ?? 'Wallet';
    const directWallet = !reserve && !!this.userId && paymentMethod === 'Wallet';

    return idempotency(this.database, 'recharge:' + reference, this.userId ?? '', { body, forceReservation, paymentMethod }, async ctx => {
      ctx.markPhase('PRE_DISPATCH');
      const controls = await this.database.getSystemControls();
      if (controls.purchasesPaused) {
        throw new HttpError(
          503,
          controls.pauseReason || 'New purchases are temporarily paused while pending transactions and refunds reconcile.',
          { code: 'PURCHASES_PAUSED', retryable: true, phase: 'PRE_DISPATCH' }
        );
      }
      // Direct wallet writes check the reference under the debit transaction.
      if (!directWallet && await this.database.getTransactionByReference(reference)) {
        throw new HttpError(409, 'Agent reference is already in use.', { phase: 'PRE_DISPATCH' });
      }
      const [product] = await this.gateway.getProducts(body.productId);
      if (!product || product.currency !== body.currency) {
        throw new HttpError(400, 'Product and currency must match the HOT V3 catalog.', { phase: 'VALIDATION' });
      }
      try { Money.recharge(body.amount, body.currency, product); }
      catch (error) { throw new HttpError(400, (error as Error).message, { phase: 'VALIDATION' }); }

      let debitedOrder: DbPaymentOrder | undefined;
      if (directWallet && this.userId) {
        const walletAccountId: 1 | 3 = body.currency === 'USD' ? 3 : 1;
        const nowIso = new Date().toISOString();
        const debitResult = await this.database.debitWalletAndCreateOrder({
          claim: ctx.walletClaim,
          checkNotPaused: true,
          order: {
            orderId: 'ORD-' + reference,
            agentReference: reference,
            userId: this.userId,
            purpose: 'recharge',
            paymentMethod: 'Wallet',
            productId: body.productId,
            target: body.target,
            amount: body.amount,
            currency: body.currency,
            accountTypeId: walletAccountId,
            status: 'WALLET_DEBITED',
            rechargeReference: reference,
            walletDebited: true,
            walletRefunded: false,
            createdAt: nowIso,
            updatedAt: nowIso,
            statusReason: 'Wallet balance debited atomically prior to upstream submission.'
          }
        });
        if (debitResult.kind === 'paused') {
          throw new HttpError(
            503,
            debitResult.pauseReason || 'New purchases are temporarily paused while pending transactions and refunds reconcile.',
            { code: 'PURCHASES_PAUSED', retryable: true, phase: 'PRE_DISPATCH' }
          );
        }
        if (debitResult.kind === 'pilot_blocked') {
          throw new HttpError(403, 'Pilot approval, recovery review or spending limit prevents this purchase.',
            { code: 'PILOT_BLOCKED', phase: 'PRE_DISPATCH' });
        }
        if (debitResult.kind === 'duplicate_reference') {
          throw new HttpError(409, 'Agent reference is already in use.', { phase: 'PRE_DISPATCH' });
        }
        if (debitResult.kind === 'not_found') {
          throw new HttpError(409, 'Account not found.', { phase: 'PRE_DISPATCH' });
        }
        if (debitResult.kind === 'insufficient_funds') {
          throw new HttpError(409, 'Insufficient wallet balance for this purchase.', { phase: 'PRE_DISPATCH' });
        }
        debitedOrder = debitResult.order;
        ctx.markPhase('LOCAL_COMMITTED');

        const armed = await this.database.transitionOrderToDispatching(debitedOrder.orderId, new Date().toISOString());
        if (!armed) {
          throw new HttpError(409, 'Order state changed prior to upstream submission; check transaction status.');
        }
      } else {
        const latestControls = await this.database.getSystemControls();
        if (latestControls.purchasesPaused) {
          throw new HttpError(
            503,
            latestControls.pauseReason || 'New purchases are temporarily paused while pending transactions and refunds reconcile.',
            { code: 'PURCHASES_PAUSED', retryable: true, phase: 'PRE_DISPATCH' }
          );
        }
      }

      let recharge: RechargeResponse;
      ctx.markPhase('EXTERNAL_DISPATCHED');
      try {
        recharge = await this.gateway.recharge(body);
      } catch (error: any) {
        const status = error instanceof HttpError ? error.status : error?.response?.status;
        if (typeof status === 'number' && [400, 401, 403, 422].includes(status)) {
          ctx.markPhase('DEFINITIVE_FAILURE');
          recharge = {
            reference,
            agentReference: reference,
            status: 'FAILED',
            message: error instanceof Error ? error.message : 'Recharge rejected by upstream provider.',
            amount: body.amount,
            currency: body.currency,
            target: body.target,
            timestamp: new Date().toISOString()
          };
        } else {
          ctx.markPhase('EXTERNAL_UNCERTAIN');
          const recovered = await this.gateway.checkTransaction(reference).catch(() => undefined);
          if (recovered && (recovered.status === 'SUCCESS' || recovered.status === 'FAILED')) {
            recharge = recovered;
          } else {
            const pendingTx = this.toTransaction(
              {
                reference,
                agentReference: reference,
                status: 'PENDING',
                message: 'Awaiting upstream confirmation after transport interruption. Funds are held pending verification.',
                amount: body.amount,
                currency: body.currency,
                target: body.target,
                timestamp: new Date().toISOString()
              },
              body,
              product.name,
              product.accountTypeId
            );
            pendingTx.paymentRail = reserve ? undefined : paymentMethod;
            await this.database.saveTransaction(pendingTx).catch(() => {
              console.warn('[Gateway] Pending transaction write deferred to durable order recovery', {
                agentReference: reference
              });
            });
            throw error instanceof HttpError
              ? error
              : new HttpError(
                  502,
                  'Upstream recharge confirmation was interrupted; funds are held pending verification.',
                  { code: 'UPSTREAM_UNCERTAIN', phase: 'EXTERNAL_UNCERTAIN' }
                );
          }
        }
      }

      const transaction = this.toTransaction(recharge, body, product.name, product.accountTypeId);
      transaction.paymentRail = reserve ? undefined : paymentMethod;
      const response = { success: recharge.status !== 'FAILED', [forceReservation ? 'reservation' : 'recharge']: recharge };

      if (debitedOrder) {
        if (recharge.status === 'FAILED') {
          ctx.markPhase('DEFINITIVE_FAILURE');
          return {
            response,
            sideEffects: {
              transaction,
              refundOrder: {
                orderId: debitedOrder.orderId,
                reason: recharge.message || 'Automatic wallet refund after upstream recharge decline.'
              }
            }
          };
        }
        ctx.markPhase(recharge.status === 'SUCCESS' ? 'DEFINITIVE_SUCCESS' : 'EXTERNAL_UNCERTAIN');
        const nextStatus = recharge.status === 'SUCCESS' ? 'DELIVERED' : 'FULFILLMENT_PENDING';
        return {
          response,
          sideEffects: {
            transaction,
            orderStatusUpdate: { orderId: debitedOrder.orderId, status: nextStatus, statusReason: recharge.message }
          }
        };
      }

      ctx.markPhase(recharge.status === 'FAILED' ? 'DEFINITIVE_FAILURE' : recharge.status === 'PENDING' ? 'EXTERNAL_UNCERTAIN' : 'DEFINITIVE_SUCCESS');
      return {
        response,
        sideEffects: {
          transaction,
          reservation:
            reserve && (recharge.status === 'RESERVED' || recharge.status === 'PENDING')
              ? {
                  reference,
                  productId: body.productId,
                  target: body.target,
                  amount: body.amount,
                  currency: body.currency,
                  status: 'RESERVED',
                  reservedAt: recharge.timestamp,
                  expiresAt: new Date(Date.now() + 15 * 60_000).toISOString()
                }
              : undefined
        }
      };
    }, directWallet);
  }

  complete(body: ReturnType<typeof completeSchema>, providerClaim?: { eventKey: string; claimId: string }) {
    const reference = body.agentReference;
    return idempotency(this.database, 'complete:' + reference, this.userId ?? '', body, async ctx => {
      ctx.markPhase('PRE_DISPATCH');
      const [stored, reservation, linkedOrder] = await Promise.all([
        this.findOwned(reference),
        this.database.getReservation(reference),
        this.database.getPaymentOrder(reference)
      ]);
      if (!stored || !reservation) throw new HttpError(404, 'Reserved transaction not found.', { phase: 'PRE_DISPATCH' });
      if (stored.status !== 'RESERVED' || reservation.status !== 'RESERVED') {
        throw new HttpError(409, 'Transaction is not ready for reservation settlement.', { phase: 'PRE_DISPATCH' });
      }
      if (Date.parse(reservation.expiresAt) <= Date.now()) {
        await this.database.completeReservation(reference, 'EXPIRED');
        throw new HttpError(409, 'Reservation has expired.', { phase: 'PRE_DISPATCH' });
      }

      let recharge: RechargeResponse;
      ctx.markPhase('EXTERNAL_DISPATCHED');
      try {
        recharge = await this.gateway.completeReservedRecharge(reference, body.confirmed, body.confirmationData,
          { ...stored, message: stored.message ?? 'Reserved recharge.' });
      } catch {
        ctx.markPhase('EXTERNAL_UNCERTAIN');
        const recovered = await this.gateway.checkTransaction(completionReference(reference)).catch(() => undefined);
        if (!recovered && providerClaim && body.confirmed) {
          recharge = {
            reference: stored.reference, agentReference: reference, currency: stored.currency, target: stored.target,
            amount: stored.amount, status: 'PENDING', timestamp: new Date().toISOString(),
            message: 'Collection received. Awaiting carrier confirmation.'
          };
        } else if (!recovered) throw new HttpError(502, 'Reserved settlement confirmation timed out.', { code: 'UPSTREAM_UNCERTAIN', phase: 'EXTERNAL_UNCERTAIN' });
        else recharge = recovered;
      }

      const transaction: DbTransaction = {
        ...stored,
        ...this.reconciledFields(stored, recharge),
        ...(providerClaim && body.confirmed
          ? { collection: { eventKey: providerClaim.eventKey, orderId: linkedOrder?.orderId } }
          : {}),
        timestamp: recharge.timestamp || stored.timestamp
      };
      const nextReservationStatus =
        recharge.status === 'SUCCESS'
          ? (body.confirmed ? 'COMPLETED' : 'CANCELLED')
          : recharge.status === 'FAILED' && !body.confirmed
            ? 'CANCELLED'
            : undefined;
      const nextOrderStatus =
        recharge.status === 'SUCCESS'
          ? (body.confirmed ? 'DELIVERED' : 'FAILED')
          : recharge.status === 'FAILED'
            ? 'FAILED'
            : 'FULFILLMENT_PENDING';

      return {
        response: { success: !body.confirmed || recharge.status !== 'FAILED', recharge },
        sideEffects: {
          transaction,
          providerClaim,
          reservationStatus: nextReservationStatus ? { reference, status: nextReservationStatus } : undefined,
          orderStatusUpdate: linkedOrder
            ? { orderId: linkedOrder.orderId, status: nextOrderStatus, statusReason: recharge.message }
            : undefined
        }
      };
    });
  }

  async transaction(reference: string) {
    const transaction = await this.findOwned(reference);
    if (!transaction) {
      const order = await this.database.getPaymentOrder(reference);
      if (order && order.userId === this.userId && (order.status === 'WALLET_DEBITED' || order.status === 'FULFILLMENT_PENDING')) {
        const recovered = await this.gateway.checkTransaction(order.agentReference).catch(() => undefined);
        if (recovered && (recovered.status === 'SUCCESS' || recovered.status === 'FAILED')) {
          const nowIso = new Date().toISOString();
          const rebuilt: DbTransaction = {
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
            status: recovered.status,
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
          await this.database.finalizeOrderRecovery({
            orderId: order.orderId,
            agentReference: order.agentReference,
            outcome: recovered.status,
            nowIso,
            transaction: rebuilt,
            reason: recovered.message,
            idempotencyKey: 'recharge:' + order.agentReference,
            idempotencyOwner: order.userId,
            idempotencyResponse: { success: recovered.status !== 'FAILED', recharge: rebuilt }
          });
          return (await this.findOwned(order.agentReference)) ?? rebuilt;
        }
      }
      throw new HttpError(404, 'Transaction reference not found');
    }
    if (transaction.status !== 'PENDING') return transaction;
    const key = transaction.agentReference;
    const completion = await this.database.hasIdempotencyKey('complete:' + key);
    const recovered = await this.gateway.checkTransaction(completion ? completionReference(key) : key);
    if (!recovered || (recovered.status !== 'SUCCESS' && recovered.status !== 'FAILED')) return transaction;

    const order = await this.database.getPaymentOrder(key);
    if (order) {
      const resolvedTx: DbTransaction = { ...transaction, ...this.reconciledFields(transaction, recovered) };
      const nowIso = new Date().toISOString();
      await this.database.finalizeOrderRecovery({
        orderId: order.orderId,
        agentReference: key,
        outcome: recovered.status === 'SUCCESS' ? 'SUCCESS' : 'FAILED',
        nowIso,
        transaction: resolvedTx,
        reason: resolvedTx.message || (recovered.status === 'FAILED' ? 'Automatic wallet refund after upstream failure confirmation.' : undefined),
        idempotencyKey: completion ? 'complete:' + key : 'recharge:' + key,
        idempotencyOwner: transaction.userId
      });
      return (await this.findOwned(key)) ?? resolvedTx;
    }

    const updated = (await this.database.reconcilePendingTransaction(
      key,
      current => ({ ...current, ...this.reconciledFields(current, recovered) }),
      {
        completionKey: completion ? 'complete:' + key : undefined,
        fallbackKey: 'recharge:' + key
      }
    )) ?? transaction;

    return updated;
  }

  private async findOwned(reference: string) {
    const tx = await this.database.getTransactionByReference(reference);
    if (tx?.userId === this.userId) return tx;
  }

  private reconciledFields(tx: DbTransaction, result: RechargeResponse): Partial<DbTransaction> {
    return {
      reference: result.reference || tx.reference,
      status: result.status,
      message: result.message,
      receiptNumber: result.receiptNumber || tx.receiptNumber,
      token: result.token || tx.token,
      pin: result.pin || tx.pin,
      pinSerial: result.pinSerial || tx.pinSerial,
      kwh: result.kwh ?? tx.kwh
    };
  }

  private toTransaction(result: RechargeResponse, request: RechargeRequest, productName: string, accountTypeId: number): DbTransaction {
    return {
      id: 'TXN-' + request.agentReference,
      reference: result.reference,
      agentReference: request.agentReference,
      userId: this.userId,
      productId: request.productId,
      accountTypeId,
      productName,
      target: request.target,
      amount: request.amount,
      currency: request.currency,
      customerName: result.customerName,
      receiptNumber: result.receiptNumber ?? result.reference,
      status: result.status,
      vatRate: 0,
      vatAmount: 0,
      message: result.message,
      timestamp: result.timestamp,
      token: result.token,
      pin: result.pin,
      pinSerial: result.pinSerial,
      kwh: result.kwh
    };
  }
}
