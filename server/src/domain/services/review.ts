import type { DbProviderEvent, DbRecoveryException, Review } from '../entities/ledger';

export type ReviewInput = {
  kind: 'receipt' | 'exception';
  id: string;
  actor: string;
  action: 'claim' | 'resolve';
  evidenceRef?: string;
  result?: Review['result'];
};
export interface ReviewQueue {
  receipts: Pick<DbProviderEvent, 'eventKey' | 'orderId' | 'providerReference' | 'status' | 'receivedAt' | 'review'>[];
  exceptions: DbRecoveryException[];
  outstandingOrders: number;
}

export function nextReview(previous: Review | undefined, input: ReviewInput): Review | undefined {
  if (previous?.evidenceRef || !input.actor || (previous && previous.owner !== input.actor)) return;
  if (input.action === 'claim') return previous ?? { owner: input.actor, claimedAt: new Date().toISOString() };
  if (!previous || input.action !== 'resolve' || !input.evidenceRef ||
      !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{5,95}$/.test(input.evidenceRef) ||
      !input.result || !['DELIVERY_VERIFIED', 'REFUND_VERIFIED', 'NO_ADJUSTMENT_VERIFIED'].includes(input.result)) return;
  return { ...previous, result: input.result, evidenceRef: input.evidenceRef, resolvedAt: new Date().toISOString() };
}

export function receiptForReview(row: DbProviderEvent) {
  const { eventKey, orderId, providerReference, status, receivedAt, review } = row;
  return { eventKey, orderId, providerReference, status, receivedAt, review };
}

export function needsReview(row: DbProviderEvent) {
  return !row.review?.evidenceRef && (row.status === 'MANUAL_REVIEW' ||
    ((!row.status || row.status === 'PROCESSED') && !row.processedAt));
}
