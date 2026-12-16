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
    const rawLimit = req.query.limit === undefined ? 50 : Number(req.query.limit);
    const rawOffset = req.query.offset === undefined ? 0 : Number(req.query.offset);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(Math.trunc(rawLimit), 500)) : 50;
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.trunc(rawOffset)) : 0;
    const fromIso = typeof req.query.from === 'string' && Number.isFinite(Date.parse(req.query.from)) ? new Date(req.query.from).toISOString() : undefined;
    const toIso = typeof req.query.to === 'string' && Number.isFinite(Date.parse(req.query.to)) ? new Date(req.query.to).toISOString() : undefined;
    const transactions = await requestDatabase(req, services).getTransactions(
      limit,
      req.user?.id,
      { offset, fromIso, toIso, nullUserOnly: !req.user }
    );
    res.json({ success: true, count: transactions.length, offset, limit, transactions });
  }));
  router.get('/fleet/meters', asyncHandler(async (req, res) => {
    const rows = req.user ? await requestDatabase(req, services).getUserFleetMeters(req.user.id, 50) : [];
    const meters = rows.map(item => ({
      meterNumber: item.meterNumber,
      customerName: item.customerName,
      currency: item.currency,
      lastAmount: item.lastAmount,
      lastRechargeAt: item.lastPurchaseAt
    }));
    res.json({ success: true, count: meters.length, meters });
  }));
  router.get(['/analytics', '/agent/metrics'], asyncHandler(async (req, res) => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Harare' }).format(new Date());
    const fromIso = typeof req.query.from === 'string' && Number.isFinite(Date.parse(req.query.from)) ? new Date(req.query.from).toISOString() : undefined;
    const toIso = typeof req.query.to === 'string' && Number.isFinite(Date.parse(req.query.to)) ? new Date(req.query.to).toISOString() : undefined;
    const agg = req.user
      ? await requestDatabase(req, services).getUserAgentMetrics(req.user.id, today, fromIso, toIso)
      : {
          transactionCount: 0,
          totalSettledCount: 0,
          todaySalesCount: 0,
          pendingCount: 0,
          failedCount: 0,
          settledUsd: 0,
          settledZig: 0,
          commissionsEarnedUsd: 0,
          commissionsEarnedZig: 0,
          byCategory: []
        };
    const metrics = {
      transactionCount: agg.transactionCount,
      successCount: agg.totalSettledCount,
      pendingCount: agg.pendingCount,
      failedCount: agg.failedCount,
      totalSpentUsd: agg.settledUsd,
      totalSpentZig: agg.settledZig,
      todaySalesCount: agg.todaySalesCount,
      commissionsEarnedUsd: agg.commissionsEarnedUsd,
      commissionsEarnedZig: agg.commissionsEarnedZig,
      byCategory: agg.byCategory,
      dateRange: fromIso || toIso ? { from: fromIso ?? null, to: toIso ?? null } : null,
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
