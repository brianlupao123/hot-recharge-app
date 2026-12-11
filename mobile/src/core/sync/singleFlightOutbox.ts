const inflight = new Map<string, Promise<number>>();

export function syncOnce(scope: string, run: () => Promise<number>): Promise<number> {
  const existing = inflight.get(scope);
  if (existing) return existing;
  const next = Promise.resolve().then(run).finally(() => inflight.delete(scope));
  inflight.set(scope, next);
  return next;
}
