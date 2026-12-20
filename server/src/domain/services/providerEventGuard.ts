import type { DbProviderEvent, DbRecoveryException, DbTransaction } from '../entities/ledger';
import { Money } from '../value-objects/Money';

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
