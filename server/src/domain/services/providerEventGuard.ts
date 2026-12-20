import type { DbPaymentOrder, DbProviderEvent, DbRecoveryException, DbTransaction } from '../entities/ledger';
import { Money } from '../value-objects/Money';

// Recheck the order under the write lock. Two different provider references
// have distinct event leases and may both have read the same pending order.
export class OrderSettlementConflict extends Error {
  constructor(readonly orderId: string) {
    super('Order changed or was already settled. Reconcile the competing provider receipt.');
  }
}

export function checkSettlementOrder(order: DbPaymentOrder | undefined, orderId: string,
  receipt: DbProviderEvent, userId?: string): asserts order is DbPaymentOrder {
  if (!order || order.status === 'REFUNDED' || order.status === 'DELIVERED' ||
      (order.userId && order.userId !== userId) || order.paymentMethod.toLowerCase() !== receipt.provider ||
      (receipt.outcome === 'PAID' && (receipt.currency !== order.currency || receipt.amount === undefined ||
        Money.minorUnits(order.amount) !== Money.minorUnits(receipt.amount)))) {
    throw new OrderSettlementConflict(orderId);
  }
}

export function conflictingOutcome(order: DbPaymentOrder, outcome: string, nowIso: string): DbRecoveryException | undefined {
  if (!((order.status === 'REFUNDED' && outcome === 'SUCCESS') ||
        (order.status === 'DELIVERED' && outcome === 'FAILED'))) return;
  return {
    id: 'EXC-OUTCOME-' + order.orderId, orderId: order.orderId,
    userId: order.userId, agentReference: order.agentReference,
    amount: order.amount, currency: order.currency, createdAt: nowIso,
    category: 'PROVIDER_EVENT_MANUAL_REVIEW', resolved: false,
    detail: 'Carrier reported ' + outcome + ' after ' + order.status +
      '. Reconciliation team must verify delivery and refund evidence.'
  };
}

// Financial identity comes from the first receipt. Settlement can subsequently
// resolve an order alias or infer an owner, without changing the original input.
export function identityConflict(saved: DbProviderEvent, incoming: DbProviderEvent): string | undefined {
  const original = saved.payloadSummary;
  const changed = (name: string) => original?.[name] !== incoming.payloadSummary?.[name];
  const amountChanged = saved.amount === undefined || incoming.amount === undefined
    ? saved.amount !== incoming.amount
    : Money.minorUnits(saved.amount) !== Money.minorUnits(incoming.amount);
  const owner = original?.userId ?? saved.userId;
  const related = original?.related ?? saved.orderId;
  const badOwner = owner !== incoming.userId && !(original && !original.userId && !incoming.userId && related);
  if (saved.provider !== incoming.provider || saved.providerReference !== incoming.providerReference ||
      saved.outcome !== incoming.outcome || amountChanged || saved.currency !== incoming.currency ||
      badOwner || related !== incoming.orderId ||
      changed('paymentMethod') || changed('purpose') || changed('reservationReference') ||
      (saved.outcome === 'PAID' && !owner && !related)) {
    return 'Conflicting or unverified provider payment identity.';
  }
}

export function requireActiveClaim(event: DbProviderEvent, claim: string, nowIso: string): void {
  const expires = Date.parse(event.leaseExpiresAt ?? '');
  if (event.status !== 'PROCESSING' || !claim || event.leaseOwner !== claim ||
      !Number.isFinite(expires) || expires <= Math.max(Date.now(), Date.parse(nowIso))) {
    throw new Error('Provider event claim expired or superseded.');
  }
}

// Manual review is the only safe outcome until the merchant refund policy is approved.
export function collectionReview(tx: DbTransaction): DbRecoveryException | undefined {
  if (!tx.collection || tx.status !== 'FAILED') return;
  return {
    id: 'EXC-COLLECTION-' + tx.collection.eventKey,
    orderId: tx.collection.orderId, userId: tx.userId, agentReference: tx.agentReference,
    amount: tx.amount, currency: tx.currency, createdAt: new Date().toISOString(),
    category: 'PROVIDER_EVENT_MANUAL_REVIEW', resolved: false,
    detail: 'Collected payment ' + tx.collection.eventKey +
      ' failed fulfillment. Reconciliation team must verify delivery and any existing refund before compensation.'
  };
}
