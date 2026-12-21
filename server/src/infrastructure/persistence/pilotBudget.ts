import { inPilotWindow, type PilotPolicy } from '../../config/pilot';
import type { DbPaymentOrder } from '../../domain/entities/ledger';
import { Money } from '../../domain/value-objects/Money';

// Both stores call this while holding their control lock. Gross reservations
// include pending and refunded orders. A refund must never replenish the limit.
export function withinBudget(policy: PilotPolicy, order: DbPaymentOrder, released: string | undefined,
  total: number, operator: number): boolean {
  const amount = Money.minorUnits(order.amount);
  return released === policy.releaseId && inPilotWindow(policy) && order.paymentMethod === 'Wallet' &&
    order.purpose === 'recharge' && order.currency === policy.currency &&
    policy.operatorIds.includes(order.userId ?? '') && policy.targets.includes(order.target ?? '') &&
    policy.productIds.includes(order.productId ?? 0) && amount > 0 && amount <= policy.perOrderCents &&
    Number.isSafeInteger(total) && Number.isSafeInteger(operator) &&
    total <= policy.totalCents - amount && operator <= policy.perOperatorCents - amount;
}
