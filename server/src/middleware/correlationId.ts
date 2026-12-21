import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import { maskPii } from '../infrastructure/security/piiMasker';

// The last twelve characters of a UUID can resemble a phone number.
// Never emit an identifier that would change when the log is sanitized.
export function auditSafeId(requested?: string) {
  if (requested && /^[A-Za-z0-9._-]{1,80}$/.test(requested) && maskPii(requested) === requested) return requested;
  let id = randomUUID();
  while (maskPii(id) !== id) id = randomUUID();
  return id;
}

export const correlationId: RequestHandler = (req, res, next) => {
  const requested = req.get('X-Correlation-Id');
  res.locals.correlationId = auditSafeId(requested);
  res.set('X-Correlation-Id', res.locals.correlationId);
  next();
};
