import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ApiService } from '../data/repositories/rechargeRepository';
import type { PaymentCapabilities } from '../domain/services/paymentCapabilities';

export function usePaymentMethods() {
  const { user, token } = useAuth();
  const [result, setResult] = useState<{ id?: string; token: string | null; data: PaymentCapabilities }>();
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(n => n + 1), []);
  useEffect(() => {
    let active = true;
    setResult(undefined);
    void ApiService.paymentMethods().then(data => {
      if (active) setResult({ id: user?.id, token, data });
    });
    return () => { active = false; };
  }, [user?.id, token, revision]);
  const current = result && result.id === user?.id && result.token === token ? result.data : undefined;
  return { methods: current?.methods ?? [], message: current?.message ?? 'Checking payment methods…', refresh };
}
