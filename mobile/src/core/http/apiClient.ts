import { randomUUID } from 'expo-crypto';
import { API_V3_BASE_URL, AUTH_BASE_URL, SERVER_ROOT_URL } from '../config/endpoints';
import { expireSession, getSession } from '../storage/secureSessionStore';

export class TransportError extends Error {
  readonly code = 'UPSTREAM_UNCERTAIN';
}
export class HttpError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly retryAfter: string | null,
    public readonly code?: string,
    public readonly retryable?: boolean,
    public readonly phase?: string
  ) {
    super(message);
  }
}

export type GatewayNetworkEvent = { kind: 'ok' } | { kind: 'http_error'; status: number; retryAfter: string | null } | { kind: 'offline' };
type NetworkListener = (event: GatewayNetworkEvent) => void;
const networkListeners = new Set<NetworkListener>();

export function subscribeGatewayNetwork(listener: NetworkListener): () => void {
  networkListeners.add(listener);
  return () => {
    networkListeners.delete(listener);
  };
}

function emitNetwork(event: GatewayNetworkEvent) {
  for (const listener of networkListeners) listener(event);
}

function errorMessage(data: unknown) {
  if (typeof data === 'string') return data;
  if (!data || typeof data !== 'object') return undefined;
  const fields = data as Record<string, unknown>;
  return [fields.error, fields.message, fields.title].find((item): item is string => typeof item === 'string');
}

function createClient(base: string) {
  async function request<T>(method: string, path: string, body?: unknown, attachSession = true): Promise<{ data: T }> {
    const token = attachSession ? (await getSession()).token : null;
    const headers: Record<string, string> = { Accept: 'application/json', 'X-Correlation-Id': randomUUID() };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    let response: Response;
    let raw: string;
    try {
      response = await fetch(base + path, { method, headers, signal: controller.signal, body: body === undefined ? undefined : JSON.stringify(body) });
      raw = await response.text();
    } catch {
      emitNetwork({ kind: 'offline' });
      throw new TransportError('The HOT gateway could not be reached. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
    }

    let data: unknown;
    if (raw.trim()) {
      try { data = JSON.parse(raw); }
      catch { if (!/^\s*</.test(raw) && raw.length <= 400) data = raw.trim(); }
    }
    if (!response.ok) {
      const retryAfter = response.headers.get('Retry-After');
      const code =
        data && typeof data === 'object' && typeof (data as Record<string, unknown>).code === 'string'
          ? String((data as Record<string, unknown>).code)
          : undefined;
      emitNetwork({ kind: 'http_error', status: response.status, retryAfter });
      if (response.status === 401 && token) await expireSession(token).catch(() => undefined);
      const info = data && typeof data === 'object' ? data as Record<string, unknown> : {};
      throw new HttpError(errorMessage(data) ?? ('The gateway returned HTTP ' + response.status + '.'), response.status, retryAfter, code,
        typeof info.retryable === 'boolean' ? info.retryable : undefined,
        typeof info.phase === 'string' ? info.phase : undefined);
    }
    if (raw.trim() && (data === undefined || typeof data === 'string')) {
      throw new HttpError('The gateway returned an unexpected response.', 502, null, 'UPSTREAM_UNCERTAIN');
    }
    emitNetwork({ kind: 'ok' });
    return { data: data as T };
  }
  return {
    get: <T = any>(path: string, attachSession = true) => request<T>('GET', path, undefined, attachSession),
    post: <T = any>(path: string, body?: unknown, attachSession = true) => request<T>('POST', path, body, attachSession)
  };
}

export const api = createClient(API_V3_BASE_URL);
export const authApi = createClient(AUTH_BASE_URL);
export const publicApi = createClient(SERVER_ROOT_URL);
