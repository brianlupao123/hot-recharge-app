import { auditSafeId } from './correlationId';
import type { RequestHandler } from 'express';
import type { DatabaseService } from '../services/database';

export function piiAuditLogger(database: DatabaseService): RequestHandler {
  return (req, res, next) => {
    const start = performance.now();
    const persist = async () => {
      const pattern = req.route?.path;
      await database.logAudit({
        id: auditSafeId(),
        timestamp: new Date().toISOString(),
        endpoint: typeof pattern === 'string' ? req.baseUrl + pattern : '/api',
        method: req.method,
        statusCode: res.statusCode,
        correlationId: res.locals.correlationId,
        durationMs: Math.round(performance.now() - start)
      });
    };
    const failed = () => console.error('[Gateway] Audit write failed', { correlationId: res.locals.correlationId });
    let started = false;
    // Only delay successful, signed-in PostgreSQL GETs. Never turn a
    // committed payment into an apparent failure if logging goes down.
    if (req.method === 'GET' && req.sessionLookup) {
      const json = res.json.bind(res);
      res.json = body => {
        if (res.statusCode !== 200 || !req.user) return json(body);
        if (started) return res;
        started = true;
        void persist().then(() => {
          if (!res.destroyed) json(body);
        }, () => {
          failed();
          if (res.destroyed) return;
          res.status(503).set('Retry-After', '5');
          json({ success: false, code: 'AUDIT_UNAVAILABLE', error: 'Read temporarily unavailable. Please retry later.' });
        }).catch(next);
        return res;
      };
    }
    res.once('finish', () => {
      if (!started) void persist().catch(failed);
    });
    next();
  };
}
