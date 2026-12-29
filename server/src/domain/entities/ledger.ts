export interface DbUser {
  id: string;
  name: string;
  phone: string;
  email: string;
  pinHash: string;
  salt: string;
  pinIterations?: number;
  accountType?: string;
  nationalId?: string;
  canReconcile?: boolean;
  walletBalanceUsd: number;
  walletBalanceZig: number;
  stockBalances?: [number, number, number, number];
  createdAt: string;
  lastLogin: string;
  failedAttempts?: number;
  lockedUntil?: number;
  disabledAt?: string | null;
}

export interface DbTransaction {
  id: string;
  userId?: string;
  reference: string;
  agentReference: string;
  productId: number;
  productName: string;
  target: string;
  customerName?: string;
  amount: number;
  currency: 'USD' | 'ZiG';
  accountTypeId?: number;
  token?: string;
  pin?: string;
  pinSerial?: string;
  kwh?: number;
  receiptNumber: string;
  status: 'SUCCESS' | 'FAILED' | 'RESERVED' | 'PENDING';
  vatRate: number;
  vatAmount: number;
  message?: string;
  timestamp: string;
  paymentRail?: string;
  // Persisted with the transaction so delayed carrier failures also have an owner.
  collection?: { eventKey: string; orderId?: string };
}

export interface DbReservation {
  reference: string;
  productId: number;
  target: string;
  amount: number;
  currency: 'USD' | 'ZiG';
  reservedAt: string;
  expiresAt: string;
  status: 'RESERVED' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED';
}

export interface DbAuditLog {
  id: string;
  timestamp: string;
  endpoint: string;
  method: string;
  statusCode: number;
  ip?: string;
  durationMs: number;
  correlationId?: string;
}

export type PaymentMethodType = 'Wallet' | 'EcoCash' | 'OneMoney' | 'InnBucks' | 'Card';

export type PaymentOrderStatus =
  | 'INITIATED'
  | 'COLLECTION_PENDING'
  | 'COLLECTION_CONFIRMED'
  | 'WALLET_DEBITED'
  | 'FULFILLMENT_PENDING'
  | 'DELIVERED'
  | 'FAILED'
  | 'EXPIRED'
  | 'REFUNDED'
  | 'EXCEPTION';

export interface DbPaymentOrder {
  sandboxPayerTag?: string;
  pilotApproval?: string;
  pilotRelease?: string;
  fundingRef?: string;
  orderId: string;
  agentReference: string;
  userId?: string;
  purpose: 'recharge' | 'recharge_settlement' | 'deposit';
  paymentMethod: PaymentMethodType;
  productId?: number;
  target?: string;
  amount: number;
  currency: 'USD' | 'ZiG';
  accountTypeId: 1 | 2 | 3 | 4;
  status: PaymentOrderStatus;
  providerReference?: string;
  rechargeReference?: string;
  walletDebited: boolean;
  walletRefunded: boolean;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
  statusReason?: string;
}

export type ProviderEventStatus =
  | 'RECEIVED'
  | 'PROCESSING'
  | 'PROCESSED'
  | 'RETRY_PENDING'
  | 'FAILED'
  | 'MANUAL_REVIEW';

export interface Review {
  owner: string;
  claimedAt: string;
  evidenceRef?: string;
  result?: 'DELIVERY_VERIFIED' | 'REFUND_VERIFIED' | 'NO_ADJUSTMENT_VERIFIED';
  resolvedAt?: string;
}

export interface DbProviderEvent {
  journalEntryId?: string;
  review?: Review;
  eventKey: string;
  provider: 'ecocash' | 'onemoney' | 'innbucks' | 'card';
  providerReference: string;
  orderId?: string;
  reservationReference?: string;
  userId?: string;
  amount?: number;
  currency?: 'USD' | 'ZiG';
  purpose?: 'deposit' | 'recharge_settlement' | 'late_expiry_refund' | 'status_update';
  receivedAt: string;
  updatedAt?: string;
  processedAt?: string;
  outcome: string;
  status?: ProviderEventStatus;
  attemptCount?: number;
  leaseOwner?: string;
  leaseExpiresAt?: string;
  lastError?: string;
  payloadSummary?: Record<string, unknown>;
}

export type RecoveryCategory =
  | 'LATE_PAYMENT_AFTER_EXPIRY'
  | 'CONFLICTING_PROVIDER_CALLBACK'
  | 'UPSTREAM_TIMEOUT_PENDING'
  | 'REFUND_ISSUED'
  | 'PROVIDER_EVENT_RECOVERY_FAILED'
  | 'PROVIDER_EVENT_MANUAL_REVIEW'
  | 'PRE_DISPATCH_CRASH_REFUND';

export interface DbRecoveryException {
  review?: Review;
  id: string;
  orderId?: string;
  agentReference?: string;
  userId?: string;
  category: RecoveryCategory;
  amount: number;
  currency: 'USD' | 'ZiG';
  resolved: boolean;
  createdAt: string;
  detail: string;
}

export type LedgerEntryType =
  | 'OPENING_FLOAT'
  | 'DEPOSIT'
  | 'SANDBOX_DEPOSIT'
  | 'RECHARGE_DEBIT'
  | 'ORDER_REFUND'
  | 'LATE_EXPIRY_CREDIT'
  | 'MANUAL_ADJUSTMENT';

export interface DbLedgerEntry {
  entryId: string;
  userId: string;
  accountTypeId: 1 | 2 | 3 | 4;
  currency: 'USD' | 'ZiG';
  entryType: LedgerEntryType;
  deltaCents: number;
  balanceAfterCents: number;
  orderId?: string;
  reference?: string;
  createdAt: string;
}

export interface LedgerJournalDiscrepancy {
  userId: string;
  accountTypeId: 1 | 2 | 3 | 4;
  currency: 'USD' | 'ZiG';
  stockBalanceCents: number;
  journalSumCents: number;
}

export interface LedgerJournalAudit {
  accountsChecked: number;
  journalEntries: number;
  postingCount: number;
  discrepancyCount: number;
  discrepancies: LedgerJournalDiscrepancy[];
}
