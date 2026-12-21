import { createHmac, randomUUID } from 'node:crypto';
import { Router } from 'express';
import { Money } from '../../domain/value-objects/Money';
import { getPaymentProviderAdapter, listPaymentProviderAvailability } from '../../infrastructure/payments/paymentProviderRegistry';
import { validate } from '../../middleware/validate';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { AppServices, requestGateway, requestDatabase } from '../serviceContext';
import { authorizeRecharge, pilotAvailable } from './pilot';
import { batchSchema, completeSchema, rechargeSchema } from './schema';
import { RechargeService } from './service';

const harareDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Harare' });

export function rechargeRoutes(services: AppServices) {
  const router = Router();
  const serviceFor = (req: Parameters<typeof requestGateway>[0], debit = false) => new RechargeService(
    requestDatabase(req, services), requestGateway(req, services, debit), req.user?.id
  );

  router.post('/recharge', validate(rechargeSchema), asyncHandler(async (req, res) => {
    authorizeRecharge(services, req, res.locals.input);
    res.json(await serviceFor(req, true).submit(res.locals.input));
  }));
  router.post('/recharge/reserve', validate(rechargeSchema), asyncHandler(async (req, res) => {
    authorizeRecharge(services, req);
    res.json(await serviceFor(req, true).submit(res.locals.input, true));
  }));
  router.post('/recharge/complete', validate(completeSchema), asyncHandler(async (req, res) => {
    authorizeRecharge(services, req);
    res.json(await serviceFor(req, true).complete(res.locals.input));
  }));
  router.post('/recharge/batch', validate(batchSchema), asyncHandler(async (req, res) => {
    authorizeRecharge(services, req);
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
    const today = harareDay.format(new Date());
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
          zesaTotalUsd: 0,
          airtimeTotalUsd: 0,
          bundlesTotalUsd: 0,
          teloneTotal: { USD: 0, ZiG: 0 },
          nyaradzoTotal: { USD: 0, ZiG: 0 },
          monthlySavingsLifeline: 0,
          topMeter: 'No settled meter purchases',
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
      zesaTotalUsd: agg.zesaTotalUsd,
      airtimeTotalUsd: agg.airtimeTotalUsd,
      bundlesTotalUsd: agg.bundlesTotalUsd,
      teloneTotal: agg.teloneTotal,
      nyaradzoTotal: agg.nyaradzoTotal,
      monthlySavingsLifeline: agg.monthlySavingsLifeline,
      topMeter: agg.topMeter,
      byCategory: agg.byCategory,
      dateRange: fromIso || toIso ? { from: fromIso ?? null, to: toIso ?? null } : null,
      tillNumber: req.user ? 'TILL-' + req.user.id.slice(-6).toUpperCase() : null
    };
    res.json(req.path === '/analytics' ? { success: true, analytics: metrics } : { success: true, metrics });
  }));
  router.get('/payments/methods', asyncHandler(async (req, res) => {
    const preview = !services.config.production && services.liveGateway.getAuthStatus().mode === 'SANDBOX_FALLBACK';
    const methods = listPaymentProviderAvailability(services.config, preview);
    const { purchasesPaused: paused, pilotRelease } = await services.database.getSystemControls();
    const open = pilotAvailable(services, req, pilotRelease);
    if (services.config.restricted && open) {
      Object.assign(methods.find(row => row.method === 'Wallet')!, { available: true, mode: 'LIVE_PROVIDER', reason: undefined });
    }
    if (paused) {
      for (const row of methods) { row.available = false; row.reason = 'Purchases are paused.'; }
    }
    res.json({
      success: true, paused, methods,
      mode: services.config.restricted ? (open ? 'WALLET_PILOT' : 'LOCKED') : preview ? 'SANDBOX_FALLBACK' : 'LIVE_HOT_V3'
    });
  }));

  router.post('/payments/initiate', asyncHandler(async (req, res) => {
    const { amount, currency, phoneNumber, paymentMethod, rechargeReference, purpose, idempotencyKey } = req.body ?? {};
    try { Money.recharge(amount, currency); }
    catch (error) { throw new HttpError(400, (error as Error).message); }
    if (typeof phoneNumber !== 'string' || !phoneNumber.trim()
        || !['EcoCash', 'OneMoney', 'InnBucks', 'Card', 'Wallet'].includes(paymentMethod)) {
      throw new HttpError(400, 'Invalid payment details.');
    }

    const preview = !services.config.production && services.liveGateway.getAuthStatus().mode === 'SANDBOX_FALLBACK';
    if (!preview || paymentMethod === 'Wallet') {
      throw new HttpError(503, 'External collections are unavailable. No collection was initiated.',
        { code: 'COLLECTION_UNAVAILABLE', phase: 'PRE_DISPATCH', retryable: false });
    }
    const adapter = getPaymentProviderAdapter(paymentMethod);
    const availability = adapter?.getAvailability(services.config, preview);
    if (!adapter || !availability?.available || availability.mode !== 'SANDBOX_SIMULATED') {
      throw new HttpError(503, availability?.reason || `${paymentMethod} is unavailable in this environment.`);
    }

    const database = requestDatabase(req, services);
    const controls = await database.getSystemControls();
    if (controls.purchasesPaused) {
      throw new HttpError(
        503,
        controls.pauseReason || 'New payment initiations are temporarily paused while pending transactions and refunds reconcile.',
        { code: 'PURCHASES_PAUSED', retryable: true, phase: 'PRE_DISPATCH' }
      );
    }
    await database.expireStaleReservations(new Date().toISOString());

    const resolvedPurpose: 'deposit' | 'recharge_settlement' = rechargeReference !== undefined ? 'recharge_settlement' : 'deposit';
    if (purpose !== undefined && purpose !== resolvedPurpose) throw new HttpError(400, 'Conflicting payment purpose.');
    if (idempotencyKey !== undefined && (typeof idempotencyKey !== 'string' || !idempotencyKey.trim() ||
        idempotencyKey.trim().length > 96 || idempotencyKey.includes('\0'))) {
      throw new HttpError(400, 'Invalid payment reference.');
    }
    if (rechargeReference !== undefined) {
      if (typeof rechargeReference !== 'string') throw new HttpError(400, 'Invalid recharge reference.');
      const [transaction, reservation] = await Promise.all([
        database.getTransactionByReference(rechargeReference),
        database.getReservation(rechargeReference)
      ]);
      if (!transaction || transaction.userId !== req.user?.id || transaction.status !== 'RESERVED'
          || reservation?.status !== 'RESERVED' || Date.parse(reservation.expiresAt) <= Date.now()
          || transaction.amount !== amount || transaction.currency !== currency) {
        throw new HttpError(409, 'Payment must match an active, unexpired reservation.');
      }
    }

    const paymentReference = 'PAY-' + (idempotencyKey?.trim() || randomUUID());
    const sandboxPayerTag = createHmac('sha256', services.sessionSecret)
      .update(JSON.stringify([paymentReference, phoneNumber.trim(), purpose ?? null])).digest('hex');

    const nowIso = new Date().toISOString();
    const canSettleSandboxDeposit = purpose === 'deposit' && resolvedPurpose === 'deposit' && !!req.user && database === services.database;
    const baseOrder = {
      sandboxPayerTag,
      orderId: paymentReference,
      agentReference: rechargeReference ? `PAY-${rechargeReference}-${paymentReference}` : paymentReference,
      userId: req.user?.id,
      purpose: resolvedPurpose,
      paymentMethod,
      amount,
      currency,
      accountTypeId: (currency === 'USD' ? 3 : 1) as 1 | 3,
      rechargeReference: typeof rechargeReference === 'string' ? rechargeReference : undefined,
      walletDebited: false,
      walletRefunded: false,
      createdAt: nowIso
    };
    // This adapter only computes a simulated result. A real provider would
    // require durable intent before dispatch and must never use this path.

    const collection = await adapter.initiateCollection(
      { orderId: paymentReference, amount, currency, phoneNumber: phoneNumber.trim(), purpose: resolvedPurpose },
      services.config,
      preview
    );

    const orderStatus = !collection.accepted || collection.status === 'FAILED'
      ? 'FAILED'
      : collection.status === 'SUCCESS'
        ? (resolvedPurpose === 'deposit' ? (canSettleSandboxDeposit ? 'DELIVERED' : 'COLLECTION_PENDING') : 'COLLECTION_CONFIRMED')
        : 'COLLECTION_PENDING';

    const result = await database.recordSandboxCollection({
      ...baseOrder,
      status: orderStatus,
      providerReference: collection.providerReference,
      updatedAt: new Date().toISOString(),
      statusReason: collection.message
    });

    if (result === 'paused') {
      throw new HttpError(503, 'Purchases are paused.', { code: 'PURCHASES_PAUSED', retryable: true, phase: 'PRE_DISPATCH' });
    }
    if (result === 'duplicate') {
      const existingOrder = await database.getPaymentOrder(paymentReference);
      if (!existingOrder || existingOrder.orderId !== paymentReference || existingOrder.sandboxPayerTag !== sandboxPayerTag ||
          existingOrder.userId !== req.user?.id || existingOrder.amount !== amount ||
          existingOrder.currency !== currency || existingOrder.paymentMethod !== paymentMethod ||
          existingOrder.rechargeReference !== rechargeReference || existingOrder.purpose !== resolvedPurpose) {
        throw new HttpError(409, 'Payment reference is already in use.');
      }
      res.json({
        success: existingOrder.status !== 'FAILED' && existingOrder.status !== 'EXPIRED',
        idempotent: true,
        paymentReference: existingOrder.orderId,
        status: existingOrder.status === 'DELIVERED' || existingOrder.status === 'COLLECTION_CONFIRMED' ? 'SUCCESS' : existingOrder.status === 'FAILED' ? 'FAILED' : 'PENDING',
        promptSentTo: phoneNumber,
        message: existingOrder.statusReason || 'Replayed existing payment initiation.'
      });
      return;
    }

    const immediateSuccess = orderStatus === 'DELIVERED' || orderStatus === 'COLLECTION_CONFIRMED';
    res.json({
      success: orderStatus !== 'FAILED',
      paymentReference,
      status: immediateSuccess ? 'SUCCESS' : orderStatus === 'FAILED' ? 'FAILED' : 'PENDING',
      promptSentTo: phoneNumber,
      message: immediateSuccess
        ? `Preview payment of ${currency} ${amount.toFixed(2)} recorded.`
        : collection.message || 'Awaiting payment provider confirmation.'
    });
  }));
  return router;
}
