import type { RequestHandler } from 'express';
import type { DbUser } from '../domain/entities/ledger';
import { withoutPinSecrets } from '../infrastructure/persistence/ledgerStore';
import type { DatabaseService } from '../services/database';
import { verifyToken } from '../modules/auth/service';
import { asyncHandler, HttpError } from './errorHandler';

declare global {
  namespace Express {
    interface Request {
      user?: DbUser;
      sessionLookup?: { id: string; user: DbUser | null };
    }
  }
}

export function authenticate(database: DatabaseService, secret: string, maxAgeSeconds?: number): RequestHandler {
  return asyncHandler(async (req, _res, next) => {
    const header = req.get('Authorization');
    if (!header) return next();
    const token = /^Bearer ([^\s]+)$/i.exec(header)?.[1];
    const id = token && verifyToken(token, secret, maxAgeSeconds);
    if (!id) throw new HttpError(401, 'Invalid or expired session token.');
    // Never bypass signature or expiry checks. Only reuse a lookup made for
    // this subject on this request, never a previous request's wallet.
    const user = req.sessionLookup?.id === id ? req.sessionLookup.user : await database.getUserById(id);
    if (!user || user.id !== id || user.disabledAt) throw new HttpError(401, 'Invalid or expired session token.');
    req.user = withoutPinSecrets(user);
    next();
  });
}

export const requireSession: RequestHandler = (req, _res, next) => {
  if (!req.user) throw new HttpError(401, 'Unauthorized. Token required.');
  next();
};
