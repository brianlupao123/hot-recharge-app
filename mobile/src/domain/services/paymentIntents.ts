import type { RechargeInput } from '../entities/recharge';

export interface PaymentIntent extends RechargeInput {
  agentReference: string;
  createdAt?: string;
  lastAttemptAt?: number;
  nextAttemptAt?: number;
  retryCount?: number;
  uncertain?: boolean;
}

// Upgrade older installations that stored one pending order per account.
export function pendingList(value: PaymentIntent[] | PaymentIntent | null): PaymentIntent[] {
  return Array.isArray(value) ? value : value?.agentReference ? [value] : [];
}

export function intentKey(input: RechargeInput): string {
  return JSON.stringify([input.productId, input.productCode, input.target, input.amount, input.currency,
    input.paymentMethod ?? 'Wallet', input.notifyNumber, input.customerSMS,
    Object.entries(input.rechargeOptions ?? {}).sort(([a], [b]) => a.localeCompare(b))]);
}

export function nextPaymentAttempt(
  retryAfter: string | null, attempts: number, now: number, random: () => number = Math.random
): number {
  // A payment deadline can exceed the general connectivity poll cap.
  const raw = retryAfter?.trim();
  const deadline = raw && /^\d+$/.test(raw) ? now + Number(raw) * 1000 :
    raw && /GMT$/i.test(raw) ? Date.parse(raw) : NaN;
  const backoff = Math.min(300_000, 1000 * 2 ** Math.min(9, attempts) * (1 + random() / 4));
  return Math.max(now + Math.ceil(backoff), Number.isSafeInteger(deadline) ? deadline : 0);
}
