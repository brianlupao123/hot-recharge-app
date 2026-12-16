import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { Router, Request } from 'express';
import { AppServices } from '../serviceContext';
import { RechargeService } from '../recharges/service';
import { idempotency } from '../../middleware/idempotency';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { Money } from '../../domain/value-objects/Money';

declare global {
  namespace Express { interface Request { rawBody?: Buffer } }
}

function enforceSignature(req: Request, secret: string | undefined, header: string, required: boolean) {
  if (!required && !secret) return;
  const signature = req.get(header) || req.get('X-Signature') || '';
  if (!secret || !req.rawBody || !/^[a-f\d]{64}$/i.test(signature)) throw new HttpError(401, 'Invalid webhook cryptographic signature');
  const expected = createHmac('sha256', secret).update(req.rawBody).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) throw new HttpError(401, 'Invalid webhook cryptographic signature');
}

export function webhookRoutes(services: AppServices) {
  const router = Router();
  const { database, liveGateway, config } = services;
  const required = config.production || liveGateway.getAuthStatus().mode === 'LIVE_HOT_V3';

  const handlePayment = (provider: 'ecocash' | 'onemoney') => asyncHandler(async (req, res) => {
    const eco = provider === 'ecocash';
    enforceSignature(req, eco ? config.ecocashSecret : config.onemoneySecret, eco ? 'X-EcoCash-Signature' : 'X-OneMoney-Signature', required);
    const body = req.body ?? {};
    const rawStatus = String(eco ? body.transactionStatus : body.status || '').toUpperCase();
    const paid = eco ? ['COMPLETED', 'PAID'].includes(rawStatus) : ['SUCCESS', '00'].includes(rawStatus);
    const paymentRef = eco ? body.referenceCode : body.reference;
    const related = eco ? body.clientCorrelator : body.agentReference;
    const nowIso = new Date().toISOString();

    await database.expireStaleReservations(nowIso);

    if (typeof paymentRef === 'string' && paymentRef) {
      const eventCheck = await database.recordProviderEvent({
        eventKey: `${provider}:${paymentRef}:${paid ? 'PAID' : rawStatus || 'FAILED'}`,
        provider,
        providerReference: paymentRef,
        orderId: typeof related === 'string' ? related : undefined,
        receivedAt: nowIso,
        outcome: paid ? 'PAID' : rawStatus || 'FAILED'
      });
      if (eventCheck.duplicate) {
        res.json(eco ? { responseCode: '00', duplicate: true, message: 'Duplicate callback acknowledged.' }
          : { success: true, duplicate: true, message: 'Duplicate webhook acknowledged.' });
        return;
      }
    }

    if (!paid) {
      if (typeof related === 'string' && related) {
        const [tx, order] = await Promise.all([
          database.getTransactionByReference(related),
          database.getPaymentOrder(related)
        ]);
        if (tx?.status === 'SUCCESS' || order?.status === 'DELIVERED' || order?.status === 'REFUNDED') {
          await database.recordRecoveryException({
            id: `EXC-CONFLICT-${provider}-${paymentRef || randomUUID()}`,
            orderId: order?.orderId,
            agentReference: tx?.agentReference ?? order?.agentReference,
            userId: tx?.userId ?? order?.userId,
            category: 'CONFLICTING_PROVIDER_CALLBACK',
            amount: Number(body.amount || order?.amount || tx?.amount || 0),
            currency: (body.currency === 'ZWG' ? 'ZiG' : body.currency || order?.currency || tx?.currency || 'USD') as 'USD' | 'ZiG',
            resolved: false,
            createdAt: nowIso,
            detail: `Late FAILED callback (${rawStatus}) received after order already finalized as ${order?.status ?? tx?.status}.`
          });
        } else if (tx?.status === 'RESERVED' && tx.userId) {
          await new RechargeService(database, liveGateway, tx.userId).complete({
            agentReference: tx.agentReference,
            confirmed: false,
            confirmationData: `Provider reported ${rawStatus}`
          }).catch(() => undefined);
        } else if (order) {
          await database.upsertPaymentOrder({
            ...order,
            status: 'FAILED',
            updatedAt: nowIso,
            statusReason: `Provider reported ${rawStatus}`
          });
        }
      }
      res.json(eco ? { responseCode: '01', message: 'Status recorded' } : { success: true, message: 'OneMoney webhook acknowledged' });
      return;
    }

    const amount = Number(body.amount);
    const currency = body.currency === 'ZWG' ? 'ZiG' : body.currency;
    try { Money.recharge(amount, currency); }
    catch { throw new HttpError(400, 'Invalid payment amount or currency.'); }
    if (typeof paymentRef !== 'string' || !paymentRef || paymentRef.length > 128) throw new HttpError(400, 'Payment reference is required.');

    const [transaction, linkedOrder, reservation] = typeof related === 'string' && related
      ? await Promise.all([
          database.getTransactionByReference(related),
          database.getPaymentOrder(related),
          database.getReservation(related)
        ])
      : [undefined, undefined, undefined];

    const userId = transaction?.userId ?? linkedOrder?.userId ?? body.userId ?? (!required ? 'USR-AU-001' : undefined);
    if (typeof userId !== 'string' || !await database.getUserById(userId)) throw new HttpError(400, 'Payment recipient is required.');

    // Conflicting late callback after order was already refunded or settled with mismatched amount
    if (linkedOrder?.status === 'REFUNDED') {
      await database.recordRecoveryException({
        id: `EXC-CONFLICT-${provider}-${paymentRef}`,
        orderId: linkedOrder.orderId,
        agentReference: linkedOrder.agentReference,
        userId,
        category: 'CONFLICTING_PROVIDER_CALLBACK',
        amount,
        currency,
        resolved: false,
        createdAt: nowIso,
        detail: 'Duplicate PAID callback received after order was already refunded.'
      });
      res.json(eco ? { responseCode: '00', message: 'Conflict audited without double-credit.' }
        : { success: true, message: 'Conflict audited without double-credit.' });
      return;
    }

    if (transaction) {
      if (transaction.amount !== amount || transaction.currency !== currency) {
        throw new HttpError(400, 'Payment does not match the reservation.');
      }
      const isReservationLive =
        transaction.status === 'RESERVED'
        && reservation?.status === 'RESERVED'
        && Date.parse(reservation.expiresAt) > Date.now();

      if (isReservationLive) {
        await idempotency(database, provider + ':' + paymentRef, userId, { related, amount, currency, mode: 'complete_reservation' }, async () => ({
          response: { success: true },
          sideEffects: linkedOrder
            ? {
                orderStatusUpdate: {
                  orderId: linkedOrder.orderId,
                  status: 'COLLECTION_CONFIRMED',
                  statusReason: `Confirmed via ${provider} callback ${paymentRef}.`
                }
              }
            : undefined
        }));
        await new RechargeService(database, liveGateway, transaction.userId).complete({
          agentReference: transaction.agentReference,
          confirmed: true,
          confirmationData: `${provider}:${paymentRef}`
        });
      } else if (transaction.status === 'SUCCESS') {
        res.json(eco ? { responseCode: '00', message: 'Already settled.' } : { success: true, message: 'Already settled.' });
        return;
      } else {
        // Late callback arrived AFTER reservation expired/cancelled/failed: NEVER fulfill expired utility/airtime!
        // Instead credit refundable funds into customer wallet with an audited exception record.
        await idempotency(database, provider + ':' + paymentRef, userId, { related, amount, currency, mode: 'late_expiry_refund' }, async () => ({
          response: { success: true, refundedToWallet: true },
          sideEffects: {
            balanceAdjustment: { userId, currency, delta: amount, accountTypeId: currency === 'USD' ? 3 : 1 },
            ...(linkedOrder
              ? {
                  orderStatusUpdate: {
                    orderId: linkedOrder.orderId,
                    status: 'REFUNDED' as const,
                    walletRefunded: true,
                    statusReason: `Late ${provider} confirmation after reservation ${transaction.status}; credited to wallet.`
                  }
                }
              : {})
          }
        }));
        await database.recordRecoveryException({
          id: `EXC-LATE-${provider}-${paymentRef}`,
          orderId: linkedOrder?.orderId,
          agentReference: transaction.agentReference,
          userId,
          category: 'LATE_PAYMENT_AFTER_EXPIRY',
          amount,
          currency,
          resolved: true,
          createdAt: nowIso,
          detail: `Late ${provider} payment ${paymentRef} arrived after reservation status ${reservation?.status ?? transaction.status}; credited customer wallet without fulfilling expired order.`
        });
      }
      res.json(eco ? { responseCode: '00', message: 'EcoCash payment reconciled' }
        : { success: true, message: 'OneMoney webhook reconciled' });
      return;
    }

    // Wallet deposit / standalone top-up callback: credits customer wallet in exact currency
    await idempotency(database, provider + ':' + paymentRef, userId, { related, amount, currency, mode: 'deposit' }, async () => ({
      response: { success: true },
      sideEffects: {
        balanceAdjustment: { userId, currency, delta: amount, accountTypeId: currency === 'USD' ? 3 : 1 },
        ...(linkedOrder
          ? {
              orderStatusUpdate: {
                orderId: linkedOrder.orderId,
                status: 'DELIVERED' as const,
                statusReason: `Deposit settled via ${provider} callback ${paymentRef}.`
              }
            }
          : {})
      }
    }));
    res.json(eco ? { responseCode: '00', message: 'EcoCash payment confirmed and settled into Hot Recharge ledger' }
      : { success: true, message: 'OneMoney webhook acknowledged' });
  });

  router.post('/ecocash', handlePayment('ecocash'));
  router.post('/onemoney', handlePayment('onemoney'));

  router.post('/initiate-payment', (req, res) => {
    const { method, phone, amount, currency, reference } = req.body ?? {};
    if (!method || !phone || !amount) throw new HttpError(400, 'Missing required payment initiation fields (method, phone, amount)');
    const id = reference || 'PAY-' + randomUUID();
    res.json({
      success: true, reference: id, method, phone, amount: Number(amount), currency: currency || 'USD',
      status: 'PENDING_USSD_APPROVAL',
      instruction: required ? 'Awaiting payment provider confirmation.' : 'A preview payment has been initiated.',
      pollUrl: '/api/webhooks/status/' + id
    });
  });
  router.get('/status/:reference', (_req, res) => {
    res.json({ success: true, status: 'PENDING_USSD_APPROVAL' });
  });
  return router;
}
