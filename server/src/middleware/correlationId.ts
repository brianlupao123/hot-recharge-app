import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

export const correlationId: RequestHandler = (req, res, next) => {
  const requested = req.get('X-Correlation-Id');
  res.locals.correlationId = requested && /^[A-Za-z0-9._-]{1,80}$/.test(requested) ? requested : randomUUID();
  res.set('X-Correlation-Id', res.locals.correlationId);
  next();
};
