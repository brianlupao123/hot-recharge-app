import { Router } from 'express';
import { requireSession } from '../../middleware/authenticate';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { AppServices, isReconciler } from '../serviceContext';
import { reconciliationReport } from './controller';

export function healthRoutes() {
  const router = Router();
  router.get('/health', (_req, res) => {
    res.json({
      status: 'HEALTHY', service: 'HOT Recharge V3 API Gateway & Simulator',
      competition: 'Computer Society of Zimbabwe (CSZ) Hackathon 2026', author: 'Brian Lupao',
      uptimeSeconds: Math.floor(process.uptime()), timestamp: new Date().toISOString(),
      supportedProviders: ['ZETDC', 'Econet', 'NetOne', 'Telecel', 'TelOne', 'Nyaradzo'],
      paymentRails: ['EcoCash', 'OneMoney', 'InnBucks', 'Card', 'Wallet'], environment: process.env.NODE_ENV || 'production'
    });
  });
  return router;
}

export function adminRoutes(services: AppServices) {
  const router = Router();
  router.use(['/admin/reconciliation', '/database/stats', '/database/audit'], requireSession, (req, _res, next) => {
    if (!isReconciler(req, services)) throw new HttpError(403, 'Finance reconciliation access required.');
    next();
  });
  router.get('/admin/reconciliation', asyncHandler(async (_req, res) => {
    res.json({ success: true, ...await reconciliationReport(services) });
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
