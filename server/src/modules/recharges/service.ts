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

    return idempotency(this.database, 'recharge:' + reference, this.userId ?? '', { body, forceReservation, paymentMethod }, async () => {
      const controls = await this.database.getSystemControls();
      if (controls.purchasesPaused) {
        throw new HttpError(
          503,
          controls.pauseReason || 'New purchases are temporarily paused while pending transactions and refunds reconcile.'
        );
      }
      const previous = await this.database.getTransactionByReference(reference);
      if (previous) throw new HttpError(409, 'Agent reference is already in use.');
      const [product] = await this.gateway.getProducts(body.productId);
      if (!product || product.currency !== body.currency) throw new HttpError(400, 'Product and currency must match the HOT V3 catalog.');
      try { Money.recharge(body.amount, body.currency, product); }
      catch (error) { throw new HttpError(400, (error as Error).message); }

      let debitedOrder: DbPaymentOrder | undefined;
      if (!reserve && this.userId && paymentMethod === 'Wallet') {
        const walletAccountId: 1 | 3 = body.currency === 'USD' ? 3 : 1;
        const debited = await this.database.store.adjustUserBalance(this.userId, body.currency, -body.amount, walletAccountId);
        if (!debited.ok) {
          throw new HttpError(409, debited.reason === 'not_found' ? 'Account not found.' : 'Insufficient wallet balance for this purchase.');
        }
        const nowIso = new Date().toISOString();
        debitedOrder = await this.database.upsertPaymentOrder({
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
          statusReason: 'Wallet balance debited prior to upstream submission.'
        });
      }

      let recharge: RechargeResponse;
      try {
        recharge = await this.gateway.recharge(body);
      } catch (error) {
        if (debitedOrder) {
          await this.database.refundOrderToWallet(
            debitedOrder.orderId,
            'Automatic wallet refund after upstream submission error before delivery.'
          ).catch(() => undefined);
        }
        throw error;
      }

      const transaction = this.toTransaction(recharge, body, product.name, product.accountTypeId);
      transaction.paymentRail = reserve ? undefined : paymentMethod;
      const response = { success: recharge.status !== 'FAILED', [forceReservation ? 'reservation' : 'recharge']: recharge };

      if (debitedOrder) {
        if (recharge.status === 'FAILED') {
          await this.database.refundOrderToWallet(
            debitedOrder.orderId,
            recharge.message || 'Automatic wallet refund after upstream recharge decline.'
          );
          return { response, sideEffects: { transaction } };
        }
        const nextStatus = recharge.status === 'SUCCESS' ? 'DELIVERED' : 'FULFILLMENT_PENDING';
        return {
          response,
          sideEffects: {
            transaction,
            orderStatusUpdate: { orderId: debitedOrder.orderId, status: nextStatus, statusReason: recharge.message }
          }
        };
      }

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
    });
  }

  complete(body: ReturnType<typeof completeSchema>) {
    const reference = body.agentReference;
    return idempotency(this.database, 'complete:' + reference, this.userId ?? '', body, async () => {
      const [stored, reservation, linkedOrder] = await Promise.all([
        this.findOwned(reference),
        this.database.getReservation(reference),
        this.database.getPaymentOrder(reference)
      ]);
      if (!stored || !reservation) throw new HttpError(404, 'Reserved transaction not found.');
      if (stored.status !== 'RESERVED' || reservation.status !== 'RESERVED') {
        throw new HttpError(409, 'Transaction is not ready for reservation settlement.');
      }
      if (Date.parse(reservation.expiresAt) <= Date.now()) {
        await this.database.completeReservation(reference, 'EXPIRED');
        throw new HttpError(409, 'Reservation has expired.');
      }

      let recharge: RechargeResponse;
      try {
        recharge = await this.gateway.completeReservedRecharge(reference, body.confirmed, body.confirmationData,
          { ...stored, message: stored.message ?? 'Reserved recharge.' });
      } catch {
        const recovered = await this.gateway.checkTransaction(completionReference(reference));
        if (!recovered) throw new HttpError(502, 'Reserved settlement confirmation timed out.');
        recharge = recovered;
      }

      const transaction: DbTransaction = {
        ...stored,
        ...this.reconciledFields(stored, recharge),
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
    if (!transaction) throw new HttpError(404, 'Transaction reference not found');
    if (transaction.status !== 'PENDING') return transaction;
    const key = transaction.agentReference;
    const completion = await this.database.hasIdempotencyKey('complete:' + key);
    const recovered = await this.gateway.checkTransaction(completion ? completionReference(key) : key);
    if (!recovered || recovered.status === 'PENDING') return transaction;

    const updated = (await this.database.reconcilePendingTransaction(
      key,
      current => ({ ...current, ...this.reconciledFields(current, recovered) }),
      {
        completionKey: completion ? 'complete:' + key : undefined,
        fallbackKey: 'recharge:' + key
      }
    )) ?? transaction;

    const order = await this.database.getPaymentOrder(key);
    if (order) {
      if (updated.status === 'SUCCESS') {
        await this.database.upsertPaymentOrder({
          ...order,
          status: 'DELIVERED',
          updatedAt: new Date().toISOString(),
          statusReason: updated.message
        });
      } else if (updated.status === 'FAILED' && order.walletDebited && !order.walletRefunded) {
        await this.database.refundOrderToWallet(order.orderId, 'Automatic wallet refund after upstream failure confirmation.');
      }
    }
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
