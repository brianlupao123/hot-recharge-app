import type { ReviewInput, ReviewQueue } from '../../domain/services/review';
import type { PilotPolicy } from '../../config/pilot';
import type { FiscalInvoiceResult } from '../../domain/entities/fiscal';
import type {
  DbAuditLog,
  DbLedgerEntry,
  DbPaymentOrder,
  DbProviderEvent,
  DbRecoveryException,
  DbReservation,
  DbTransaction,
  DbUser,
  LedgerEntryType,
  LedgerJournalAudit,
  PaymentOrderStatus,
  ProviderEventStatus,
  RecoveryCategory
} from '../../domain/entities/ledger';
import { statutoryTaxPolicy } from '../../domain/tariffs/statutoryTaxPolicy';
import { Money } from '../../domain/value-objects/Money';

export interface LoginAttempt {
  count: number;
  expiresAt: number;
}

export interface RecoveryCursor {
  at: string;
  id: string;
  horizon: string;
}

export interface RecoveryBatch {
  transactions: DbTransaction[];
  orders: DbPaymentOrder[];
  events: DbProviderEvent[];
}

export type RecoveryPositions = Partial<Record<keyof RecoveryBatch, RecoveryCursor>>;

export interface LedgerMeta {
  pilotRelease?: string;
  recoveryPositions?: RecoveryPositions;
  initializedAt: string;
  lastUpdated: string;
  version: string;
  fiscalCounter?: number;
}

export class ReleaseBlockedError extends Error {}

export interface IdempotencyRecord {
  adjustment?: string;
  owner: string;
  hash: string;
  expiresAt: number;
  response?: Record<string, any>;
}

export type WalletClaim = { key: string; owner: string; hash: string; expiresAt: number };

// Raised only when acquisition fails before the SQL callback starts.
export class LedgerCheckoutError extends Error {
  constructor(readonly certificateFailure = false) {
    super(certificateFailure ? 'Ledger TLS certificate verification failed' : 'Ledger connection unavailable');
  }
}

export interface LedgerState {
  users: DbUser[];
  transactions: DbTransaction[];
  reservations: DbReservation[];
  auditLogs: DbAuditLog[];
  attempts: Record<string, LoginAttempt>;
  idempotency: Record<string, IdempotencyRecord>;
  fiscalInvoices: Record<string, { owner: string; invoice: FiscalInvoiceResult }>;
  paymentOrders?: Record<string, DbPaymentOrder>;
  providerEvents?: Record<string, DbProviderEvent>;
  recoveryExceptions?: DbRecoveryException[];
  journalVersion?: 2;
  ledgerEntries?: DbLedgerEntry[];
  ledgerOffsets?: { entryId: string; account: string; currency: 'USD' | 'ZiG'; deltaCents: number }[];
  systemControls?: SystemControls;
  meta: LedgerMeta;
}

export interface LedgerJournalContext {
  entryId?: string;
  entryType?: LedgerEntryType;
  orderId?: string;
  reference?: string;
  createdAt?: string;
}

export function withoutPinSecrets(user: DbUser): DbUser {
  const { pinHash: _pinHash, salt: _salt, pinIterations: _pinIterations, ...safe } = user;
  return safe as DbUser;
}

export interface SystemControls {
  pilotRelease?: string;
  purchasesPaused: boolean;
  pauseReason: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export interface OperationalAlert {
  code: string;
  severity: 'WARN' | 'CRITICAL';
  message: string;
}

export interface OperationalMetrics {
  instanceQueues?: {
    waitingReads: number;
    waitingAudits: number;
    rejectedReads: number;
    auditRetries: number;
    auditFailures: number;
  };
  purchasesPaused: boolean;
  pauseReason: string | null;
  pendingTransactions: number;
  stalePendingOver5m: number;
  activeReservations: number;
  unresolvedRecoveryExceptions: number;
  pendingProviderEvents?: number;
  manualReviewProviderEvents?: number;
  alerts: OperationalAlert[];
}

export interface IdempotentSideEffects {
  providerClaim?: { eventKey: string; claimId: string };
  transaction?: DbTransaction;
  reservation?: DbReservation;
  reservationStatus?: { reference: string; status: DbReservation['status'] };
  paymentOrder?: DbPaymentOrder;
  orderStatusUpdate?: {
    orderId: string;
    status: PaymentOrderStatus;
    statusReason?: string;
    walletDebited?: boolean;
    walletRefunded?: boolean;
  };
  refundOrder?: {
    orderId: string;
    reason: string;
    exceptionId?: string;
  };
  balanceAdjustment?: { userId: string; currency: 'USD' | 'ZiG'; delta: number; accountTypeId?: 1 | 2 | 3 | 4 };
}

export type ClaimProviderEventResult =
  | { kind: 'claimed'; event: DbProviderEvent }
  | { kind: 'already_processed'; event: DbProviderEvent }
  | { kind: 'in_progress'; event: DbProviderEvent }
  | { kind: 'terminal_rejected'; event: DbProviderEvent }
  | { kind: 'conflict'; event: DbProviderEvent; reason: string };

export type AtomicWalletOrderResult =
  | { kind: 'created'; order: DbPaymentOrder; balance: number }
  | { kind: 'paused'; pauseReason: string | null }
  | { kind: 'duplicate_reference' }
  | { kind: 'not_found' }
  | { kind: 'pilot_blocked' }
  | { kind: 'insufficient_funds' };

export interface TransactionQueryOptions {
  userId?: string;
  nullUserOnly?: boolean;
  limit?: number;
  offset?: number;
  fromIso?: string;
  toIso?: string;
  status?: DbTransaction['status'];
  sortOrder?: 'asc' | 'desc';
}

export interface CategoryBreakdown {
  productId: number;
  productName: string;
  currency: 'USD' | 'ZiG';
  amount: number;
  count: number;
}

export interface ScopedAgentMetrics {
  transactionCount: number;
  totalSettledCount: number;
  todaySalesCount: number;
  pendingCount: number;
  failedCount: number;
  settledUsd: number;
  settledZig: number;
  commissionsEarnedUsd: number;
  commissionsEarnedZig: number;
  zesaTotalUsd: number;
  airtimeTotalUsd: number;
  bundlesTotalUsd: number;
  teloneTotal: { USD: number; ZiG: number };
  nyaradzoTotal: { USD: number; ZiG: number };
  monthlySavingsLifeline: number;
  topMeter: string;
  byCategory: CategoryBreakdown[];
}

export interface ScopedAccountAggregate {
  accountTypeId: 1 | 2 | 3 | 4;
  counts: { SUCCESS: number; FAILED: number; RESERVED: number; PENDING: number };
  debitCents: number;
  expectedVatCents: number;
  recordedVatCents: number;
}

export interface ScopedReconciliationSummary {
  byAccount: ScopedAccountAggregate[];
  counts: { SUCCESS: number; FAILED: number; RESERVED: number; PENDING: number };
}

export interface FleetMeterSummary {
  meterNumber: string;
  customerName: string;
  currency: 'USD' | 'ZiG';
  lastAmount: number;
  lastPurchaseAt: string;
}

export interface DatabaseReadiness {
  ok: boolean;
  driver: 'json' | 'postgres';
  latencyMs: number;
}

export type ClaimIdempotencyResult =
  | { kind: 'claimed' }
  | { kind: 'replay'; response: Record<string, any> }
  | { kind: 'conflict'; reason: 'mismatch' | 'pending' | 'expired' };

export type IssueFiscalResult =
  | { status: 'ok'; invoice: FiscalInvoiceResult }
  | { status: 'not_found' }
  | { status: 'forbidden' }
  | { status: 'conflict' };

export interface RateLimitCheckResult {
  allowed: boolean;
  count: number;
  retryAfterSeconds: number;
  // Only populated by the PostgreSQL read path, scoped to this request.
  sessionUser?: DbUser | null;
}

export const CANDIDATE_IDENTIFIERS = new Set(['brianlupao98@gmail.com', 'lupaobrian98@gmail.com', 'lupaob@africau.edu']);

export function transactionStockAccount(tx: Pick<DbTransaction, 'productId' | 'currency' | 'accountTypeId'>): 1 | 2 | 3 | 4 {
  if (tx.accountTypeId && [1, 2, 3, 4].includes(tx.accountTypeId)) return tx.accountTypeId as 1 | 2 | 3 | 4;
  const utility = [15, 24, 41, 42].includes(tx.productId);
  return ((tx.currency === 'USD' ? 3 : 1) + Number(utility)) as 1 | 2 | 3 | 4;
}

export function normalizeLedgerTransaction(tx: DbTransaction, existingId?: string): DbTransaction {
  const accountTypeId = transactionStockAccount(tx);
  const tax = statutoryTaxPolicy(Money.minorUnits(tx.amount), accountTypeId);
  return {
    ...tx,
    id: existingId ?? tx.id,
    accountTypeId,
    vatRate: tax.vatRate,
    vatAmount: tax.vatAmount
  };
}

export function commissionRateBps(productId: number): number {
  if ([24, 41].includes(productId)) return 150;
  if ([30, 31, 32, 33, 40].includes(productId)) return 200;
  if ([15, 42].includes(productId)) return 0;
  return 250;
}

export function computeCommissionAmount(amount: number, productId: number): number {
  return Math.round(Money.minorUnits(amount) * commissionRateBps(productId) / 10_000) / 100;
}

export interface LedgerStore {
  readonly location: string;
  readonly driver: 'json' | 'postgres';
  read<T>(project: (state: LedgerState) => T): Promise<T>;
  mutate<T>(change: (state: LedgerState) => T): Promise<T>;
  ping(): Promise<DatabaseReadiness>;
  findUserByIdentifier(identifier: string): Promise<DbUser | undefined>;
  getUserById(id: string): Promise<DbUser | undefined>;
  createUser(user: DbUser): Promise<DbUser>;
  getLoginAttempt(attemptKey: string, now: number): Promise<LoginAttempt | undefined>;
  recordLoginFailure(attemptKey: string, count: number, expiresAt: number, userId?: string, lockUntil?: number): Promise<void>;
  clearLoginAttempts(attemptKey: string, userId: string, lastLoginIso: string): Promise<void>;
  adjustUserBalance(
    userId: string,
    currency: 'USD' | 'ZiG',
    delta: number,
    accountTypeId?: 1 | 2 | 3 | 4
  ): Promise<{ ok: true; balance: number } | { ok: false; reason: 'not_found' | 'insufficient_funds' }>;
  upsertTransaction(tx: DbTransaction): Promise<DbTransaction>;
  takeRecoveryBatch(nowIso: string, limit: number): Promise<RecoveryBatch>;
  getTransactions(options: TransactionQueryOptions): Promise<DbTransaction[]>;
  getTransactionByReference(reference: string): Promise<DbTransaction | undefined>;
  getLatestUserTransaction(userId: string): Promise<DbTransaction | undefined>;
  getUserAgentMetrics(userId: string, harareDay: string, fromIso?: string, toIso?: string): Promise<ScopedAgentMetrics>;
  getReconciliationSummary(): Promise<ScopedReconciliationSummary>;
  getUserFleetMeters(userId: string, limit?: number): Promise<FleetMeterSummary[]>;
  upsertReservation(reservation: DbReservation): Promise<void>;
  getReservation(reference: string): Promise<DbReservation | undefined>;
  completeReservation(reference: string, status: DbReservation['status']): Promise<void>;
  appendAuditLog(log: DbAuditLog): Promise<void>;
  getAuditLogs(limit?: number): Promise<DbAuditLog[]>;
  getStats(): Promise<{
    totalUsers: number;
    totalTransactions: number;
    totalVolumeUsd: number;
    totalVolumeZig: number;
    activeReservations: number;
    auditLogCount: number;
    databasePath: string;
    meta: LedgerMeta;
  }>;
  claimIdempotency(key: string, owner: string, hash: string, now: number, ttlMs: number): Promise<ClaimIdempotencyResult>;
  lookupIdempotency(key: string): Promise<IdempotencyRecord | undefined>;
  hasIdempotencyKey(key: string): Promise<boolean>;
  releaseIdempotency(key: string): Promise<void>;
  commitIdempotency(
    key: string,
    owner: string,
    hash: string,
    expiresAt: number,
    response: Record<string, any>,
    sideEffects?: IdempotentSideEffects
  ): Promise<Record<string, any>>;
  reconcilePendingTransaction(
    agentReference: string,
    applyResolution: (current: DbTransaction) => DbTransaction,
    options?: { completionKey?: string; fallbackKey?: string }
  ): Promise<DbTransaction | undefined>;
  issueOrGetFiscalInvoice(params: {
    userId: string;
    canReconcile: boolean;
    reference: string;
    receiptNumber?: string;
    buildInvoice: (tx: DbTransaction, counter: number) => FiscalInvoiceResult;
    buildDirectInvoice?: (counter: number) => { receiptKey: string; invoice: FiscalInvoiceResult };
  }): Promise<IssueFiscalResult>;
  getFiscalInvoice(receiptNumber: string): Promise<{ owner: string; invoice: FiscalInvoiceResult } | undefined>;
  consumeRateLimit(bucketKey: string, limit: number, windowMs: number, now: number, readUserId?: string): Promise<RateLimitCheckResult>;
  upsertPaymentOrder(order: DbPaymentOrder): Promise<DbPaymentOrder>;
  recordSandboxCollection(order: DbPaymentOrder): Promise<'created' | 'duplicate' | 'paused'>;
  getPaymentOrder(idOrRef: string): Promise<DbPaymentOrder | undefined>;
  listPendingOrders(limit?: number, offset?: number): Promise<DbPaymentOrder[]>;
  debitWalletAndCreateOrder(params: {
    claim?: WalletClaim;
    pilot?: PilotPolicy;
    order: DbPaymentOrder;
    checkNotPaused?: boolean;
  }): Promise<AtomicWalletOrderResult>;
  transitionOrderToDispatching(orderId: string, nowIso?: string, pilot?: PilotPolicy): Promise<boolean>;
  finalizeOrderRecovery(params: {
    orderId: string;
    agentReference: string;
    outcome: 'SUCCESS' | 'FAILED' | 'PRE_DISPATCH_REFUND';
    nowIso: string;
    transaction?: DbTransaction;
    reason?: string;
    idempotencyKey?: string;
    idempotencyOwner?: string;
    idempotencyResponse?: Record<string, any>;
    refundExceptionCategory?: RecoveryCategory;
  }): Promise<{ settled: boolean; refunded: boolean; alreadyFinalized: boolean }>;
  recordProviderEvent(event: DbProviderEvent): Promise<{ duplicate: boolean }>;
  claimProviderEvent(
    event: DbProviderEvent,
    leaseOwner: string,
    leaseMs: number,
    nowIso: string
  ): Promise<ClaimProviderEventResult>;
  markProviderEventStatus(
    eventKey: string,
    status: ProviderEventStatus,
    options: {
      claimId: string;
      nowIso?: string;
      lastError?: string | null;
      userId?: string;
      orderId?: string;
      reservationReference?: string;
      purpose?: DbProviderEvent['purpose'];
      amount?: number;
      currency?: 'USD' | 'ZiG';
    }
  ): Promise<DbProviderEvent | undefined>;
  completeProviderEventWithEffects(params: {
    claimId: string;
    eventKey: string;
    nowIso: string;
    userId?: string;
    orderId?: string;
    reservationReference?: string;
    purpose?: DbProviderEvent['purpose'];
    amount?: number;
    currency?: 'USD' | 'ZiG';
    balanceAdjustment?: { userId: string; currency: 'USD' | 'ZiG'; delta: number; accountTypeId: 1 | 2 | 3 | 4 };
    orderStatusUpdate?: IdempotentSideEffects['orderStatusUpdate'];
    recoveryException?: DbRecoveryException;
    idempotencyCommit?: { key: string; owner: string; hash: string; expiresAt: number; response: Record<string, any> };
  }): Promise<{ applied: boolean; alreadyProcessed: boolean }>;
  listRecoverableProviderEvents(nowIso: string, limit?: number, offset?: number): Promise<DbProviderEvent[]>;
  listProviderEventsByReference(provider: DbProviderEvent['provider'], providerReference: string): Promise<DbProviderEvent[]>;
  recordRecoveryException(entry: DbRecoveryException): Promise<void>;
  reviewQueue(): Promise<ReviewQueue>;
  reviewCase(input: ReviewInput): Promise<boolean>;
  listRecoveryExceptions(limit?: number): Promise<DbRecoveryException[]>;
  expireStaleReservations(nowIso: string): Promise<number>;
  refundOrderToWallet(orderId: string, reason: string, exceptionId?: string): Promise<{ refunded: boolean; alreadyRefunded: boolean }>;
  getSystemControls(): Promise<SystemControls>;
  setSystemControls(input: { pilotRelease?: string; purchasesPaused: boolean; pauseReason?: string | null; updatedBy?: string | null }): Promise<SystemControls>;
  getOperationalMetrics(nowIso?: string): Promise<OperationalMetrics>;
  getLedgerEntries(userId: string, limit?: number): Promise<DbLedgerEntry[]>;
  verifyLedgerJournal(): Promise<LedgerJournalAudit>;
  close(): Promise<void>;
}
