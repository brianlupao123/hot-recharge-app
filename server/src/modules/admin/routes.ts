import { inPilotWindow } from '../../config/pilot';
import { Router } from 'express';
import { requireSession } from '../../middleware/authenticate';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { ReleaseBlockedError, type DatabaseReadiness } from '../../infrastructure/persistence/ledgerStore';
import { AppServices, isReconciler } from '../serviceContext';
import { reconciliationReport } from './controller';

export function healthRoutes(checkReadiness: () => Promise<DatabaseReadiness>, restricted: boolean,
  release: { revision: string | null; production: boolean; pilotEnabled: boolean }) {
  const router = Router();
  router.get('/health', (_req, res) => {
    res.json({
      release,
      status: 'HEALTHY',
      service: 'HOT Recharge V3 API Gateway & Simulator',
      competition: 'Computer Society of Zimbabwe (CSZ) Hackathon 2026',
      author: 'Brian Lupao',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      supportedProviders: ['ZETDC', 'Econet', 'NetOne', 'Telecel', 'TelOne', 'Nyaradzo'],
      paymentRails: restricted ? [] : ['EcoCash', 'OneMoney', 'InnBucks', 'Card', 'Wallet'],
      environment: restricted ? 'RESTRICTED' : 'SANDBOX'
    });
  });

  router.get('/ready', asyncHandler(async (_req, res) => {
    const readiness = await checkReadiness();
    res.status(readiness.ok ? 200 : 503).json({
      release,
      success: readiness.ok,
      status: readiness.ok ? 'READY' : 'DEGRADED',
      database: readiness,
      timestamp: new Date().toISOString()
    });
  }));

  return router;
}

export function adminRoutes(services: AppServices) {
  const router = Router();
  router.use(
    ['/admin/pilot', '/admin/reconciliation', '/admin/controls', '/admin/controls/purchases', '/admin/metrics', '/database/stats', '/database/audit'],
    requireSession,
    (req, _res, next) => {
      if (!isReconciler(req, services)) throw new HttpError(403, 'Finance reconciliation access required.');
      next();
    }
  );
  router.get('/admin/reconciliation', asyncHandler(async (_req, res) => {
    res.json({ success: true, ...await reconciliationReport(services) });
  }));
  router.get('/admin/pilot', asyncHandler(async (_req, res) => {
    const { pilot } = services.config;
    const [controls, queue, metrics] = await Promise.all([
      services.database.getSystemControls(), services.database.store.reviewQueue(), services.database.getOperationalMetrics()
    ]);
    res.json({
      success: true, controls, queue, metrics,
      policy: pilot ? {
        startsAt: pilot.startsAt, endsAt: pilot.endsAt, currency: pilot.currency, perOrderCents: pilot.perOrderCents,
        perOperatorCents: pilot.perOperatorCents, totalCents: pilot.totalCents,
        releaseId: pilot.releaseId, withinWindow: inPilotWindow(pilot),
        released: controls.pilotRelease === pilot.releaseId && !controls.purchasesPaused
      } : null
    });
  }));
  router.post('/admin/pilot/review', asyncHandler(async (req, res) => {
    const { kind, id, action, result, evidenceRef } = req.body ?? {};
    if (!['receipt', 'exception'].includes(kind) || !['claim', 'resolve'].includes(action) ||
        typeof id !== 'string' || !id || id.length > 512 ||
        (action === 'resolve' && (typeof result !== 'string' || typeof evidenceRef !== 'string'))) {
      throw new HttpError(400, 'A valid case, action and resolution evidence are required.');
    }
    const changed = await services.database.store.reviewCase({ kind, id, action, result, evidenceRef, actor: req.user!.id });
    if (!changed) throw new HttpError(409, 'Check ownership, evidence and case status.');
    res.json({ success: true });
  }));
  router.get('/admin/controls', asyncHandler(async (_req, res) => {
    const controls = await services.database.getSystemControls();
    res.json({ success: true, controls });
  }));
  router.post('/admin/controls/purchases', asyncHandler(async (req, res) => {
    const { purchasesPaused, reason } = req.body ?? {};
    if (typeof purchasesPaused !== 'boolean') {
      throw new HttpError(400, 'purchasesPaused (boolean) is required.');
    }
    if (reason !== undefined && reason !== null && typeof reason !== 'string') {
      throw new HttpError(400, 'reason must be a string when supplied.');
    }
    const cleanReason = typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 240) : null;
    const { pilot, restricted } = services.config;
    if (!purchasesPaused && restricted) {
      if (!pilot || !inPilotWindow(pilot) || pilot.approvalRef !== req.body.approvalRef ||
          pilot.fundingRef !== req.body.fundingRef) {
        throw new HttpError(403, 'Active pilot and matching approval and funding references required.');
      }
      const [metrics, queue, journal] = await Promise.all([
        services.database.getOperationalMetrics(),
        services.database.store.reviewQueue(),
        services.database.verifyLedgerJournal()
      ]);
      if (metrics.unresolvedRecoveryExceptions || metrics.pendingTransactions || queue.outstandingOrders ||
          metrics.activeReservations || metrics.pendingProviderEvents || queue.receipts.length ||
          journal.discrepancyCount > 0) {
        throw new HttpError(409, 'Reconcile outstanding payments before opening the pilot.');
      }
    }
    const controls = await services.database.setSystemControls({
      pilotRelease: purchasesPaused ? undefined : pilot?.releaseId,
      purchasesPaused,
      pauseReason: purchasesPaused ? cleanReason : null,
      updatedBy: req.user?.id ?? 'reconciler'
    }).catch(error => {
      if (error instanceof ReleaseBlockedError) throw new HttpError(409, 'Reconcile payments and retry when writers are idle.');
      throw error;
    });
    res.json({ success: true, controls });
  }));
  router.get('/admin/metrics', asyncHandler(async (_req, res) => {
    const [readiness, metrics] = await Promise.all([
      services.database.checkReadiness(),
      services.database.getOperationalMetrics()
    ]);
    const alerts = [...metrics.alerts];
    if (!readiness.ok) {
      alerts.unshift({
        code: 'DATABASE_DEGRADED',
        severity: 'CRITICAL',
        message: 'Primary PostgreSQL/ledger readiness check failed.'
      });
    }
    res.json({
      success: true,
      database: readiness,
      metrics: { ...metrics, alerts },
      timestamp: new Date().toISOString()
    });
  }));
  router.get('/database/stats', asyncHandler(async (_req, res) => {
    res.json({ success: true, database: await services.database.getStats() });
  }));
  router.get('/database/audit', asyncHandler(async (_req, res) => {
    const logs = await services.database.getAuditLogs(100);
    res.json({ success: true, count: logs.length, logs });
  }));
  return router;
}
