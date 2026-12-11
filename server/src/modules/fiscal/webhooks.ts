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
    const status = eco ? body.transactionStatus : body.status;
    const paid = eco ? ['COMPLETED', 'PAID'].includes(status) : ['SUCCESS', '00'].includes(status);
    if (!paid) {
      res.json(eco ? { responseCode: '01', message: 'Status recorded' } : { success: true, message: 'OneMoney webhook acknowledged' });
      return;
    }
    const paymentRef = eco ? body.referenceCode : body.reference;
    const related = eco ? body.clientCorrelator : body.agentReference;
    const amount = Number(body.amount);
    const currency = body.currency === 'ZWG' ? 'ZiG' : body.currency;
    try { Money.recharge(amount, currency); }
    catch { throw new HttpError(400, 'Invalid payment amount or currency.'); }
    if (typeof paymentRef !== 'string' || !paymentRef || paymentRef.length > 128) throw new HttpError(400, 'Payment reference is required.');
    const transaction = typeof related === 'string' ? await database.getTransactionByReference(related) : undefined;
    const userId = transaction?.userId ?? body.userId ?? (!required ? 'USR-AU-001' : undefined);
    if (typeof userId !== 'string' || !await database.getUserById(userId)) throw new HttpError(400, 'Payment recipient is required.');
    if (transaction && (transaction.amount !== amount || transaction.currency !== currency)) throw new HttpError(400, 'Payment does not match the reservation.');

    await idempotency(database, provider + ':' + paymentRef, userId, { related, amount, currency }, async () => ({
      response: { success: true },
      apply: state => {
        const user = state.users.find(item => item.id === userId)!;
        const key = currency === 'USD' ? 'walletBalanceUsd' : 'walletBalanceZig';
        user[key] = (Money.minorUnits(user[key]) + Money.minorUnits(amount)) / 100;
        user.stockBalances ??= [user.walletBalanceZig, 0, user.walletBalanceUsd, 0];
        user.stockBalances[currency === 'USD' ? 2 : 0] = user[key];
      }
    }));
    if (transaction?.status === 'RESERVED') {
      await new RechargeService(database, liveGateway, transaction.userId).complete({ agentReference: transaction.agentReference, confirmed: true, confirmationData: undefined });
    }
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
