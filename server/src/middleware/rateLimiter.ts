import type { Request, RequestHandler } from 'express';
import type { DatabaseService } from '../services/database';

export interface RateLimiterOptions {
  database?: DatabaseService;
  resolveKey?: (req: Request) => string;
  skip?: (req: Request) => boolean;
}

const MAX_MEMORY_BUCKETS = 50_000;

export function rateLimiter(
  maxRequests: number,
  bucket = 'global',
  windowMs = 60_000,
  options: RateLimiterOptions = {}
): RequestHandler {
  const memoryBuckets = new Map<string, number[]>();

  const checkMemory = (key: string, now: number) => {
    for (const [entryKey, timestamps] of memoryBuckets) {
      if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= now - windowMs) {
        memoryBuckets.delete(entryKey);
      }
      if (memoryBuckets.size < MAX_MEMORY_BUCKETS) break;
    }
    while (memoryBuckets.size >= MAX_MEMORY_BUCKETS && !memoryBuckets.has(key)) {
      const oldest = memoryBuckets.keys().next().value;
      if (oldest !== undefined) memoryBuckets.delete(oldest);
      else break;
    }

    const active = (memoryBuckets.get(key) ?? []).filter(ts => ts > now - windowMs);
    if (active.length >= maxRequests) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((active[0] + windowMs - now) / 1000))
      };
    }
    active.push(now);
    memoryBuckets.set(key, active);
    return { allowed: true, retryAfterSeconds: Math.ceil(windowMs / 1000) };
  };

  return async (req, res, next) => {
    if (options.skip?.(req)) return next();

    const now = Date.now();
    const identity = options.resolveKey?.(req) ?? `ip:${req.ip || 'unknown'}`;
    const key = `${bucket}:${identity}`;

    if (options.database?.store.driver === 'postgres') {
      try {
        const readUserId = bucket === 'global' && req.method === 'GET' && identity.startsWith('user:')
          ? identity.slice(5) : undefined;
        const result = await options.database.consumeRateLimit(key, maxRequests, windowMs, now, readUserId);
        if (!result.allowed) {
          res.set('Retry-After', String(result.retryAfterSeconds)).status(429).json({
            success: false,
            error: `Too many requests. Wait ${result.retryAfterSeconds}s and retry.`,
            scope: bucket,
            retryAfter: result.retryAfterSeconds
          });
          return;
        }
        if (readUserId && result.sessionUser !== undefined) {
          req.sessionLookup = { id: readUserId, user: result.sessionUser };
        }
        return next();
      } catch {
        // A fresh process-local quota would let separate replicas independently
        // admit requests while the shared ledger is unreachable.
        res.set('Retry-After', '5').status(503).json({
          success: false, code: 'RATE_LIMIT_UNAVAILABLE', phase: 'PRE_DISPATCH',
          error: 'Request checks temporarily unavailable. Please try again later.'
        });
        return;
      }
    }

    const local = checkMemory(key, now);
    if (!local.allowed) {
      res.set('Retry-After', String(local.retryAfterSeconds)).status(429).json({
        success: false,
        error: `Too many requests. Wait ${local.retryAfterSeconds}s and retry.`,
        scope: bucket,
        retryAfter: local.retryAfterSeconds
      });
      return;
    }
    return next();
  };
}
