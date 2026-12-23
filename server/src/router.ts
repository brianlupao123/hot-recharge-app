import { requireSession } from './middleware/authenticate';
import { Router } from 'express';
import { authenticate } from './middleware/authenticate';
import { piiAuditLogger } from './middleware/piiAuditLogger';
import { accountRoutes } from './modules/accounts/routes';
import { adminRoutes, healthRoutes } from './modules/admin/routes';
import { publicAuthRoutes, privateAuthRoutes } from './modules/auth/routes';
import { assistantRoutes } from './modules/assistant/routes';
import { catalogRoutes } from './modules/catalog/routes';
import { customerRoutes } from './modules/customers/routes';
import { fiscalRoutes } from './modules/fiscal/routes';
import { webhookRoutes } from './modules/fiscal/webhooks';
import { rechargeRoutes } from './modules/recharges/routes';
import type { AppServices } from './modules/serviceContext';

export function apiRouter(services: AppServices) {
  const router = Router();
  const lifetime = services.config.restricted ? 15 * 60 : undefined;

  router.use(healthRoutes(() => services.database.checkReadiness(), services.config.restricted, {
    revision: services.config.revision,
    production: services.config.production,
    pilotEnabled: Boolean(services.config.pilot)
  }));
  router.use(piiAuditLogger(services.database));
  router.use('/auth', publicAuthRoutes(services.database, services.sessionSecret, lifetime));
  router.use('/webhooks', webhookRoutes(services));

  router.use(authenticate(services.database, services.sessionSecret, lifetime));
  router.use('/auth', privateAuthRoutes());
  if (services.config.restricted) router.use('/v3', requireSession);
  router.use('/v3', accountRoutes(services), catalogRoutes(services), customerRoutes(services),
    rechargeRoutes(services), fiscalRoutes(services), adminRoutes(services), assistantRoutes(services));
  return router;
}
