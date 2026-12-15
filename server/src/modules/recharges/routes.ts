import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { Money } from '../../domain/value-objects/Money';
import { validate } from '../../middleware/validate';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { AppServices, requestGateway, requestDatabase } from '../serviceContext';
import { batchSchema, completeSchema, rechargeSchema } from './schema';
import { RechargeService } from './service';

export function rechargeRoutes(services: AppServices) {
  const router = Router();
  const serviceFor = (req: Parameters<typeof requestGateway>[0], debit = false) => new RechargeService(
    requestDatabase(req, services), requestGateway(req, services, debit), req.user?.id
  );

  router.post('/recharge', validate(rechargeSchema), asyncHandler(async (req, res) => {
    res.json(await serviceFor(req, true).submit(res.locals.input));
  }));
  router.post('/recharge/reserve', validate(rechargeSchema), asyncHandler(async (req, res) => {
    res.json(await serviceFor(req, true).submit(res.locals.input, true));
  }));
  router.post('/recharge/complete', validate(completeSchema), asyncHandler(async (req, res) => {
    res.json(await serviceFor(req, true).complete(res.locals.input));
  }));
  router.post('/recharge/batch', validate(batchSchema), asyncHandler(async (req, res) => {
    const service = serviceFor(req, true);
    const results = [];
    for (const input of res.locals.input) {
      try { results.push(await service.submit(input)); }
      catch (error) {
        if (!(error instanceof HttpError) || error.status >= 500) throw error;
        results.push({ success: false, agentReference: input.agentReference, error: error.message });
      }
    }
    res.json({ success: results.every(result => result.success), count: results.length, results });
  }));
  router.get('/transactions/:reference', asyncHandler(async (req, res) => {
    const transaction = await serviceFor(req).transaction(req.params.reference);
    res.json({ success: true, transaction });
  }));
  router.get('/transactions', asyncHandler(async (req, res) => {
    const transactions = await ownTransactions(services, req, 100);
    res.json({ success: true, count: transactions.length, transactions });
  }));
  router.get('/fleet/meters', asyncHandler(async (req, res) => {
    const transactions = await ownTransactions(services, req);
    const meters = new Map();
    for (const row of transactions) {
      if (row.status === 'SUCCESS' && [24, 41].includes(row.productId) && !meters.has(row.target)) {
        meters.set(row.target, { meterNumber: row.target, customerName: row.customerName, lastRechargeAt: row.timestamp });
      }
    }
    res.json({ success: true, count: meters.size, meters: [...meters.values()] });
  }));
  router.get(['/analytics', '/agent/metrics'], asyncHandler(async (req, res) => {
    const transactions = await ownTransactions(services, req);
    const settled = transactions.filter(item => item.status === 'SUCCESS');
    const pendingCount = transactions.filter(item => item.status === 'PENDING' || item.status === 'RESERVED').length;
    const total = (currency: 'USD' | 'ZiG') => settled.filter(row => row.currency === currency)
      .reduce((sum, row) => sum + Money.minorUnits(row.amount), 0) / 100;
    const harareDay = (iso: string) => {
      try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Harare' }).format(new Date(iso)); }
      catch { return ''; }
    };
    const today = harareDay(new Date().toISOString());
    const todaySalesCount = settled.filter(row => harareDay(row.timestamp) === today).length;
    const commissionBps = (productId: number) => {
      if ([24, 41].includes(productId)) return 150; // 1.5%
      if ([30, 31, 32, 33, 40].includes(productId)) return 200; // 2.0%
      if ([15, 42].includes(productId)) return 0;
      return 250; // 2.5% airtime/bundles/PINs
    };
    const commissionTotal = (currency: 'USD' | 'ZiG') => settled.filter(row => row.currency === currency)
      .reduce((sum, row) => sum + Math.round(Money.minorUnits(row.amount) * commissionBps(row.productId) / 10_000), 0) / 100;
    const metrics = {
      transactionCount: transactions.length,
      successCount: settled.length,
      pendingCount,
      failedCount: transactions.filter(row => row.status === 'FAILED').length,
      totalSpentUsd: total('USD'),
      totalSpentZig: total('ZiG'),
      todaySalesCount,
      commissionsEarnedUsd: commissionTotal('USD'),
      commissionsEarnedZig: commissionTotal('ZiG'),
      tillNumber: req.user ? 'TILL-' + req.user.id.slice(-6).toUpperCase() : null
    };
    res.json(req.path === '/analytics' ? { success: true, analytics: metrics } : { success: true, metrics });
  }));
  router.post('/payments/initiate', asyncHandler(async (req, res) => {
    const { amount, currency, phoneNumber, paymentMethod, rechargeReference, purpose } = req.body ?? {};
    try { Money.recharge(amount, currency); }
    catch (error) { throw new HttpError(400, (error as Error).message); }
    if (typeof phoneNumber !== 'string' || !phoneNumber.trim()
        || !['EcoCash', 'OneMoney', 'InnBucks', 'Card', 'Wallet'].includes(paymentMethod)) throw new HttpError(400, 'Invalid payment details.');
    const preview = requestGateway(req, services).getAuthStatus().mode === 'SANDBOX_FALLBACK';
    const database = requestDatabase(req, services);
    if (rechargeReference !== undefined) {
      if (typeof rechargeReference !== 'string') throw new HttpError(400, 'Invalid recharge reference.');
      const transaction = await database.getTransactionByReference(rechargeReference);
      if (!transaction || transaction.userId !== req.user?.id || transaction.status !== 'RESERVED'
          || transaction.amount !== amount || transaction.currency !== currency) {
        throw new HttpError(409, 'Payment must match an active reservation.');
      }
    }
    if (purpose === 'deposit' && preview && !services.config.production && req.user && database === services.database) {
      await database.depositUserBalance(req.user.id, amount, currency);
    }
    res.json({
      success: true, paymentReference: 'PAY-' + randomUUID(), status: preview && (purpose !== 'deposit' || (!services.config.production && req.user && database === services.database)) ? 'SUCCESS' : 'PENDING',
      promptSentTo: phoneNumber,
      message: preview && (purpose !== 'deposit' || (!services.config.production && req.user && database === services.database))
        ? `Preview payment of ${currency} ${amount.toFixed(2)} recorded.`
        : 'Awaiting payment provider confirmation.'
    });
  }));
  return router;
}

function ownTransactions(services: AppServices, req: Parameters<typeof requestGateway>[0], limit = Infinity) {
  return requestDatabase(req, services).store.read(state => state.transactions.filter(item => item.userId === req.user?.id).slice(0, limit));
}
