import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiService } from '../data/repositories/rechargeRepository';

/**
 * Number of orders saved on this device that are still waiting to be sent.
 * Read-only: it looks at the offline outbox and never submits anything.
 */
export function useOutboxCount(pollMs = 15000): number {
  const [count, setCount] = useState(0);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const queue = await ApiService.getOutboxQueue();
      if (mounted.current) setCount(Array.isArray(queue) ? queue.length : 0);
    } catch {
      if (mounted.current) setCount(0);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    const timer = setInterval(() => { void refresh(); }, pollMs);
    return () => {
      mounted.current = false;
      clearInterval(timer);
    };
  }, [refresh, pollMs]);

  return count;
}
