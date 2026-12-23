/**
 * Groups purchase records into the five plain-words statuses people care about.
 * Pure: reuses the existing outcome classifier and adds no new business rules.
 */
import type { StoredToken } from '../entities/recharge';
import { classifyPurchaseOutcome, type PurchaseOutcomeKind } from './purchaseOutcome';

export type StatusGroup = 'DELIVERED' | 'WAITING_OFFLINE' | 'CHECKING' | 'NOT_COMPLETED' | 'REFUNDS';

export const STATUS_GROUP_ORDER: StatusGroup[] = ['DELIVERED', 'WAITING_OFFLINE', 'CHECKING', 'NOT_COMPLETED', 'REFUNDS'];

const GROUP_BY_KIND: Record<PurchaseOutcomeKind, StatusGroup> = {
  DELIVERED: 'DELIVERED',
  QUEUED_OR_UNCERTAIN: 'CHECKING',
  AWAITING_PROVIDER: 'CHECKING',
  RESERVED: 'CHECKING',
  FULFILLMENT_PENDING: 'CHECKING',
  DRAFT: 'NOT_COMPLETED',
  PAUSED: 'NOT_COMPLETED',
  DECLINED: 'NOT_COMPLETED',
  REFUND_PENDING: 'REFUNDS',
  REFUNDED: 'REFUNDS'
};

export function statusGroupFor(item: StoredToken): StatusGroup {
  // Saved on the phone and not yet sent: this is the only "waiting offline" case.
  if (item.syncStatus === 'QUEUED_OFFLINE') return 'WAITING_OFFLINE';
  return GROUP_BY_KIND[classifyPurchaseOutcome(item, item.productId).kind];
}

export function rollupStatuses(items: StoredToken[]): Record<StatusGroup, number> {
  const counts: Record<StatusGroup, number> = { DELIVERED: 0, WAITING_OFFLINE: 0, CHECKING: 0, NOT_COMPLETED: 0, REFUNDS: 0 };
  for (const item of items) counts[statusGroupFor(item)] += 1;
  return counts;
}
