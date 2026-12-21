import type { PaymentMethod } from '../entities/recharge';

export interface PaymentCapabilities {
  mode: string;
  methods: PaymentMethod[];
  message: string;
}

export function paymentCapabilities(data: unknown): PaymentCapabilities {
  const unavailable = { mode: 'LOCKED', methods: [], message: 'Payment methods unavailable. Refresh before paying.' };
  if (!data || typeof data !== 'object') return unavailable;
  const { success, paused, methods, mode } = data as Record<string, unknown>;
  if (success !== true || !Array.isArray(methods)) return unavailable;
  if (paused === true) return { ...unavailable, message: 'Purchases are paused. You can still check existing receipts.' };
  if (mode === 'LOCKED') return { ...unavailable, message: 'Purchases are locked for this account.' };
  if (mode !== 'SANDBOX_FALLBACK' && mode !== 'WALLET_PILOT') return unavailable;
  const sandbox = mode === 'SANDBOX_FALLBACK';
  const known: PaymentMethod[] = sandbox ? ['Wallet', 'EcoCash', 'OneMoney', 'InnBucks', 'Card'] : ['Wallet'];
  const allowed = known.filter(method => methods.some(row => row?.method === method && row.available === true &&
    row.mode === (sandbox ? 'SANDBOX_SIMULATED' : 'LIVE_PROVIDER')));
  if (!allowed.length) return unavailable;
  return { mode, methods: allowed, message: sandbox
    ? 'Preview only. No real funds will move.'
    : 'Real money. Only the approved wallet balance can be used. Deposits are unavailable.' };
}
