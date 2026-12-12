import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { publicApi } from '../core/http/apiClient';
import { ApiService } from '../data/repositories/rechargeRepository';

export function useConnectivity() {
  const [online, setOnline] = useState<boolean | undefined>();
  const [queued, setQueued] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState('');
  const refresh = useCallback(async () => {
    const [health, outbox] = await Promise.allSettled([publicApi.get<{ status: string }>('/api/health', false), ApiService.getOutboxQueue()]);
    setOnline(health.status === 'fulfilled' && health.value.data?.status === 'HEALTHY');
    if (outbox.status === 'fulfilled') setQueued(outbox.value.length);
  }, []);
  useEffect(() => {
    void refresh();
    const interval = setInterval(() => { if (AppState.currentState === 'active') void refresh(); }, 20_000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { clearInterval(interval); listener.remove(); };
  }, [refresh]);
  const sync = async () => {
    setSyncing(true);
    setMessage('');
    try {
      const count = await ApiService.syncOfflineOutbox();
      setMessage(count ? 'Updated ' + count + ' queued transaction(s). Check the Vault for results.' : 'Waiting for a connection or queued transactions.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The queue could not be synced.');
    } finally {
      setSyncing(false);
      void refresh();
    }
  };
  return { online, queued, syncing, message, sync, refresh };
}
