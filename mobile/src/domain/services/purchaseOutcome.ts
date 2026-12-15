import type { RechargeResult, StoredToken } from '../entities/recharge';

export type PurchaseOutcomeKind =
  | 'DRAFT'
  | 'QUEUED_OR_UNCERTAIN'
  | 'RESERVED'
  | 'DELIVERED'
  | 'FULFILLMENT_PENDING'
  | 'DECLINED';

export interface ClassifiedPurchaseOutcome {
  kind: PurchaseOutcomeKind;
  isDelivered: boolean;
  requiresFulfillmentRecovery: boolean;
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
      earnedCommissionUsd: 0,
      reference: '—',
      headline: 'Draft saved',
      detail: 'Order has not been submitted for payment.'
    };
  }

  const productId = result.productId ?? fallbackProductId ?? 0;
  const reference = result.agentReference || result.reference || result.id || '—';

  if (result.status === 'FAILED') {
    return {
      kind: 'DECLINED',
      isDelivered: false,
      requiresFulfillmentRecovery: false,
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
      earnedCommissionUsd: 0,
      reference,
      headline: result.syncStatus === 'QUEUED_OFFLINE' ? 'Queued offline for submission' : 'Submission pending confirmation',
      detail:
        (result.message || 'Outcome not yet confirmed by server.') +
        ` Track or recover with Reference ${reference}. Commission remains $0.00 until settled.`,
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
    earnedCommissionUsd,
    reference,
    headline: 'Delivery confirmed',
    detail: result.message || `Confirmed on server under Reference ${reference}.`,
    storageWarning: result.storageWarning
  };
}
