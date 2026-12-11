import { randomUUID } from 'node:crypto';
import type { RechargeRequest, RechargeResponse } from '../../domain/entities/hotV3';
import type { DbReservation, DbTransaction } from '../../domain/entities/ledger';
import type { DatabaseService } from '../../services/database';
import { Money } from '../../domain/value-objects/Money';
import { completionReference } from '../../infrastructure/hot-v3/hotRechargeV3Adapter';
import { saveLedgerTransaction } from '../../services/database';
import type { IHotV3Gateway } from '../../domain/repositories/IHotV3Gateway';
import { HttpError } from '../../middleware/errorHandler';
import { idempotency } from '../../middleware/idempotency';
import type { completeSchema } from './schema';

export class RechargeService {
  constructor(private readonly database: DatabaseService, private readonly gateway: IHotV3Gateway, private readonly userId?: string) {}

  submit(input: RechargeRequest, forceReservation = false) {
    const reserve = forceReservation || input.rechargeOptions?.makeReservation === true;
    const body: RechargeRequest = {
      ...input,
      agentReference: input.agentReference || (reserve ? 'RES-' : 'APP-') + randomUUID(),
      rechargeOptions: { ...input.rechargeOptions, makeReservation: reserve }
    };
    const reference = body.agentReference;

    return idempotency(this.database, 'recharge:' + reference, this.userId ?? '', { body, forceReservation }, async () => {
      const previous = await this.database.getTransactionByReference(reference);
      if (previous) throw new HttpError(409, 'Agent reference is already in use.');
      const [product] = await this.gateway.getProducts(body.productId);
      if (!product || product.currency !== body.currency) throw new HttpError(400, 'Product and currency must match the HOT V3 catalog.');
      try { Money.recharge(body.amount, body.currency, product); }
      catch (error) { throw new HttpError(400, (error as Error).message); }

      const recharge = await this.gateway.recharge(body);
      const transaction = this.toTransaction(recharge, body, product.name, product.accountTypeId);
      const response = { success: recharge.status !== 'FAILED', [forceReservation ? 'reservation' : 'recharge']: recharge };
      return {
        response,
        apply: state => {
          saveLedgerTransaction(state, transaction);
          if (reserve && (recharge.status === 'RESERVED' || recharge.status === 'PENDING')) {
            const reservation: DbReservation = {
              reference, productId: body.productId, target: body.target, amount: body.amount, currency: body.currency,
              status: 'RESERVED', reservedAt: recharge.timestamp, expiresAt: new Date(Date.now() + 15 * 60_000).toISOString()
            };
            state.reservations.push(reservation);
          }
        }
      };
    });
  }

  complete(body: ReturnType<typeof completeSchema>) {
    const reference = body.agentReference;
    return idempotency(this.database, 'complete:' + reference, this.userId ?? '', body, async () => {
      const [stored, reservation] = await Promise.all([this.findOwned(reference), this.database.getReservation(reference)]);
      if (!stored || !reservation) throw new HttpError(404, 'Reserved transaction not found.');
      if (stored.status !== 'RESERVED' || reservation.status !== 'RESERVED') {
        throw new HttpError(409, 'Transaction is not ready for reservation settlement.');
      }
      if (Date.parse(reservation.expiresAt) <= Date.now()) throw new HttpError(409, 'Reservation has expired.');
      let recharge: RechargeResponse;
      try {
        recharge = await this.gateway.completeReservedRecharge(reference, body.confirmed, body.confirmationData,
          { ...stored, message: stored.message ?? 'Reserved recharge.' });
      } catch {
        const recovered = await this.gateway.checkTransaction(completionReference(reference));
        recharge = recovered?.status === 'SUCCESS' || recovered?.status === 'FAILED' ? recovered : {
          ...stored, status: 'PENDING', message: 'Awaiting reservation settlement confirmation.',
          timestamp: new Date().toISOString()
        };
      }
      recharge = { ...recharge, agentReference: reference, currency: stored.currency, amount: stored.amount, target: stored.target };
      if (!body.confirmed && recharge.status === 'SUCCESS') recharge = { ...recharge, status: 'FAILED' };
      const transaction = { ...stored, ...this.reconciledFields(stored, recharge) };
      return {
        response: { success: !body.confirmed || recharge.status !== 'FAILED', recharge },
        apply: state => {
          saveLedgerTransaction(state, transaction);
          const entry = state.reservations.find(item => item.reference === reference)!;
          if (recharge.status === 'SUCCESS') entry.status = body.confirmed ? 'COMPLETED' : 'CANCELLED';
          if (recharge.status === 'FAILED' && !body.confirmed) entry.status = 'CANCELLED';
        }
      };
    });
  }

  async transaction(reference: string) {
    const transaction = await this.findOwned(reference);
    if (!transaction) throw new HttpError(404, 'Transaction reference not found');
    if (transaction.status !== 'PENDING') return transaction;
    const key = transaction.agentReference;
    const completion = await this.database.store.read(state => state.idempotency['complete:' + key]);
    const recovered = await this.gateway.checkTransaction(completion ? completionReference(key) : key);
    if (!recovered || recovered.status === 'PENDING') return transaction;
    return this.database.store.mutate(state => {
      const current = state.transactions.find(item => item.agentReference === key)!;
      if (current.status !== 'PENDING') return current;
      const resolved = saveLedgerTransaction(state, { ...current, ...this.reconciledFields(current, recovered) });
      const reservation = state.reservations.find(item => item.reference === key);
      if (reservation && completion && resolved.status === 'SUCCESS') reservation.status = 'COMPLETED';
      const record = state.idempotency[completion ? 'complete:' + key : 'recharge:' + key];
      if (record?.response) {
        const envelope = 'reservation' in record.response ? 'reservation' : 'recharge';
        record.response = { ...record.response, success: resolved.status !== 'FAILED', [envelope]: resolved };
      }
      return resolved;
    });
  }

  private async findOwned(reference: string) {
    const tx = await this.database.getTransactionByReference(reference);
    if (tx?.userId === this.userId) return tx;
  }

  private reconciledFields(tx: DbTransaction, result: RechargeResponse): Partial<DbTransaction> {
    return {
      reference: result.reference || tx.reference, status: result.status, message: result.message,
      receiptNumber: result.receiptNumber || tx.receiptNumber, token: result.token || tx.token,
      pin: result.pin || tx.pin, pinSerial: result.pinSerial || tx.pinSerial, kwh: result.kwh ?? tx.kwh
    };
  }

  private toTransaction(result: RechargeResponse, request: RechargeRequest, productName: string, accountTypeId: number): DbTransaction {
    return {
      id: 'TXN-' + request.agentReference, reference: result.reference, agentReference: request.agentReference,
      userId: this.userId, productId: request.productId, accountTypeId, productName, target: request.target,
      amount: request.amount, currency: request.currency, customerName: result.customerName,
      receiptNumber: result.receiptNumber ?? result.reference, status: result.status,
      message: result.message, timestamp: result.timestamp, vatAmount: 0,
      token: result.token, pin: result.pin, pinSerial: result.pinSerial, kwh: result.kwh
    };
  }
}
