import type { Currency } from '../entities/recharge';

export interface VerificationKey {
  productId: number;
  target: string;
  currency: Currency;
}

export interface VerifiedRecipientRecord {
  productId: number;
  accountNumber: string;
  customerName: string;
  address?: string;
  meterType?: string;
  balance?: number;
  currency?: string;
  isValid: boolean;
}

function normalizeTarget(value: string): string {
  return value.trim().replace(/\s+/g, '');
}

export function createVerificationTracker() {
  let seq = 0;
  let activeKey: VerificationKey | null = null;
  let activeSeq = 0;
  let verified: (VerifiedRecipientRecord & { boundCurrency: Currency }) | null = null;

  return {
    begin(key: VerificationKey): number {
      seq += 1;
      activeSeq = seq;
      activeKey = { ...key, target: normalizeTarget(key.target) };
      verified = null;
      return seq;
    },
    invalidate() {
      seq += 1;
      activeSeq = seq;
      activeKey = null;
      verified = null;
    },
    accept(requestId: number, result: VerifiedRecipientRecord | null | undefined): boolean {
      if (requestId !== activeSeq || !activeKey || !result) {
        return false;
      }
      if (
        result.productId !== activeKey.productId ||
        normalizeTarget(result.accountNumber) !== activeKey.target
      ) {
        return false;
      }
      verified = { ...result, accountNumber: normalizeTarget(result.accountNumber), boundCurrency: activeKey.currency };
      return true;
    },
    current(): VerifiedRecipientRecord | null {
      return verified;
    },
    matches(key: VerificationKey): boolean {
      if (!verified || !verified.isValid) return false;
      return (
        verified.productId === key.productId &&
        verified.accountNumber === normalizeTarget(key.target) &&
        verified.boundCurrency === key.currency
      );
    }
  };
}
