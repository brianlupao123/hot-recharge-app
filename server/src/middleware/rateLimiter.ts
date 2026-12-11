import type { RequestHandler } from 'express';

export function rateLimiter(limit: number, scope: string, windowMs = 60_000, now = Date.now): RequestHandler {
  const buckets = new Map<string, number[]>();
  let nextSweep = 0;
  return (req, res, next) => {
    const timestamp = now();
    if (timestamp >= nextSweep) {
      for (const [key, requests] of buckets) {
        if (requests.at(-1)! <= timestamp - windowMs) buckets.delete(key);
      }
      nextSweep = timestamp + windowMs;
    }
    const ip = req.ip ?? 'unknown';
    const requests = (buckets.get(ip) ?? []).filter(time => time > timestamp - windowMs);
    if (requests.length >= limit || (!buckets.has(ip) && buckets.size >= 10_000)) {
      const retryAfter = Math.max(1, Math.ceil(((requests[0] ?? timestamp) + windowMs - timestamp) / 1000));
      res.set('Retry-After', String(retryAfter)).status(429).json({
        success: false, scope, error: `Rate limit exceeded on ${scope}. Please retry after ${retryAfter} seconds.`
      });
      return;
    }
    requests.push(timestamp);
    buckets.set(ip, requests);
    next();
  };
}
