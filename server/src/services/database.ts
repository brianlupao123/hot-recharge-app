import { readConfig, type Config } from '../config';
import type { FiscalInvoiceResult } from '../domain/entities/fiscal';
import type {
  DbAuditLog,
  DbPaymentOrder,
  DbProviderEvent,
  DbRecoveryException,
  DbReservation,
  DbTransaction,
  DbUser,
  ProviderEventStatus,
  RecoveryCategory
} from '../domain/entities/ledger';
import type { ILedgerRepository } from '../domain/repositories/ILedgerRepository';
import { configuredLedgerStore } from '../infrastructure/persistence/configuredLedgerStore';
import { ledgerSeed } from '../infrastructure/persistence/ledgerSeed';
import {
  IdempotentSideEffects,
  LedgerState,
  LedgerStore,
  normalizeLedgerTransaction,
  transactionStockAccount,
  TransactionQueryOptions,
  withoutPinSecrets
} from '../infrastructure/persistence/ledgerStore';
import type { WalletClaim } from '../infrastructure/persistence/ledgerStore';
import { sanitizeLog } from '../infrastructure/security/piiMasker';
import { hashPinAsync, verifyPinAsync } from '../infrastructure/security/pinCrypto';

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60_000;

export { transactionStockAccount };

export function saveLedgerTransaction(state: LedgerState, tx: DbTransaction): DbTransaction {
  const previous = state.transactions.find(item => item.agentReference === tx.agentReference);
  const record = normalizeLedgerTransaction(tx, previous?.id);
  state.transactions = [record, ...state.transactions.filter(item => item.agentReference !== tx.agentReference)];
  return record;
}

export class DatabaseService implements ILedgerRepository {
  private readonly seedDemoRegistrationFloat: boolean;

  constructor(public readonly store: LedgerStore, options?: { seedDemoRegistrationFloat?: boolean },
    public readonly pilot?: Config['pilot']) {
    this.seedDemoRegistrationFloat = options?.seedDemoRegistrationFloat ?? true;
  }

  checkReadiness() {
    return this.store.ping();
  }

  async registerUser(
    name: string,
    phone: string,
    email: string,
    pin: string,
    profile?: { accountType?: string; nationalId?: string }
  ): Promise<DbUser> {
    const digest = await hashPinAsync(pin);
    const now = new Date().toISOString();
    const initialUsd = this.seedDemoRegistrationFloat ? 50 : 0;
    const initialZig = this.seedDemoRegistrationFloat ? 1_000 : 0;
    const user: DbUser = {
      id: `USR-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim().toLowerCase(),
      ...digest,
      ...profile,
      walletBalanceUsd: initialUsd,
      walletBalanceZig: initialZig,
      stockBalances: [initialZig, 0, initialUsd, 0],
      createdAt: now,
      lastLogin: now,
      failedAttempts: 0
    };
    return this.store.createUser(user);
  }

  async attemptLogin(
    identifier: string,
    pin: string,
    ip = 'local',
    now = Date.now()
  ): Promise<{ user: DbUser | null; retryAfter?: number }> {
    const clean = identifier.trim().toLowerCase();
    const key = `${ip}:${clean}`;
    const [previous, user] = await Promise.all([
      this.store.getLoginAttempt(key, now),
      this.store.findUserByIdentifier(identifier)
    ]);

    if (previous && previous.count >= MAX_ATTEMPTS) {
      return { user: null, retryAfter: Math.max(1, Math.ceil((previous.expiresAt - now) / 1000)) };
    }

    const valid = user && !user.disabledAt ? await verifyPinAsync(pin, user.salt, user.pinHash, user.pinIterations) : false;
    if (!user || user.disabledAt || !valid) {
      const count = (previous?.count ?? 0) + 1;
      const expiresAt = count >= MAX_ATTEMPTS ? now + LOCKOUT_MS : previous?.expiresAt ?? now + LOCKOUT_MS;
      const lockedUntil = count >= MAX_ATTEMPTS ? expiresAt : undefined;
      await this.store.recordLoginFailure(key, count, expiresAt, user?.id, lockedUntil);
      return { user: null, retryAfter: count >= MAX_ATTEMPTS ? LOCKOUT_MS / 1000 : undefined };
    }

    const lastLogin = new Date(now).toISOString();
    await this.store.clearLoginAttempts(key, user.id, lastLogin);
    user.failedAttempts = 0;
    user.lockedUntil = undefined;
    user.lastLogin = lastLogin;
    return { user: withoutPinSecrets(user) };
  }

  async authenticateUser(identifier: string, pin: string): Promise<DbUser | null> {
    return (await this.attemptLogin(identifier, pin)).user;
  }

  getUserById(id: string) {
    return this.store.getUserById(id);
  }

  async deductUserBalance(userId: string, amount: number, currency: 'USD' | 'ZiG') {
    if (amount <= 0) return false;
    const res = await this.store.adjustUserBalance(userId, currency, -amount);
    return res.ok;
  }

  async depositUserBalance(userId: string, amount: number, currency: 'USD' | 'ZiG') {
    if (amount <= 0) return false;
    const res = await this.store.adjustUserBalance(userId, currency, amount);
    return res.ok;
  }

  saveTransaction(tx: DbTransaction): Promise<DbTransaction> {
    return this.store.upsertTransaction(tx);
  }

  getTransactions(limit = 50, userId?: string, options?: Omit<TransactionQueryOptions, 'limit' | 'userId'>) {
    return this.store.getTransactions({ ...options, userId, limit });
  }

  getTransactionByReference(reference: string) {
    return this.store.getTransactionByReference(reference);
  }

  getLatestUserTransaction(userId: string) {
    return this.store.getLatestUserTransaction(userId);
  }

  getUserAgentMetrics(userId: string, harareDay: string, fromIso?: string, toIso?: string) {
    return this.store.getUserAgentMetrics(userId, harareDay, fromIso, toIso);
  }

  getReconciliationSummary() {
    return this.store.getReconciliationSummary();
  }

  getUserFleetMeters(userId: string, limit = 50) {
    return this.store.getUserFleetMeters(userId, limit);
  }

  async saveReservation(reservation: DbReservation): Promise<DbReservation> {
    await this.store.upsertReservation(reservation);
    return reservation;
  }

  getReservation(reference: string) {
    return this.store.getReservation(reference);
  }

  completeReservation(reference: string, status: 'COMPLETED' | 'CANCELLED' | 'EXPIRED' = 'COMPLETED') {
    return this.store.completeReservation(reference, status);
  }

  logAudit(log: DbAuditLog) {
    return this.store.appendAuditLog(sanitizeLog(log) as DbAuditLog);
  }

  getAuditLogs(limit = 50) {
    return this.store.getAuditLogs(limit);
  }

  getStats() {
    return this.store.getStats();
  }

  claimIdempotency(key: string, owner: string, hash: string, now: number, ttlMs: number) {
    return this.store.claimIdempotency(key, owner, hash, now, ttlMs);
  }

  hasIdempotencyKey(key: string) {
    return this.store.hasIdempotencyKey(key);
  }

  releaseIdempotency(key: string) {
    return this.store.releaseIdempotency(key);
  }

  commitIdempotency(
    key: string,
    owner: string,
    hash: string,
    expiresAt: number,
    response: Record<string, any>,
    sideEffects?: IdempotentSideEffects
  ) {
    return this.store.commitIdempotency(key, owner, hash, expiresAt, response, sideEffects);
  }

  reconcilePendingTransaction(
    agentReference: string,
    applyResolution: (current: DbTransaction) => DbTransaction,
    options?: { completionKey?: string; fallbackKey?: string }
  ) {
    return this.store.reconcilePendingTransaction(agentReference, applyResolution, options);
  }

  issueOrGetFiscalInvoice(params: {
    userId: string;
    canReconcile: boolean;
    reference: string;
    receiptNumber?: string;
    buildInvoice: (tx: DbTransaction, counter: number) => FiscalInvoiceResult;
    buildDirectInvoice?: (counter: number) => { receiptKey: string; invoice: FiscalInvoiceResult };
  }) {
    return this.store.issueOrGetFiscalInvoice(params);
  }

  getFiscalInvoice(receiptNumber: string) {
    return this.store.getFiscalInvoice(receiptNumber);
  }

  consumeRateLimit(bucketKey: string, limit: number, windowMs: number, now = Date.now(), readUserId?: string) {
    return this.store.consumeRateLimit(bucketKey, limit, windowMs, now, readUserId);
  }

  upsertPaymentOrder(order: DbPaymentOrder) {
    return this.store.upsertPaymentOrder(order);
  }

  recordSandboxCollection(order: DbPaymentOrder) {
    if (!order.sandboxPayerTag || order.paymentMethod === 'Wallet' || order.purpose === 'recharge' ||
        order.walletDebited || order.walletRefunded ||
        (order.status === 'DELIVERED' && (!order.userId || order.purpose !== 'deposit' || order.rechargeReference))) {
      throw new Error('Invalid simulated collection');
    }
    return this.store.recordSandboxCollection(order);
  }

  getPaymentOrder(idOrRef: string) {
    return this.store.getPaymentOrder(idOrRef);
  }

  listPendingOrders(limit = 100, offset = 0) {
    return this.store.listPendingOrders(limit, offset);
  }

  debitWalletAndCreateOrder(params: { order: DbPaymentOrder; checkNotPaused?: boolean; claim?: WalletClaim }) {
    if (params.claim && (params.claim.owner !== params.order.userId ||
        params.claim.key !== 'recharge:' + params.order.agentReference)) throw new Error('Invalid wallet claim');
    return this.store.debitWalletAndCreateOrder({ ...params, pilot: this.pilot });
  }

  transitionOrderToDispatching(orderId: string, nowIso?: string) {
    return this.store.transitionOrderToDispatching(orderId, nowIso, this.pilot);
  }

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
  }) {
    return this.store.finalizeOrderRecovery(params);
  }

  recordProviderEvent(event: DbProviderEvent) {
    return this.store.recordProviderEvent(event);
  }

  claimProviderEvent(event: DbProviderEvent, leaseOwner: string, leaseMs: number, nowIso = new Date().toISOString()) {
    return this.store.claimProviderEvent(event, leaseOwner, leaseMs, nowIso);
  }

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
  ) {
    return this.store.markProviderEventStatus(eventKey, status, options);
  }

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
  }) {
    return this.store.completeProviderEventWithEffects(params);
  }

  listRecoverableProviderEvents(nowIso = new Date().toISOString(), limit = 100, offset = 0) {
    return this.store.listRecoverableProviderEvents(nowIso, limit, offset);
  }

  listProviderEventsByReference(provider: DbProviderEvent['provider'], providerReference: string) {
    return this.store.listProviderEventsByReference(provider, providerReference);
  }

  recordRecoveryException(entry: DbRecoveryException) {
    return this.store.recordRecoveryException(entry);
  }

  listRecoveryExceptions(limit = 100) {
    return this.store.listRecoveryExceptions(limit);
  }

  expireStaleReservations(nowIso = new Date().toISOString()) {
    return this.store.expireStaleReservations(nowIso);
  }

  refundOrderToWallet(orderId: string, reason: string, exceptionId?: string) {
    return this.store.refundOrderToWallet(orderId, reason, exceptionId);
  }

  getSystemControls() {
    return this.store.getSystemControls();
  }

  setSystemControls(input: { pilotRelease?: string; purchasesPaused: boolean; pauseReason?: string | null; updatedBy?: string | null }) {
    return this.store.setSystemControls(input);
  }

  getOperationalMetrics(nowIso = new Date().toISOString()) {
    return this.store.getOperationalMetrics(nowIso);
  }

  getLedgerEntries(userId: string, limit = 100) {
    return this.store.getLedgerEntries(userId, limit);
  }

  verifyLedgerJournal() {
    return this.store.verifyLedgerJournal();
  }
}

export function createDatabaseService(config: Config) {
  const seedDemoRegistrationFloat = !config.production && !(config.hot.apiToken || config.hot.accessCode);
  return new DatabaseService(configuredLedgerStore(config, () => ledgerSeed(!config.restricted)), {
    seedDemoRegistrationFloat
  }, config.pilot);
}

export const createDatabase = createDatabaseService;
export const Database = createDatabaseService(readConfig());
