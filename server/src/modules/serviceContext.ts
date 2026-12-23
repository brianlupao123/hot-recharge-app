import type { Config } from '../config';
import type { HotRechargeV3Adapter } from '../infrastructure/hot-v3/hotRechargeV3Adapter';
import type { DatabaseService } from '../services/database';
import type { Request } from 'express';
import { HttpError } from '../middleware/errorHandler';

export interface AppServices {
  config: Config;
  database: DatabaseService;
  previewDatabase: DatabaseService;
  liveGateway: HotRechargeV3Adapter;
  previewGateway: HotRechargeV3Adapter;
  sessionSecret: string;
}

export function isReconciler(req: Request, services: AppServices) {
  return Boolean(req.user && (services.config.reconciliationUsers.has(req.user.id)
    || (!services.config.production && req.user.canReconcile)));
}

export function isLiveOperator(req: Request, services: AppServices) {
  return Boolean(req.user && services.config.liveOperatorUsers.has(req.user.id));
}

export function requestGateway(req: Request, services: AppServices, debit = false) {
  if (services.liveGateway.getAuthStatus().mode !== 'LIVE_HOT_V3') return services.liveGateway;
  if (req.user && services.config.liveOperatorUsers.has(req.user.id)) return services.liveGateway;
  if (req.user && debit) throw new HttpError(403, 'Live recharge access is restricted to authorized operators.');
  return services.previewGateway;
}

export function requestDatabase(req: Request, services: AppServices) {
  if (services.config.restricted) return services.database;
  return requestGateway(req, services) === services.previewGateway ? services.previewDatabase : services.database;
}
