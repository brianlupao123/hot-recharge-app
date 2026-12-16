import { useCallback, useEffect, useRef, useState } from 'react';
import { HttpError, publicApi, subscribeGatewayNetwork, TransportError } from '../core/http/apiClient';
import {
  classifyProbeError,
  ConnectivityState,
  nextConnectivityDelayMs,
  parseRetryAfterSeconds
} from '../domain/services/connectivityPolicy';

export function useConnectivity() {
  const [state, setState] = useState<ConnectivityState>('checking');
  const [retryAfterSeconds, setRetryAfterSeconds] = useState(0);
  const [isChecking, setIsChecking] = useState(false);
  const failuresRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const cooldownUntilRef = useRef(0);

  const scheduleNext = useCallback((nextState: ConnectivityState, waitSeconds = 0) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const delayMs = nextConnectivityDelayMs(nextState, failuresRef.current, waitSeconds);
    timerRef.current = setTimeout(() => {
      void probeRef.current(false);
    }, delayMs);
  }, []);

  const probe = useCallback(async (manual = false) => {
    if (!manual && Date.now() < cooldownUntilRef.current) {
      scheduleNext('throttled', Math.ceil((cooldownUntilRef.current - Date.now()) / 1000));
      return;
    }
    if (mountedRef.current) setIsChecking(true);
    try {
      const response = await publicApi.get<{ status: string }>('/api/ready', false);
      if (!mountedRef.current) return;
      if (response.data?.status === 'READY' || response.data?.status === 'HEALTHY') {
        failuresRef.current = 0;
        cooldownUntilRef.current = 0;
        setRetryAfterSeconds(0);
        setState('online');
        scheduleNext('online');
      } else {
        failuresRef.current += 1;
        setRetryAfterSeconds(60);
        setState('degraded');
        scheduleNext('degraded');
      }
    } catch (error) {
      if (!mountedRef.current) return;
      failuresRef.current += 1;
      const classification = error instanceof HttpError
        ? classifyProbeError(error.status, error.retryAfter)
        : error instanceof TransportError
          ? { state: 'offline' as const, retryAfterSeconds: 0 }
          : { state: 'degraded' as const, retryAfterSeconds: 60 };
      if (classification.state === 'online') {
        failuresRef.current = 0;
      }
      if (classification.state === 'throttled') {
        cooldownUntilRef.current = Date.now() + classification.retryAfterSeconds * 1000;
      }
      setRetryAfterSeconds(classification.retryAfterSeconds);
      setState(classification.state);
      scheduleNext(classification.state, classification.retryAfterSeconds);
    } finally {
      if (mountedRef.current) setIsChecking(false);
    }
  }, [scheduleNext]);

  const probeRef = useRef(probe);
  probeRef.current = probe;

  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = subscribeGatewayNetwork(event => {
      if (!mountedRef.current) return;
      if (event.kind === 'ok') {
        failuresRef.current = 0;
        if (Date.now() >= cooldownUntilRef.current) {
          setRetryAfterSeconds(0);
          setState('online');
          scheduleNext('online');
        }
        return;
      }
      if (event.kind === 'http_error') {
        if (event.status === 429) {
          const wait = parseRetryAfterSeconds(event.retryAfter) ?? 60;
          cooldownUntilRef.current = Date.now() + wait * 1000;
          failuresRef.current += 1;
          setRetryAfterSeconds(wait);
          setState('throttled');
          scheduleNext('throttled', wait);
        } else if (event.status === 502 || event.status === 503 || event.status === 504) {
          failuresRef.current += 1;
          setRetryAfterSeconds(60);
          setState('degraded');
          scheduleNext('degraded');
        }
        return;
      }
      failuresRef.current += 1;
      setRetryAfterSeconds(0);
      setState('offline');
      scheduleNext('offline');
    });

    void probe(true);
    return () => {
      mountedRef.current = false;
      unsubscribe();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [probe, scheduleNext]);

  return {
    state,
    isOnline: state === 'online' || state === 'checking',
    isChecking,
    retryAfterSeconds,
    checkNow: () => probe(true)
  };
}
