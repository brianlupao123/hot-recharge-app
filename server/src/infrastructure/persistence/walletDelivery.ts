import { conflictingOutcome } from '../../domain/services/providerEventGuard';
import type { IdempotentSideEffects, LedgerStore } from './ledgerStore';

// Keep callbacks, refunds and reservation settlement on their full paths.
export function walletDelivery(key: string, owner: string, effects?: IdempotentSideEffects) {
  const tx = effects?.transaction;
  const update = effects?.orderStatusUpdate;
  if (!effects || tx?.paymentRail !== 'Wallet' || tx.status !== 'SUCCESS' || tx.collection ||
      update?.status !== 'DELIVERED' || update.walletDebited !== undefined || update.walletRefunded !== undefined ||
      !key.startsWith('recharge:') ||
      Object.keys(effects).some(k => k !== 'orderStatusUpdate' && k !== 'transaction')) return;
  if (tx.userId !== owner || key !== 'recharge:' + tx.agentReference || update.orderId !== 'ORD-' + tx.agentReference) {
    throw new Error('Invalid wallet delivery identity');
  }
  return { tx, update };
}

// A competing recovery may have completed the order while the carrier was
// replying. Only replay a matching delivery. Never overwrite a refund.
export async function resolveDeliveryRace(store: LedgerStore, orderId: string, key: string, owner: string, hash: string) {
  const order = await store.getPaymentOrder(orderId);
  const claim = await store.lookupIdempotency(key);
  if (order?.userId === owner && claim?.owner === owner && claim.hash === hash) {
    const conflict = conflictingOutcome(order, 'SUCCESS', new Date().toISOString());
    if (conflict) await store.recordRecoveryException(conflict);
    if (order.status === 'DELIVERED' && claim.expiresAt >= Date.now() && claim.response) {
      return { ...claim.response, idempotent: true };
    }
  }
  throw new Error('Wallet settlement requires reconciliation');
}
