import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { DatabaseService } from '../services/database';

export function piiAuditLogger(database: DatabaseService): RequestHandler {
  return (req, res, next) => {
    const start = performance.now();
    res.on('finish', () => {
      const pattern = req.route?.path;
      void database.logAudit({
        id: randomUUID(),
        timestamp: new Date().toISOString(),
        endpoint: typeof pattern === 'string' ? req.baseUrl + pattern : '/api',
        method: req.method,
        statusCode: res.statusCode,
        correlationId: res.locals.correlationId,
        durationMs: Math.round(performance.now() - start)
      }).catch(() => console.error('[Gateway] Audit write failed', { correlationId: res.locals.correlationId }));
    });
    next();
  };
}
