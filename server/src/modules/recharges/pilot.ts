import type { Request } from 'express';
import { inPilotWindow } from '../../config/pilot';
import { Money } from '../../domain/value-objects/Money';
import type { RechargeRequest } from '../../domain/entities/hotV3';
import { HttpError } from '../../middleware/errorHandler';
import { isLiveOperator, type AppServices } from '../serviceContext';

export function pilotAvailable(services: AppServices, req: Request, release?: string): boolean {
  const { pilot } = services.config;
  return Boolean(pilot && pilot.releaseId === release && inPilotWindow(pilot) && isLiveOperator(req, services) &&
    services.liveGateway.getAuthStatus().mode === 'LIVE_HOT_V3');
}

export function authorizeRecharge(services: AppServices, req: Request,
  input?: RechargeRequest & { paymentMethod?: string }) {
  if (!services.config.restricted) return;
  if (!req.user) throw new HttpError(401, 'Sign in before making a purchase.');
  if (!isLiveOperator(req, services)) throw new HttpError(403, 'Purchases are restricted to approved operators.');
  const policy = services.config.pilot;
  if (!policy || !inPilotWindow(policy) || services.liveGateway.getAuthStatus().mode !== 'LIVE_HOT_V3') {
    throw new HttpError(403, 'Real-money purchases are locked.', { code: 'PILOT_LOCKED', phase: 'PRE_DISPATCH' });
  }
  if (!input || !input.agentReference || input.rechargeOptions?.makeReservation ||
      (input.paymentMethod ?? 'Wallet') !== 'Wallet' || input.currency !== policy.currency ||
      !policy.productIds.includes(input.productId) || !policy.targets.includes(input.target) ||
      Money.minorUnits(input.amount) > policy.perOrderCents) {
    throw new HttpError(403, 'This order is outside the approved wallet pilot.', { code: 'PILOT_SCOPE', phase: 'PRE_DISPATCH' });
  }
}
