export type ConnectivityState = 'checking' | 'online' | 'throttled' | 'degraded' | 'offline';

export interface ConnectivitySnapshot {
  state: ConnectivityState;
  retryAfterSeconds: number;
  consecutiveFailures: number;
  lastCheckedAt: number | null;
}

export const CONNECTIVITY_BASE_MS = 60_000;
export const CONNECTIVITY_MAX_MS = 300_000;
export const CONNECTIVITY_JITTER_RATIO = 0.25;

export function parseRetryAfterSeconds(header: string | null | undefined, now = Date.now()): number | null {
  if (!header) return null;
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) return Math.max(1, Math.min(Number(trimmed), 600));
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) return Math.max(1, Math.min(Math.ceil((dateMs - now) / 1000), 600));
  return null;
}

export function nextConnectivityDelayMs(
  state: ConnectivityState,
  consecutiveFailures: number,
  retryAfterSeconds = 0,
  random = Math.random
): number {
  const clampedRandom = Math.max(0, Math.min(1, random()));
  const applyJitter = (base: number) => {
    const spread = base * CONNECTIVITY_JITTER_RATIO;
    return Math.round(base - spread + spread * 2 * clampedRandom);
  };

  if (state === 'throttled' && retryAfterSeconds > 0) {
    return Math.max(CONNECTIVITY_BASE_MS, Math.min(retryAfterSeconds * 1000, CONNECTIVITY_MAX_MS)) + Math.round(clampedRandom * 5_000);
  }
  if (state === 'online' || state === 'checking') {
    return applyJitter(CONNECTIVITY_BASE_MS * 2);
  }
  const exponent = Math.max(0, Math.min(consecutiveFailures - 1, 3));
  const backoff = Math.min(CONNECTIVITY_BASE_MS * 2 ** exponent, CONNECTIVITY_MAX_MS);
  return Math.min(CONNECTIVITY_MAX_MS, Math.max(CONNECTIVITY_BASE_MS / 2, applyJitter(backoff)));
}

export function classifyProbeError(status: number | null, retryAfterHeader?: string | null, now = Date.now()): {
  state: ConnectivityState;
  retryAfterSeconds: number;
} {
  if (status === 429) {
    return { state: 'throttled', retryAfterSeconds: parseRetryAfterSeconds(retryAfterHeader, now) ?? 60 };
  }
  if (status === 502 || status === 503 || status === 504) {
    return { state: 'degraded', retryAfterSeconds: parseRetryAfterSeconds(retryAfterHeader, now) ?? 60 };
  }
  if (status !== null && status >= 400) {
    // Any other HTTP response proves the gateway itself is reachable.
    return { state: 'online', retryAfterSeconds: 0 };
  }
  return { state: 'offline', retryAfterSeconds: 0 };
}
