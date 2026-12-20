import type { RechargeResult, StoredToken } from '../entities/recharge';

export type PurchaseOutcomeKind =
  | 'DRAFT'
  | 'PAUSED'
  | 'QUEUED_OR_UNCERTAIN'
  | 'AWAITING_PROVIDER'
  | 'RESERVED'
  | 'DELIVERED'
  | 'FULFILLMENT_PENDING'
  | 'DECLINED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export interface ClassifiedPurchaseOutcome {
  kind: PurchaseOutcomeKind;
  isDelivered: boolean;
  requiresFulfillmentRecovery: boolean;
  doNotPayAgain: boolean;
  safeToRetrySameReference: boolean;
  receiptStorageFailed: boolean;
  earnedCommissionUsd: number;
  reference: string;
  headline: string;
  detail: string;
  storageWarning?: string;
}

export function commissionBpsForProduct(productId: number): number {
  if ([24, 41].includes(productId)) return 150;
  if ([30, 31, 32, 33, 40].includes(productId)) return 200;
  if ([15, 42].includes(productId)) return 0;
  return 250;
}

export function formatUnitsLabel(kwh: number | null | undefined): string {
  if (typeof kwh === 'number' && Number.isFinite(kwh)) {
    return `${kwh} kWh`;
  }
  return 'Unavailable';
}

export function expectsElectricityToken(productId?: number, type?: StoredToken['type']): boolean {
  return type === 'ZESA' || productId === 41 || productId === 24;
}

export function expectsVoucherPin(productId?: number, type?: StoredToken['type']): boolean {
  return type === 'PIN' || productId === 35;
}

export function classifyPurchaseOutcome(
  result: Partial<RechargeResult & StoredToken> | null | undefined,
  fallbackProductId?: number
): ClassifiedPurchaseOutcome {
  if (!result || !result.status) {
    return {
      kind: 'DRAFT',
      isDelivered: false,
      requiresFulfillmentRecovery: false,
      doNotPayAgain: false,
      safeToRetrySameReference: true,
      receiptStorageFailed: false,
      earnedCommissionUsd: 0,
      reference: '—',
      headline: 'Draft saved',
      detail: 'Order has not been submitted for payment.'
    };
  }

  const productId = result.productId ?? fallbackProductId ?? 0;
  const reference = result.agentReference || result.reference || result.id || '—';
  const receiptStorageFailed = result.storageSaved === false;

  if (result.orderStatus === 'PAUSED') {
    return {
      kind: 'PAUSED',
      isDelivered: false,
      requiresFulfillmentRecovery: false,
      doNotPayAgain: false,
      safeToRetrySameReference: true,
      receiptStorageFailed,
      earnedCommissionUsd: 0,
      reference,
      headline: 'Purchases temporarily paused',
      detail: (result.message || 'No payment was taken.') + ` You can safely retry Reference ${reference} once service resumes.`,
      storageWarning: result.storageWarning
    };
  }

  if (result.orderStatus === 'REFUNDED' || result.walletRefunded === true) {
    return {
      kind: 'REFUNDED',
      isDelivered: false,
      requiresFulfillmentRecovery: false,
      doNotPayAgain: false,
      safeToRetrySameReference: false,
      receiptStorageFailed,
      earnedCommissionUsd: 0,
      reference,
      headline: 'Order refunded to wallet',
      detail: result.message || `Funds for Reference ${reference} have been returned to your wallet.`,
      storageWarning: result.storageWarning
    };
  }

  if (result.orderStatus === 'REFUND_PENDING') {
    return {
      kind: 'REFUND_PENDING',
      isDelivered: false,
      requiresFulfillmentRecovery: true,
      doNotPayAgain: true,
      safeToRetrySameReference: false,
      receiptStorageFailed,
      earnedCommissionUsd: 0,
      reference,
      headline: 'Refund pending confirmation',
      detail: (result.message || 'Order failed and refund is reconciling.') + ` Do not pay again; track Reference ${reference}.`,
      storageWarning: result.storageWarning
    };
  }

  if (result.orderStatus === 'COLLECTION_PENDING') {
    return {
      kind: 'AWAITING_PROVIDER',
      isDelivered: false,
      requiresFulfillmentRecovery: true,
      doNotPayAgain: true,
      safeToRetrySameReference: false,
      receiptStorageFailed,
      earnedCommissionUsd: 0,
      reference,
      headline: 'Awaiting provider confirmation',
      detail: (result.message || 'Waiting for payment provider confirmation.') + ` Do not pay again; track Reference ${reference}.`,
      storageWarning: result.storageWarning
    };
  }

  if (result.status === 'FAILED' && result.collection) {
    return {
      kind: 'QUEUED_OR_UNCERTAIN', isDelivered: false, requiresFulfillmentRecovery: true,
      doNotPayAgain: true, safeToRetrySameReference: false, receiptStorageFailed,
      earnedCommissionUsd: 0, reference, headline: 'Payment received, delivery under review',
      detail: `Do not pay again. Contact support with Reference ${reference} to confirm the resolution.`,
      storageWarning: result.storageWarning
    };
  }

  if (result.status === 'FAILED') {
    return {
      kind: 'DECLINED',
      isDelivered: false,
      requiresFulfillmentRecovery: false,
      doNotPayAgain: false,
      safeToRetrySameReference: false,
      receiptStorageFailed,
      earnedCommissionUsd: 0,
      reference,
      headline: 'Transaction declined',
      detail: result.message || 'The recharge was declined by the gateway or provider.',
      storageWarning: result.storageWarning
    };
  }

  if (result.status === 'RESERVED') {
    return {
      kind: 'RESERVED',
      isDelivered: false,
      requiresFulfillmentRecovery: false,
      doNotPayAgain: true,
      safeToRetrySameReference: false,
      receiptStorageFailed,
      earnedCommissionUsd: 0,
      reference,
      headline: 'Reservation held — awaiting payment',
      detail: result.message || `Complete payment to fulfill reference ${reference}.`,
      storageWarning: result.storageWarning
    };
  }

  if (result.status === 'PENDING' || result.syncStatus === 'QUEUED_OFFLINE') {
    return {
      kind: 'QUEUED_OR_UNCERTAIN',
      isDelivered: false,
      requiresFulfillmentRecovery: true,
      doNotPayAgain: true,
      safeToRetrySameReference: false,
      receiptStorageFailed,
      earnedCommissionUsd: 0,
      reference,
      headline: result.syncStatus === 'QUEUED_OFFLINE' ? 'Payment awaiting verification' : 'Submission pending confirmation',
      detail:
        (result.message || 'Outcome not yet confirmed by server.') +
        ` Do not pay again. Track or recover with Reference ${reference}. Commission remains $0.00 until settled.`,
      storageWarning: result.storageWarning
    };
  }

  const missingToken = expectsElectricityToken(productId, result.type) && !result.token;
  const missingPin = expectsVoucherPin(productId, result.type) && !result.pin;

  if (missingToken || missingPin) {
    return {
      kind: 'FULFILLMENT_PENDING',
      isDelivered: false,
      requiresFulfillmentRecovery: true,
      doNotPayAgain: true,
      safeToRetrySameReference: false,
      receiptStorageFailed,
      earnedCommissionUsd: 0,
      reference,
      headline: 'Payment confirmed — fulfillment pending',
      detail: `Payment was accepted, but the ${missingToken ? '20-digit ZESA token' : 'voucher PIN'} has not arrived yet. Do not pay again; recover in Vault using Reference ${reference}.`,
      storageWarning: result.storageWarning
    };
  }

  const amountMinor = Math.round((result.amount ?? 0) * 100);
  const earnedCommissionUsd =
    result.currency === 'USD'
      ? Math.round((amountMinor * commissionBpsForProduct(productId)) / 10_000) / 100
      : 0;

  return {
    kind: 'DELIVERED',
    isDelivered: true,
    requiresFulfillmentRecovery: false,
    doNotPayAgain: receiptStorageFailed,
    safeToRetrySameReference: false,
    receiptStorageFailed,
    earnedCommissionUsd,
    reference,
    headline: 'Delivery confirmed',
    detail: result.message || `Confirmed on server under Reference ${reference}.`,
    storageWarning: result.storageWarning
  };
}

export function classifyPurchaseError(
  error: { status?: number; code?: string; message?: string; agentReference?: string } | null | undefined,
  reference = '—'
): ClassifiedPurchaseOutcome {
  reference = error?.agentReference ?? reference;
  const message = error?.message || 'The order could not be confirmed.';
  if (error?.code === 'PURCHASES_PAUSED' || (error?.status === 503 && /paused/i.test(message))) {
    return {
      kind: 'PAUSED',
      isDelivered: false,
      requiresFulfillmentRecovery: false,
      doNotPayAgain: false,
      safeToRetrySameReference: true,
      receiptStorageFailed: false,
      earnedCommissionUsd: 0,
      reference,
      headline: 'Purchases temporarily paused',
      detail: `${message} Check Reference ${reference} before retrying when service resumes.`
    };
  }
  if (error?.status === 429 || error?.status === 409 || error?.code === 'UPSTREAM_UNCERTAIN' || (typeof error?.status === 'number' && error.status >= 500)) {
    return {
      kind: 'QUEUED_OR_UNCERTAIN',
      isDelivered: false,
      requiresFulfillmentRecovery: true,
      doNotPayAgain: true,
      safeToRetrySameReference: false,
      receiptStorageFailed: false,
      earnedCommissionUsd: 0,
      reference,
      headline: 'Payment pending confirmation',
      detail: `${message} Do not pay again — check transaction status using Reference ${reference} before retrying.`
    };
  }
  return {
    kind: 'DECLINED',
    isDelivered: false,
    requiresFulfillmentRecovery: false,
    doNotPayAgain: false,
    safeToRetrySameReference: false,
    receiptStorageFailed: false,
    earnedCommissionUsd: 0,
    reference,
    headline: 'Transaction declined',
    detail: message
  };
}
