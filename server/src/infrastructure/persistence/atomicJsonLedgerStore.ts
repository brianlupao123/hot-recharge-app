import { needsReview, nextReview, receiptForReview, type ReviewInput, type ReviewQueue } from '../../domain/services/review';
import { inPilotWindow, type PilotPolicy } from '../../config/pilot';
import { withinBudget } from './pilotBudget';
import { resolveDeliveryRace, walletDelivery } from './walletDelivery';
import { checkSettlementOrder, collectionReview, conflictingOutcome, identityConflict, requireActiveClaim } from '../../domain/services/providerEventGuard';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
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
  LedgerJournalDiscrepancy,
  ProviderEventStatus,
  RecoveryCategory
} from '../../domain/entities/ledger';
import { Money } from '../../domain/value-objects/Money';
import {
  AtomicWalletOrderResult,
  WalletClaim,
  CANDIDATE_IDENTIFIERS,
  ClaimIdempotencyResult,
  ClaimProviderEventResult,
  computeCommissionAmount,
  DatabaseReadiness,
  FleetMeterSummary,
  IdempotentSideEffects,
  IssueFiscalResult,
  LedgerJournalContext,
  LedgerState,
  RecoveryBatch,
  RecoveryPositions,
  LedgerStore,
  LoginAttempt,
  normalizeLedgerTransaction,
  OperationalAlert,
  OperationalMetrics,
  RateLimitCheckResult,
  ScopedAccountAggregate,
  ScopedAgentMetrics,
  ScopedReconciliationSummary,
  SystemControls,
  transactionStockAccount,
  withoutPinSecrets
} from './ledgerStore';

function harareDayOf(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Harare' }).format(new Date(iso));
  } catch {
    return '';
  }
}

type SnapshotStep = { readOnly: boolean; apply: (state: LedgerState, changed: () => void) => void };
const pathQueues = new Map<string, Promise<unknown>>();
const pathVersions = new Map<string, number>();

export class AtomicJsonLedgerStore implements LedgerStore {
  public readonly driver = 'json' as const;
  private state: LedgerState | null = null;
  private loadedVersion = -1;
  private readonly rateBuckets = new Map<string, { count: number; windowEnd: number }>();
  private readonly maxRateBuckets = 50_000;
  private readonly resolvedLocation: string;
  private readonly allowDemoAliases: boolean;

  constructor(
    public readonly location: string,
    private readonly seed: () => LedgerState,
    options?: { allowDemoAliases?: boolean }
  ) {
    this.resolvedLocation = resolve(location);
    this.allowDemoAliases = options?.allowDemoAliases ?? true;
  }

  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const previous = pathQueues.get(this.resolvedLocation) ?? Promise.resolve();
    const run = previous.then(work, work);
    const settled = run.catch(() => undefined);
    pathQueues.set(this.resolvedLocation, settled);
    settled.finally(() => {
      if (pathQueues.get(this.resolvedLocation) === settled) pathQueues.delete(this.resolvedLocation);
    });
    return run;
  }

  private pendingSnapshot?: {
    steps: SnapshotStep[];
    tail: Promise<unknown>;
    committed: Promise<void>;
  };

  // Only synchronous, ordered steps that return detached values may join.
  // A general read/mutation or any peer store accessing this path is a barrier.
  // The caller cannot start dispatch before both debit and arming have resolved
  // in separate committed snapshots. No result escapes a failed rename.
  private snapshotStep<T>(edit: (state: LedgerState, changed: () => void) => T, readOnly = false): Promise<T> {
    let batch = this.pendingSnapshot;
    if (!batch || batch.steps.length >= 64 || batch.tail !== pathQueues.get(this.resolvedLocation)) {
      const steps: SnapshotStep[] = [];
      const committed = this.enqueue(async () => {
        // Give concurrent HTTP handlers one event loop turn to join. No
        // fixed timer, background flushing or change to acknowledgement.
        await new Promise<void>(resolve => setImmediate(resolve));
        if (this.pendingSnapshot?.steps === steps) this.pendingSnapshot = undefined;
        const current = await this.load();
        let working = current;
        let dirty = false;
        for (const step of steps) {
          if (working === current && !step.readOnly) working = structuredClone(current);
          step.apply(working, () => { dirty = true; });
        }
        if (!dirty) return;
        await this.persist(working);
        this.state = working;
      });
      batch = this.pendingSnapshot = { steps, tail: pathQueues.get(this.resolvedLocation)!, committed };
    }
    let result: T;
    batch.steps.push({ readOnly, apply: (state, changed) => { result = edit(state, changed); } });
    return batch.committed.then(() => result);
  }

  private async load(): Promise<LedgerState> {
    const currentVersion = pathVersions.get(this.resolvedLocation) ?? 0;
    if (this.state && this.loadedVersion === currentVersion) return this.state;
    try {
      const parsed = JSON.parse(await readFile(this.location, 'utf8')) as Partial<LedgerState>;
      if (!Array.isArray(parsed?.users) || !Array.isArray(parsed.transactions)) {
        throw new Error('Missing JSON ledger users or transactions');
      }
      const fallback = this.seed();
      const loadedState: LedgerState = {
        users: parsed.users,
        transactions: parsed.transactions,
        reservations: parsed.reservations ?? fallback.reservations,
        auditLogs: parsed.auditLogs ?? fallback.auditLogs,
        attempts: parsed.attempts ?? {},
        idempotency: parsed.idempotency ?? {},
        fiscalInvoices: parsed.fiscalInvoices ?? {},
        paymentOrders: parsed.paymentOrders ?? {},
        providerEvents: parsed.providerEvents ?? {},
        recoveryExceptions: parsed.recoveryExceptions ?? [],
        ledgerEntries: Array.isArray(parsed.ledgerEntries) ? parsed.ledgerEntries : undefined,
        systemControls: parsed.systemControls ?? fallback.systemControls,
        meta: parsed.meta ?? fallback.meta
      };
      if (!loadedState.ledgerEntries) {
        loadedState.ledgerEntries = [];
        for (const u of loadedState.users) this.recordInitialUserJournal(loadedState, u);
      }
      this.state = loadedState;
    } catch (error: any) {
      // Never replace an unreadable, damaged or previously loaded ledger with demo balances.
      if (error?.code !== 'ENOENT' || this.loadedVersion !== -1 || currentVersion !== 0) throw error;
      const initial = this.seed();
      initial.ledgerEntries ??= [];
      for (const u of initial.users) this.recordInitialUserJournal(initial, u);
      await this.persist(initial);
      this.state = initial;
    }
    this.loadedVersion = pathVersions.get(this.resolvedLocation) ?? 0;
    return this.state;
  }

  private async persist(state: LedgerState): Promise<void> {
    state.meta.lastUpdated = new Date().toISOString();
    await mkdir(dirname(this.location), { recursive: true });
    const temp = `${this.location}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await writeFile(temp, JSON.stringify(state), 'utf8');
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          await rename(temp, this.location);
          const nextVer = (pathVersions.get(this.resolvedLocation) ?? 0) + 1;
          pathVersions.set(this.resolvedLocation, nextVer);
          this.loadedVersion = nextVer;
          return;
        } catch (err: any) {
          if (attempt < 4 && (err?.code === 'EPERM' || err?.code === 'EBUSY' || err?.code === 'EACCES')) {
            await new Promise(r => setTimeout(r, 15 * (attempt + 1)));
            continue;
          }
          throw err;
        }
      }
    } catch (error) {
      await unlink(temp).catch(() => undefined);
      throw error;
    }
  }

  async read<T>(project: (state: LedgerState) => T): Promise<T> {
    return this.enqueue(async () => project(await this.load()));
  }

  async mutate<T>(change: (state: LedgerState) => T): Promise<T> {
    return this.enqueue(async () => {
      const state = await this.load();
      const working = structuredClone(state);
      const result = change(working);
      await this.persist(working);
      this.state = working;
      return result;
    });
  }

  async ping(): Promise<DatabaseReadiness> {
    const started = performance.now();
    await this.read(() => undefined);
    return { ok: true, driver: 'json', latencyMs: Math.round((performance.now() - started) * 100) / 100 };
  }

  private matchUser(state: LedgerState, identifier: string): DbUser | undefined {
    const clean = identifier.trim().toLowerCase();
    return state.users.find(
      user =>
        user.phone.toLowerCase() === clean
        || user.email.toLowerCase() === clean
        || user.id.toLowerCase() === clean
        || (this.allowDemoAliases && user.id === 'USR-AU-001' && CANDIDATE_IDENTIFIERS.has(clean))
    );
  }

  private recordInitialUserJournal(state: LedgerState, user: DbUser): void {
    const centsByAcct: [number, number, number, number] = [
      Money.minorUnits(user.stockBalances?.[0] ?? user.walletBalanceZig ?? 0),
      Money.minorUnits(user.stockBalances?.[1] ?? 0),
      Money.minorUnits(user.stockBalances?.[2] ?? user.walletBalanceUsd ?? 0),
      Money.minorUnits(user.stockBalances?.[3] ?? 0)
    ];
    user.stockBalances = [
      centsByAcct[0] / 100,
      centsByAcct[1] / 100,
      centsByAcct[2] / 100,
      centsByAcct[3] / 100
    ];
    user.walletBalanceZig = user.stockBalances[0];
    user.walletBalanceUsd = user.stockBalances[2];
    state.ledgerEntries ??= [];
    const createdAt = user.createdAt || new Date().toISOString();
    for (const accountTypeId of [1, 2, 3, 4] as const) {
      const cents = centsByAcct[accountTypeId - 1];
      if (cents <= 0) continue;
      const entryId = `JRN-OPEN-${user.id}-${accountTypeId}`;
      if (state.ledgerEntries.some(e => e.entryId === entryId || (e.userId === user.id && e.accountTypeId === accountTypeId))) {
        continue;
      }
      state.ledgerEntries.push({
        entryId,
        userId: user.id,
        accountTypeId,
        currency: accountTypeId < 3 ? 'ZiG' : 'USD',
        entryType: 'OPENING_FLOAT',
        deltaCents: cents,
        balanceAfterCents: cents,
        reference: 'USER-INIT',
        createdAt
      });
    }
  }

  private applyBalanceDelta(
    state: LedgerState,
    user: DbUser,
    currency: 'USD' | 'ZiG',
    delta: number,
    accountTypeId?: 1 | 2 | 3 | 4,
    journal?: LedgerJournalContext
  ): { ok: true; balance: number } | { ok: false; reason: 'insufficient_funds' } {
    const targetAccount: 1 | 2 | 3 | 4 = accountTypeId ?? (currency === 'USD' ? 3 : 1);
    const deltaCents = Money.minorUnits(delta);
    const balances: NonNullable<DbUser['stockBalances']> = user.stockBalances ?? [user.walletBalanceZig, 0, user.walletBalanceUsd, 0];
    const index = targetAccount - 1;
    const currentCents = Money.minorUnits(balances[index] ?? 0);
    const nextCents = currentCents + deltaCents;
    if (nextCents < 0) return { ok: false, reason: 'insufficient_funds' };
    const nextBalance = nextCents / 100;
    user.stockBalances = balances;
    user.stockBalances[index] = nextBalance;
    if (targetAccount === 3) user.walletBalanceUsd = nextBalance;
    if (targetAccount === 1) user.walletBalanceZig = nextBalance;
    if (deltaCents !== 0) {
      const entryType: LedgerEntryType = journal?.entryType ?? (deltaCents > 0 ? 'DEPOSIT' : 'MANUAL_ADJUSTMENT');
      state.ledgerEntries ??= [];
      state.ledgerEntries.push({
        entryId: journal?.entryId ?? `JRN-${randomUUID()}`,
        userId: user.id,
        accountTypeId: targetAccount,
        currency,
        entryType,
        deltaCents,
        balanceAfterCents: nextCents,
        ...(journal?.orderId ? { orderId: journal.orderId } : {}),
        ...(journal?.reference ? { reference: journal.reference } : {}),
        createdAt: journal?.createdAt ?? new Date().toISOString()
      });
    }
    return { ok: true, balance: nextBalance };
  }

  private saveTxInState(state: LedgerState, tx: DbTransaction): DbTransaction {
    const previous = state.transactions.find(item => item.agentReference === tx.agentReference);
    const record = normalizeLedgerTransaction(tx, previous?.id);
    const review = collectionReview(record);
    if (review) this.insertRecoveryException(state, review);
    state.transactions = [record, ...state.transactions.filter(item => item.agentReference !== tx.agentReference)];
    return record;
  }

  findUserByIdentifier(identifier: string): Promise<DbUser | undefined> {
    return this.read(state => {
      const user = this.matchUser(state, identifier);
      return user ? structuredClone(user) : undefined;
    });
  }

  getUserById(id: string): Promise<DbUser | undefined> {
    return this.snapshotStep(state => {
      const user = state.users.find(item => item.id === id);
      return user ? withoutPinSecrets(structuredClone(user)) : undefined;
    }, true);
  }

  createUser(user: DbUser): Promise<DbUser> {
    return this.mutate(state => {
      if (state.users.some(item => item.phone.toLowerCase() === user.phone.toLowerCase() || item.email.toLowerCase() === user.email.toLowerCase())) {
        throw new Error('An account with this phone number or email already exists.');
      }
      const persisted = structuredClone(user);
      state.users.push(persisted);
      this.recordInitialUserJournal(state, persisted);
      return withoutPinSecrets(structuredClone(persisted));
    });
  }

  getLoginAttempt(attemptKey: string, now: number): Promise<LoginAttempt | undefined> {
    return this.read(state => {
      const attempt = state.attempts[attemptKey];
      return attempt && attempt.expiresAt > now ? attempt : undefined;
    });
  }

  recordLoginFailure(attemptKey: string, count: number, expiresAt: number, userId?: string, lockUntil?: number): Promise<void> {
    return this.mutate(state => {
      const now = Date.now();
      for (const [key, entry] of Object.entries(state.attempts)) {
        if (entry.expiresAt <= now) delete state.attempts[key];
      }
      state.attempts[attemptKey] = { count, expiresAt };
      if (userId) {
        const user = state.users.find(item => item.id === userId);
        if (user) {
          user.failedAttempts = count;
          user.lockedUntil = lockUntil;
        }
      }
    });
  }

  clearLoginAttempts(attemptKey: string, userId: string, lastLoginIso: string): Promise<void> {
    return this.mutate(state => {
      delete state.attempts[attemptKey];
      const user = state.users.find(item => item.id === userId);
      if (user) {
        user.failedAttempts = 0;
        user.lockedUntil = undefined;
        user.lastLogin = lastLoginIso;
      }
    });
  }

  adjustUserBalance(
    userId: string,
    currency: 'USD' | 'ZiG',
    delta: number,
    accountTypeId?: 1 | 2 | 3 | 4
  ): Promise<{ ok: true; balance: number } | { ok: false; reason: 'not_found' | 'insufficient_funds' }> {
    return this.mutate(state => {
      const user = state.users.find(item => item.id === userId);
      if (!user) return { ok: false as const, reason: 'not_found' as const };
      return this.applyBalanceDelta(state, user, currency, delta, accountTypeId);
    });
  }

  upsertTransaction(tx: DbTransaction): Promise<DbTransaction> {
    return this.mutate(state => this.saveTxInState(state, tx));
  }

  async takeRecoveryBatch(nowIso: string, limit: number): Promise<RecoveryBatch> {
    return this.enqueue(async () => {
      const state = await this.load();
      const positions: RecoveryPositions = { ...state.meta.recoveryPositions };
      const select = <T>(queue: keyof RecoveryBatch, rows: T[], stamp: (row: T) => string, id: (row: T) => string) => {
        const cursor = positions[queue];
        const ordered = rows.sort((a, b) => Date.parse(stamp(a)) - Date.parse(stamp(b)) || id(a).localeCompare(id(b)));
        const remaining = cursor ? ordered.filter(row => {
          const delta = Date.parse(stamp(row)) - Date.parse(cursor.at);
          return Date.parse(stamp(row)) <= Date.parse(cursor.horizon) &&
            (delta > 0 || (delta === 0 && id(row).localeCompare(cursor.id) > 0));
        }) : ordered;
        const source = remaining.length ? remaining : ordered;
        const batch = source.slice(0, limit);
        const last = batch[batch.length - 1];
        if (source.length > limit) {
          positions[queue] = {
            at: stamp(last), id: id(last), horizon: (remaining.length && cursor?.horizon) || nowIso
          };
        } else delete positions[queue];
        return batch;
      };
      const transactions = select('transactions', state.transactions.filter(tx => tx.status === 'PENDING'),
        tx => tx.timestamp, tx => tx.id);
      const orders = select('orders', Object.values(state.paymentOrders ?? {}).filter(order =>
        order.status === 'WALLET_DEBITED' || order.status === 'FULFILLMENT_PENDING'),
        order => order.createdAt, order => order.orderId);
      const events = select('events', Object.values(state.providerEvents ?? {}).filter(event => {
        if (event.status === 'PROCESSING') return !event.leaseExpiresAt || Date.parse(event.leaseExpiresAt) <= Date.parse(nowIso);
        if (event.status === 'RECEIVED') return true;
        if (event.status !== 'RETRY_PENDING') return false;
        const delay = (event.attemptCount ?? 1) <= 1 ? 0 : Math.min(300, 2 ** (event.attemptCount ?? 1));
        return Date.parse(event.updatedAt ?? event.receivedAt) + delay * 1000 <= Date.parse(nowIso);
      }), event => event.updatedAt ?? event.receivedAt, event => event.eventKey);

      if (Object.keys(positions).length || state.meta.recoveryPositions) {
        const next: LedgerState = { ...state, meta: { ...state.meta, recoveryPositions: positions } };
        if (!Object.keys(positions).length) delete next.meta.recoveryPositions;
        await this.persist(next);
        this.state = next;
      }
      return structuredClone({ transactions, orders, events });
    });
  }

  getTransactions({ userId, nullUserOnly, limit = 50, offset = 0, fromIso, toIso, status, sortOrder = 'desc' }: Parameters<LedgerStore['getTransactions']>[0]): Promise<DbTransaction[]> {
    const safeOffset = Math.max(0, Math.trunc(offset));
    const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.trunc(limit)) : undefined;
    const fromMs = fromIso ? Date.parse(fromIso) : undefined;
    const toMs = toIso ? Date.parse(toIso) : undefined;
    const dir = sortOrder === 'asc' ? 1 : -1;
    return this.read(state => {
      const filtered = state.transactions
        .filter(item => (nullUserOnly ? !item.userId : (!userId || item.userId === userId)))
        .filter(item => (!status || item.status === status))
        .filter(item => {
          const ts = Date.parse(item.timestamp);
          if (fromMs !== undefined && Number.isFinite(fromMs) && ts < fromMs) return false;
          if (toMs !== undefined && Number.isFinite(toMs) && ts > toMs) return false;
          return true;
        })
        .sort((a, b) => ((Date.parse(a.timestamp) - Date.parse(b.timestamp)) || a.id.localeCompare(b.id)) * dir);
      const slice = safeLimit === undefined ? filtered.slice(safeOffset) : filtered.slice(safeOffset, safeOffset + safeLimit);
      return structuredClone(slice);
    });
  }

  getTransactionByReference(reference: string): Promise<DbTransaction | undefined> {
    return this.read(state => {
      const tx = state.transactions.find(item => item.reference === reference || item.agentReference === reference);
      return tx ? structuredClone(tx) : undefined;
    });
  }

  getLatestUserTransaction(userId: string): Promise<DbTransaction | undefined> {
    return this.read(state => {
      const tx = state.transactions.find(item => item.userId === userId);
      return tx ? structuredClone(tx) : undefined;
    });
  }

  getUserAgentMetrics(userId: string, harareDay: string, fromIso?: string, toIso?: string): Promise<ScopedAgentMetrics> {
    const fromMs = fromIso ? Date.parse(fromIso) : undefined;
    const toMs = toIso ? Date.parse(toIso) : undefined;
    return this.read(state => {
      const rows = state.transactions
        .filter(item => item.userId === userId)
        .filter(item => {
          const ts = Date.parse(item.timestamp);
          if (fromMs !== undefined && Number.isFinite(fromMs) && ts < fromMs) return false;
          if (toMs !== undefined && Number.isFinite(toMs) && ts > toMs) return false;
          return true;
        });
      const settled = rows.filter(item => item.status === 'SUCCESS');
      const pendingCount = rows.filter(item => item.status === 'PENDING' || item.status === 'RESERVED').length;
      const failedCount = rows.filter(item => item.status === 'FAILED').length;
      const sumCents = (currency: 'USD' | 'ZiG') =>
        settled.filter(item => item.currency === currency).reduce((sum, item) => sum + Money.minorUnits(item.amount), 0) / 100;
      const commTotal = (currency: 'USD' | 'ZiG') =>
        Math.round(
          settled
            .filter(item => item.currency === currency)
            .reduce((sum, item) => sum + Money.minorUnits(computeCommissionAmount(item.amount, item.productId)), 0)
        ) / 100;

      const byCatMap = new Map<string, { productId: number; productName: string; currency: 'USD' | 'ZiG'; amountCents: number; count: number }>();
      for (const item of settled) {
        const key = `${item.productId}:${item.currency}`;
        const entry = byCatMap.get(key) ?? {
          productId: item.productId,
          productName: item.productName,
          currency: item.currency,
          amountCents: 0,
          count: 0
        };
        entry.amountCents += Money.minorUnits(item.amount);
        entry.count += 1;
        byCatMap.set(key, entry);
      }

      const sumCategory = (predicate: (item: DbTransaction) => boolean, currency: 'USD' | 'ZiG') =>
        settled
          .filter(item => item.currency === currency && predicate(item))
          .reduce((sum, item) => sum + Money.minorUnits(item.amount), 0) / 100;
      const isZesa = (p: number) => p === 24 || p === 41;
      const isNyaradzo = (p: number) => p === 15 || p === 42;
      const isTelone = (p: number) => [30, 31, 32, 33, 40].includes(p);
      const isBundleOrPin = (item: DbTransaction) =>
        !isZesa(item.productId) &&
        !isNyaradzo(item.productId) &&
        !isTelone(item.productId) &&
        ([16, 35, 47, 111].includes(item.productId) || Boolean((item as unknown as Record<string, unknown>).productCode));
      const isAirtime = (item: DbTransaction) =>
        !isZesa(item.productId) && !isNyaradzo(item.productId) && !isTelone(item.productId) && !isBundleOrPin(item);

      const meters = new Map<string, { count: number; lastTs: number }>();
      let savingsCents = 0;
      const harareMonth = harareDay.slice(0, 7);
      for (const item of settled) {
        if (isZesa(item.productId)) {
          const prev = meters.get(item.target) ?? { count: 0, lastTs: 0 };
          const ts = Date.parse(item.timestamp) || 0;
          meters.set(item.target, { count: prev.count + 1, lastTs: Math.max(prev.lastTs, ts) });
          if (item.currency === 'USD' && harareDayOf(item.timestamp).startsWith(harareMonth)) {
            const kwh = Number((item as unknown as Record<string, unknown>).kwh ?? 0);
            if (Number.isFinite(kwh) && kwh > 0) {
              savingsCents += Math.max(0, Math.round(kwh * 12) - Money.minorUnits(item.amount));
            }
          }
        }
      }
      const topMeter =
        [...meters.entries()].sort((a, b) => b[1].count - a[1].count || b[1].lastTs - a[1].lastTs)[0]?.[0] ??
        'No settled meter purchases';

      return {
        transactionCount: rows.length,
        totalSettledCount: settled.length,
        todaySalesCount: settled.filter(item => harareDayOf(item.timestamp) === harareDay).length,
        pendingCount,
        failedCount,
        settledUsd: sumCents('USD'),
        settledZig: sumCents('ZiG'),
        commissionsEarnedUsd: commTotal('USD'),
        commissionsEarnedZig: commTotal('ZiG'),
        zesaTotalUsd: sumCategory(item => isZesa(item.productId), 'USD'),
        airtimeTotalUsd: sumCategory(isAirtime, 'USD'),
        bundlesTotalUsd: sumCategory(isBundleOrPin, 'USD'),
        teloneTotal: {
          USD: sumCategory(item => isTelone(item.productId), 'USD'),
          ZiG: sumCategory(item => isTelone(item.productId), 'ZiG')
        },
        nyaradzoTotal: {
          USD: sumCategory(item => isNyaradzo(item.productId), 'USD'),
          ZiG: sumCategory(item => isNyaradzo(item.productId), 'ZiG')
        },
        monthlySavingsLifeline: savingsCents / 100,
        topMeter,
        byCategory: [...byCatMap.values()]
          .sort((a, b) => b.amountCents - a.amountCents)
          .slice(0, 20)
          .map(entry => ({
            productId: entry.productId,
            productName: entry.productName,
            currency: entry.currency,
            amount: entry.amountCents / 100,
            count: entry.count
          }))
      };
    });
  }

  getReconciliationSummary(): Promise<ScopedReconciliationSummary> {
    return this.read(state => {
      const accountMap = new Map<1 | 2 | 3 | 4, ScopedAccountAggregate>();
      for (const id of [1, 2, 3, 4] as const) {
        accountMap.set(id, {
          accountTypeId: id,
          counts: { SUCCESS: 0, FAILED: 0, RESERVED: 0, PENDING: 0 },
          debitCents: 0,
          expectedVatCents: 0,
          recordedVatCents: 0
        });
      }
      const counts = { SUCCESS: 0, FAILED: 0, RESERVED: 0, PENDING: 0 };
      for (const tx of state.transactions) {
        const accountTypeId = transactionStockAccount(tx);
        const agg = accountMap.get(accountTypeId)!;
        agg.counts[tx.status]++;
        counts[tx.status]++;
        if (tx.status === 'SUCCESS') {
          const gross = Money.minorUnits(tx.amount);
          const normalized = normalizeLedgerTransaction(tx, tx.id);
          agg.debitCents += gross;
          agg.expectedVatCents += Money.minorUnits(normalized.vatAmount);
          agg.recordedVatCents += Money.minorUnits(tx.vatAmount);
        }
      }
      return { byAccount: ([1, 2, 3, 4] as const).map(id => accountMap.get(id)!), counts };
    });
  }

  getUserFleetMeters(userId: string, limit = 50): Promise<FleetMeterSummary[]> {
    return this.read(state => {
      const meters = new Map<string, FleetMeterSummary>();
      for (const tx of state.transactions) {
        if (tx.userId === userId && tx.status === 'SUCCESS' && (tx.productId === 24 || tx.productId === 41) && tx.target && !meters.has(tx.target)) {
          meters.set(tx.target, {
            meterNumber: tx.target,
            customerName: tx.customerName || 'Registered Meter',
            currency: tx.currency,
            lastAmount: tx.amount,
            lastPurchaseAt: tx.timestamp
          });
          if (meters.size >= limit) break;
        }
      }
      return [...meters.values()];
    });
  }

  upsertReservation(reservation: DbReservation): Promise<void> {
    return this.mutate(state => {
      state.reservations = [...state.reservations.filter(item => item.reference !== reservation.reference), reservation];
    });
  }

  getReservation(reference: string): Promise<DbReservation | undefined> {
    return this.read(state => state.reservations.find(item => item.reference === reference));
  }

  completeReservation(reference: string, status: DbReservation['status']): Promise<void> {
    return this.mutate(state => {
      const reservation = state.reservations.find(item => item.reference === reference);
      if (reservation) reservation.status = status;
    });
  }

  appendAuditLog(log: DbAuditLog): Promise<void> {
    return this.snapshotStep((state, changed) => {
      changed();
      state.auditLogs.unshift(log);
      if (state.auditLogs.length > 5_000) state.auditLogs.length = 5_000;
    });
  }

  getAuditLogs(limit = 50): Promise<DbAuditLog[]> {
    return this.read(state => state.auditLogs.slice(0, limit));
  }

  getStats() {
    return this.read(state => ({
      totalUsers: state.users.length,
      totalTransactions: state.transactions.length,
      totalVolumeUsd: state.transactions.filter(t => t.currency === 'USD').reduce((sum, t) => sum + Money.minorUnits(t.amount), 0) / 100,
      totalVolumeZig: state.transactions.filter(t => t.currency === 'ZiG').reduce((sum, t) => sum + Money.minorUnits(t.amount), 0) / 100,
      activeReservations: state.reservations.filter(t => t.status === 'RESERVED').length,
      auditLogCount: state.auditLogs.length,
      databasePath: this.location,
      meta: state.meta
    }));
  }

  claimIdempotency(key: string, owner: string, hash: string, now: number, ttlMs: number): Promise<ClaimIdempotencyResult> {
    return this.mutate(state => {
      const existing = state.idempotency[key];
      if (existing) {
        if (existing.owner !== owner || existing.hash !== hash) return { kind: 'conflict' as const, reason: 'mismatch' as const };
        if (existing.response && existing.expiresAt >= now) return { kind: 'replay' as const, response: { ...existing.response, idempotent: true } };
        return { kind: 'conflict' as const, reason: existing.response ? ('expired' as const) : ('pending' as const) };
      }
      state.idempotency[key] = { owner, hash, expiresAt: now + ttlMs };
      return { kind: 'claimed' as const };
    });
  }

  lookupIdempotency(key: string) {
    return this.snapshotStep(state => structuredClone(state.idempotency[key]), true);
  }

  hasIdempotencyKey(key: string): Promise<boolean> {
    return this.read(state => Boolean(state.idempotency[key]));
  }

  releaseIdempotency(key: string): Promise<void> {
    return this.mutate(state => {
      const existing = state.idempotency[key];
      if (existing && !existing.response) delete state.idempotency[key];
    });
  }

  commitIdempotency(
    key: string,
    owner: string,
    hash: string,
    expiresAt: number,
    response: Record<string, any>,
    sideEffects?: IdempotentSideEffects
  ): Promise<Record<string, any>> {
    const settle = (state: LedgerState) => {
      if (sideEffects?.providerClaim) {
        const event = state.providerEvents?.[sideEffects.providerClaim.eventKey];
        if (!event) throw new Error('Missing payment claim.');
        requireActiveClaim(event, sideEffects.providerClaim.claimId, new Date().toISOString());
      }
      if (sideEffects?.balanceAdjustment) {
        const { userId, currency, delta, accountTypeId } = sideEffects.balanceAdjustment;
        const user = state.users.find(item => item.id === userId);
        if (!user) throw new Error('Account not found for balance adjustment.');
        const res = this.applyBalanceDelta(state, user, currency, delta, accountTypeId, {
          entryId: 'JRN-IDM-' + key,
          entryType: delta > 0 ? 'DEPOSIT' : 'MANUAL_ADJUSTMENT',
          reference: key
        });
        if (!res.ok) throw new Error('Insufficient account balance.');
      }
      if (sideEffects?.transaction) {
        this.saveTxInState(state, sideEffects.transaction);
      }
      if (sideEffects?.reservation) {
        state.reservations = [...state.reservations.filter(item => item.reference !== sideEffects.reservation!.reference), sideEffects.reservation];
      }
      if (sideEffects?.reservationStatus) {
        const entry = state.reservations.find(item => item.reference === sideEffects.reservationStatus!.reference);
        if (entry) entry.status = sideEffects.reservationStatus.status;
      }
      if (sideEffects?.paymentOrder) {
        state.paymentOrders ??= {};
        state.paymentOrders[sideEffects.paymentOrder.orderId] = sideEffects.paymentOrder;
      }
      if (sideEffects?.orderStatusUpdate) {
        state.paymentOrders ??= {};
        const order = state.paymentOrders[sideEffects.orderStatusUpdate.orderId];
        if (order) {
          order.status = sideEffects.orderStatusUpdate.status;
          order.updatedAt = new Date().toISOString();
          if (sideEffects.orderStatusUpdate.statusReason !== undefined) {
            order.statusReason = sideEffects.orderStatusUpdate.statusReason;
          }
          if (sideEffects.orderStatusUpdate.walletDebited !== undefined) {
            order.walletDebited = sideEffects.orderStatusUpdate.walletDebited;
          }
          if (sideEffects.orderStatusUpdate.walletRefunded !== undefined) {
            order.walletRefunded = sideEffects.orderStatusUpdate.walletRefunded;
          }
        }
      }
      if (sideEffects?.refundOrder) {
        this.applyRefundInState(
          state,
          sideEffects.refundOrder.orderId,
          sideEffects.refundOrder.reason,
          sideEffects.refundOrder.exceptionId ?? `EXC-REF-${sideEffects.refundOrder.orderId}`,
          'REFUND_ISSUED'
        );
      }
      state.idempotency[key] = { owner, hash, expiresAt, response };
      return response;
    };
    // Only combine straight-through delivered wallet receipts. Keep refunds,
    // provider callbacks, reservations and other adjustments isolated.
    const delivery = walletDelivery(key, owner, sideEffects);
    if (delivery) {
      const { tx, update } = delivery;
      return this.snapshotStep((state, changed) => {
        const order = state.paymentOrders?.[update.orderId];
        const claim = state.idempotency[key];
        if (!order || order.userId !== owner || order.agentReference !== tx.agentReference ||
            order.status !== 'FULFILLMENT_PENDING' || !order.walletDebited || order.walletRefunded ||
            order.paymentMethod !== 'Wallet' || order.currency !== tx.currency || order.amount !== tx.amount ||
            order.productId !== tx.productId || order.target !== tx.target ||
            !claim || claim.owner !== owner || claim.hash !== hash || claim.response ||
            state.transactions.some(item => item.agentReference === tx.agentReference)) return;
        const result = settle(state);
        changed();
        return result;
      }).then(result => result ?? resolveDeliveryRace(this, update.orderId, key, owner, hash));
    }
    return this.mutate(settle);
  }

  reconcilePendingTransaction(
    agentReference: string,
    applyResolution: (current: DbTransaction) => DbTransaction,
    options?: { completionKey?: string; fallbackKey?: string }
  ): Promise<DbTransaction | undefined> {
    return this.mutate(state => {
      const current = state.transactions.find(item => item.agentReference === agentReference);
      if (!current) return undefined;
      if (current.status !== 'PENDING') return current;
      const resolved = this.saveTxInState(state, applyResolution(current));
      if (options?.completionKey) {
        const reservation = state.reservations.find(item => item.reference === agentReference);
        if (reservation && resolved.status === 'SUCCESS') reservation.status = 'COMPLETED';
      }
      const idempKey = options?.completionKey || options?.fallbackKey;
      if (idempKey && state.idempotency[idempKey]) {
        const existing = state.idempotency[idempKey];
        const resp = existing.response ?? {};
        const envelope = 'reservation' in resp ? 'reservation' : 'recharge';
        existing.response = { ...resp, success: resolved.status !== 'FAILED', [envelope]: resolved };
      }
      return resolved;
    });
  }

  issueOrGetFiscalInvoice(params: {
    userId: string;
    canReconcile: boolean;
    reference: string;
    receiptNumber?: string;
    buildInvoice: (tx: DbTransaction, counter: number) => FiscalInvoiceResult;
    buildDirectInvoice?: (counter: number) => { receiptKey: string; invoice: FiscalInvoiceResult };
  }): Promise<IssueFiscalResult> {
    return this.mutate(state => {
      const tx = state.transactions.find(
        row =>
          (!params.userId ? !row.userId : row.userId === params.userId || params.canReconcile)
          && (
            (params.reference && (row.id === params.reference || row.agentReference === params.reference || row.reference === params.reference))
            || (params.receiptNumber && row.receiptNumber === params.receiptNumber)
          )
      );
      if (tx) {
        if (!params.canReconcile && tx.userId !== params.userId) return { status: 'forbidden' as const };
        const key = 'receipt:' + (tx.receiptNumber || tx.agentReference);
        const existing = state.fiscalInvoices[key];
        if (existing) {
          if (existing.owner !== params.userId && !params.canReconcile) return { status: 'conflict' as const };
          return { status: 'ok' as const, invoice: structuredClone(existing.invoice) };
        }
        state.meta.fiscalCounter = (state.meta.fiscalCounter ?? 1042) + 1;
        const invoice = params.buildInvoice(tx, state.meta.fiscalCounter);
        state.fiscalInvoices[key] = { owner: tx.userId ?? params.userId, invoice };
        return { status: 'ok' as const, invoice: structuredClone(invoice) };
      }

      if (!params.buildDirectInvoice) return { status: 'not_found' as const };
      if (params.receiptNumber) {
        const directKey = 'receipt:' + params.receiptNumber;
        const saved = state.fiscalInvoices[directKey];
        if (saved) {
          if (saved.owner !== params.userId) return { status: 'conflict' as const };
          return { status: 'ok' as const, invoice: structuredClone(saved.invoice) };
        }
      }
      state.meta.fiscalCounter = (state.meta.fiscalCounter ?? 1042) + 1;
      const { receiptKey, invoice } = params.buildDirectInvoice(state.meta.fiscalCounter);
      state.fiscalInvoices[receiptKey] = { owner: params.userId, invoice };
      return { status: 'ok' as const, invoice: structuredClone(invoice) };
    });
  }

  getFiscalInvoice(receiptNumber: string): Promise<{ owner: string; invoice: FiscalInvoiceResult } | undefined> {
    return this.read(state => state.fiscalInvoices[receiptNumber]);
  }

  async consumeRateLimit(bucketKey: string, limit: number, windowMs: number, now: number): Promise<RateLimitCheckResult> {
    const existing = this.rateBuckets.get(bucketKey);
    if (!existing || existing.windowEnd <= now) {
      if (this.rateBuckets.has(bucketKey)) this.rateBuckets.delete(bucketKey);
      while (this.rateBuckets.size >= this.maxRateBuckets) {
        const oldest = this.rateBuckets.keys().next().value;
        if (oldest !== undefined) this.rateBuckets.delete(oldest);
        else break;
      }
      this.rateBuckets.set(bucketKey, { count: 1, windowEnd: now + windowMs });
      return { allowed: true, count: 1, retryAfterSeconds: Math.ceil(windowMs / 1000) };
    }
    if (existing.count >= limit) {
      return { allowed: false, count: existing.count, retryAfterSeconds: Math.max(1, Math.ceil((existing.windowEnd - now) / 1000)) };
    }
    existing.count += 1;
    return { allowed: true, count: existing.count, retryAfterSeconds: Math.max(1, Math.ceil((existing.windowEnd - now) / 1000)) };
  }

  recordSandboxCollection(order: DbPaymentOrder): Promise<'created' | 'duplicate' | 'paused'> {
    return this.mutate(state => {
      if (state.systemControls?.purchasesPaused) return 'paused' as const;
      const orders = state.paymentOrders ??= {};
      if (orders[order.orderId] || Object.values(orders).some(row => row.agentReference === order.agentReference)) {
        return 'duplicate' as const;
      }
      if (order.status === 'DELIVERED') {
        const user = state.users.find(item => item.id === order.userId);
        if (!user || !this.applyBalanceDelta(state, user, order.currency, order.amount, order.accountTypeId, {
          entryId: 'JRN-SBX-' + order.orderId,
          entryType: 'SANDBOX_DEPOSIT',
          orderId: order.orderId,
          reference: order.agentReference,
          createdAt: order.updatedAt
        }).ok) {
          throw new Error('Sandbox deposit rejected');
        }
      }
      orders[order.orderId] = structuredClone(order);
      return 'created' as const;
    });
  }

  upsertPaymentOrder(order: DbPaymentOrder): Promise<DbPaymentOrder> {
    return this.mutate(state => {
      state.paymentOrders ??= {};
      state.paymentOrders[order.orderId] = order;
      return structuredClone(order);
    });
  }

  getPaymentOrder(idOrRef: string): Promise<DbPaymentOrder | undefined> {
    return this.read(state => {
      const orders = Object.values(state.paymentOrders ?? {});
      const match = orders.find(
        item => item.orderId === idOrRef || item.agentReference === idOrRef || item.rechargeReference === idOrRef || item.providerReference === idOrRef
      );
      return match ? structuredClone(match) : undefined;
    });
  }

  listPendingOrders(limit = 100, offset = 0): Promise<DbPaymentOrder[]> {
    const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 500));
    const safeOffset = Math.max(0, Math.trunc(offset));
    const pendingStatuses = new Set(['INITIATED', 'COLLECTION_PENDING', 'COLLECTION_CONFIRMED', 'WALLET_DEBITED', 'FULFILLMENT_PENDING']);
    return this.read(state =>
      structuredClone(
        Object.values(state.paymentOrders ?? {})
          .filter(item => pendingStatuses.has(item.status))
          .sort((a, b) => (Date.parse(a.createdAt) - Date.parse(b.createdAt)) || a.orderId.localeCompare(b.orderId))
          .slice(safeOffset, safeOffset + safeLimit)
      )
    );
  }

  debitWalletAndCreateOrder(params: {
    claim?: WalletClaim;
    pilot?: PilotPolicy;
    order: DbPaymentOrder;
    checkNotPaused?: boolean;
  }): Promise<AtomicWalletOrderResult> {
    return this.snapshotStep<AtomicWalletOrderResult>((state, changed) => {
      if (params.checkNotPaused && state.systemControls?.purchasesPaused) {
        return { kind: 'paused' as const, pauseReason: state.systemControls.pauseReason ?? null };
      }
      const orders = state.paymentOrders ?? {};
      if (
        (params.claim && state.idempotency[params.claim.key]) ||
        orders[params.order.orderId]
        || Object.values(orders).some(item => item.agentReference === params.order.agentReference)
        || state.transactions.some(item => item.agentReference === params.order.agentReference)
      ) {
        return { kind: 'duplicate_reference' as const };
      }
      if (!params.order.userId) return { kind: 'not_found' as const };

      if (params.pilot) {
        const pilot = params.pilot;
        let total = 0;
        let personal = 0;
        for (const row of Object.values(orders)) {
          if (!row.walletDebited || row.currency !== pilot.currency ||
              (Date.parse(row.createdAt) < Date.parse(pilot.startsAt) && row.pilotApproval !== pilot.approvalRef)) continue;
          total += Money.minorUnits(row.amount);
          if (row.userId === params.order.userId) personal += Money.minorUnits(row.amount);
        }
        if (state.recoveryExceptions?.some(item => !item.resolved) ||
            !withinBudget(pilot, params.order, state.systemControls?.pilotRelease, total, personal)) {
          return { kind: 'pilot_blocked' as const };
        }
      }
      const user = state.users.find(item => item.id === params.order.userId);
      if (!user) return { kind: 'not_found' as const };
      const adjusted = this.applyBalanceDelta(state, user, params.order.currency, -params.order.amount, params.order.accountTypeId, {
        entryId: 'JRN-DEB-' + params.order.orderId,
        entryType: 'RECHARGE_DEBIT',
        orderId: params.order.orderId,
        reference: params.order.agentReference,
        createdAt: params.order.createdAt
      });
      if (!adjusted.ok) return { kind: 'insufficient_funds' as const };

      const persistedOrder: DbPaymentOrder = {
        ...params.order,
        ...(params.pilot ? { pilotApproval: params.pilot.approvalRef, pilotRelease: params.pilot.releaseId,
          fundingRef: params.pilot.fundingRef } : {}),
        status: 'WALLET_DEBITED',
        walletDebited: true,
        walletRefunded: false
      };
      state.paymentOrders ??= {};
      state.paymentOrders[persistedOrder.orderId] = persistedOrder;
      if (params.claim) {
        const { key, owner, hash, expiresAt } = params.claim;
        state.idempotency[key] = { owner, hash, expiresAt };
      }

      changed();
      return { kind: 'created' as const, order: structuredClone(persistedOrder), balance: adjusted.balance };
    });
  }

  transitionOrderToDispatching(orderId: string, nowIso = new Date().toISOString(), pilot?: PilotPolicy): Promise<boolean> {
    return this.snapshotStep((state, changed) => {
      if (pilot && (state.systemControls?.purchasesPaused || state.systemControls?.pilotRelease !== pilot.releaseId ||
          !inPilotWindow(pilot))) return false;
      const current = state.paymentOrders?.[orderId];
      if (!current || current.status !== 'WALLET_DEBITED') return false;
      const order = state.paymentOrders![orderId];
      order.status = 'FULFILLMENT_PENDING';
      order.updatedAt = nowIso;
      changed();
      return true;
    });
  }

  private applyRefundInState(
    state: LedgerState,
    orderId: string,
    reason: string,
    exceptionId: string,
    category: RecoveryCategory = 'REFUND_ISSUED',
    nowIso = new Date().toISOString()
  ): { refunded: boolean; alreadyRefunded: boolean } {
    state.paymentOrders ??= {};
    const order = state.paymentOrders[orderId];
    if (!order) return { refunded: false, alreadyRefunded: false };
    if (order.walletRefunded) return { refunded: false, alreadyRefunded: true };
    if (!order.walletDebited || !order.userId) return { refunded: false, alreadyRefunded: false };
    const user = state.users.find(item => item.id === order.userId);
    if (!user) return { refunded: false, alreadyRefunded: false };
    const adjusted = this.applyBalanceDelta(state, user, order.currency, order.amount, order.accountTypeId, {
      entryId: 'JRN-REF-' + order.orderId,
      entryType: 'ORDER_REFUND',
      orderId: order.orderId,
      reference: order.agentReference,
      createdAt: nowIso
    });
    if (!adjusted.ok) return { refunded: false, alreadyRefunded: false };
    order.walletRefunded = true;
    order.status = 'REFUNDED';
    order.statusReason = reason;
    order.updatedAt = nowIso;
    state.recoveryExceptions ??= [];
    if (!state.recoveryExceptions.some(item => item.id === exceptionId)) {
      state.recoveryExceptions.unshift({
        id: exceptionId,
        orderId: order.orderId,
        agentReference: order.agentReference,
        userId: order.userId,
        category,
        amount: order.amount,
        currency: order.currency,
        resolved: true,
        createdAt: nowIso,
        detail: reason
      });
    }
    return { refunded: true, alreadyRefunded: false };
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
  }): Promise<{ settled: boolean; refunded: boolean; alreadyFinalized: boolean }> {
    return this.mutate(state => {
      state.paymentOrders ??= {};
      const order = state.paymentOrders[params.orderId];
      if (!order) return { settled: false, refunded: false, alreadyFinalized: false };
      if (order.status === 'DELIVERED' || order.status === 'REFUNDED') {
        const review = conflictingOutcome(order, params.outcome, params.nowIso);
        if (review) this.insertRecoveryException(state, review);
        return { settled: false, refunded: false, alreadyFinalized: true };
      }

      if (params.outcome === 'PRE_DISPATCH_REFUND') {
        if (order.status !== 'WALLET_DEBITED' || order.walletRefunded) {
          return { settled: false, refunded: false, alreadyFinalized: order.walletRefunded };
        }
        if (params.transaction) this.saveTxInState(state, params.transaction);
        const refund = this.applyRefundInState(
          state,
          order.orderId,
          params.reason || 'Pre-dispatch crash recovery refund before carrier submission.',
          `EXC-REF-${order.orderId}`,
          params.refundExceptionCategory ?? 'REFUND_ISSUED',
          params.nowIso
        );
        if (params.idempotencyKey && params.idempotencyResponse) {
          const existing = state.idempotency[params.idempotencyKey];
          state.idempotency[params.idempotencyKey] = {
            owner: existing?.owner ?? params.idempotencyOwner ?? order.userId ?? '',
            hash: existing?.hash ?? '',
            expiresAt: existing?.expiresAt ?? (Date.parse(params.nowIso) + 24 * 60 * 60_000),
            response: params.idempotencyResponse
          };
        }
        return { settled: false, refunded: refund.refunded, alreadyFinalized: false };
      }

      let settled = false;
      let refunded = false;
      if (params.transaction) this.saveTxInState(state, params.transaction);

      if (params.outcome === 'SUCCESS') {
        order.status = 'DELIVERED';
        order.statusReason = params.reason ?? order.statusReason;
        order.updatedAt = params.nowIso;
        settled = true;
      } else if (order.walletDebited && !order.walletRefunded) {
        const res = this.applyRefundInState(
          state,
          order.orderId,
          params.reason || 'Refunded automatically after confirmed upstream failure.',
          `EXC-REF-${order.orderId}`,
          params.refundExceptionCategory ?? 'REFUND_ISSUED',
          params.nowIso
        );
        refunded = res.refunded;
      } else {
        order.status = 'FAILED';
        order.statusReason = params.reason ?? order.statusReason;
        order.updatedAt = params.nowIso;
      }

      if (params.idempotencyKey && (params.idempotencyResponse || state.idempotency[params.idempotencyKey])) {
        const existing = state.idempotency[params.idempotencyKey];
        if (params.idempotencyResponse) {
          state.idempotency[params.idempotencyKey] = {
            owner: existing?.owner ?? params.idempotencyOwner ?? order.userId ?? '',
            hash: existing?.hash ?? '',
            expiresAt: existing?.expiresAt ?? (Date.parse(params.nowIso) + 24 * 60 * 60_000),
            response: params.idempotencyResponse
          };
        } else if (existing && params.transaction) {
          const resp = existing.response ?? {};
          const envelope = 'reservation' in resp ? 'reservation' : 'recharge';
          existing.response = { ...resp, success: params.transaction.status !== 'FAILED', [envelope]: params.transaction };
        }
      }

      return { settled, refunded, alreadyFinalized: false };
    });
  }

  recordProviderEvent(event: DbProviderEvent): Promise<{ duplicate: boolean }> {
    return this.mutate(state => {
      state.providerEvents ??= {};
      if (state.providerEvents[event.eventKey]) return { duplicate: true };
      state.providerEvents[event.eventKey] = {
        ...event,
        status: event.status ?? 'RECEIVED',
        attemptCount: event.attemptCount ?? 1,
        updatedAt: event.updatedAt ?? event.receivedAt
      };
      return { duplicate: false };
    });
  }

  claimProviderEvent(
    event: DbProviderEvent,
    leaseOwner: string,
    leaseMs: number,
    nowIso: string
  ): Promise<ClaimProviderEventResult> {
    const nowMs = Date.parse(nowIso);
    const leaseExpiresAt = new Date(nowMs + leaseMs).toISOString();
    return this.snapshotStep<ClaimProviderEventResult>((state, changed) => {
      state.providerEvents ??= {};
      const existing = state.providerEvents[event.eventKey];
      if (existing) {
        const status = existing.status ?? 'PROCESSED';
        const reason = identityConflict(existing, event);
        if (status === 'PROCESSED' || status === 'MANUAL_REVIEW' || status === 'FAILED') {
          const snapshot = structuredClone(existing);
          if (reason) return { kind: 'conflict' as const, event: snapshot, reason };
          return status === 'PROCESSED'
            ? { kind: 'already_processed' as const, event: snapshot }
            : { kind: 'terminal_rejected' as const, event: snapshot };
        }
        if (reason) {
          const nextEvent: DbProviderEvent = {
            ...existing,
            status: 'MANUAL_REVIEW',
            leaseOwner: undefined,
            leaseExpiresAt: undefined,
            updatedAt: nowIso,
            lastError: reason
          };
          state.providerEvents[event.eventKey] = nextEvent;
          changed();
          return { kind: 'conflict' as const, event: structuredClone(nextEvent), reason };
        }
        if (status === 'PROCESSING' && existing.leaseExpiresAt && Date.parse(existing.leaseExpiresAt) > nowMs) {
          return { kind: 'in_progress' as const, event: structuredClone(existing) };
        }

        const claimed: DbProviderEvent = {
          ...existing,
          status: 'PROCESSING',
          attemptCount: (existing.attemptCount ?? 0) + 1,
          leaseOwner,
          leaseExpiresAt,
          updatedAt: nowIso
        };
        state.providerEvents[event.eventKey] = claimed;
        changed();
        return { kind: 'claimed' as const, event: structuredClone(claimed) };
      }

      const created: DbProviderEvent = {
        ...event,
        status: 'PROCESSING',
        attemptCount: 1,
        leaseOwner,
        leaseExpiresAt,
        updatedAt: nowIso
      };
      state.providerEvents[event.eventKey] = created;
      changed();
      return { kind: 'claimed' as const, event: structuredClone(created) };
    });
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
  ): Promise<DbProviderEvent | undefined> {
    const nowIso = options?.nowIso ?? new Date().toISOString();
    return this.mutate(state => {
      state.providerEvents ??= {};
      const existing = state.providerEvents[eventKey];
      if (!existing) return undefined;
      requireActiveClaim(existing, options.claimId, nowIso);
      const next: DbProviderEvent = {
        ...existing,
        status,
        updatedAt: nowIso,
        processedAt: status === 'PROCESSED' ? nowIso : existing.processedAt,
        leaseOwner: status === 'PROCESSING' ? existing.leaseOwner : undefined,
        leaseExpiresAt: status === 'PROCESSING' ? existing.leaseExpiresAt : undefined,
        lastError: options?.lastError === null ? undefined : (options?.lastError ?? existing.lastError),
        userId: options?.userId ?? existing.userId,
        orderId: options?.orderId ?? existing.orderId,
        reservationReference: options?.reservationReference ?? existing.reservationReference,
        purpose: options?.purpose ?? existing.purpose,
        amount: options?.amount ?? existing.amount,
        currency: options?.currency ?? existing.currency
      };
      state.providerEvents[eventKey] = next;
      return structuredClone(next);
    });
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
  }): Promise<{ applied: boolean; alreadyProcessed: boolean }> {
    const complete = (state: LedgerState) => {
      state.providerEvents ??= {};
      const existing = state.providerEvents[params.eventKey];
      if (!existing) throw new Error(`Provider event ${params.eventKey} not found.`);
      requireActiveClaim(existing, params.claimId, params.nowIso);
      if (params.orderStatusUpdate) {
        const id = params.orderStatusUpdate.orderId;
        checkSettlementOrder(state.paymentOrders?.[id], id, existing, params.userId);
      }

      if (params.balanceAdjustment) {
        const { userId, currency, delta, accountTypeId } = params.balanceAdjustment;
        const user = state.users.find(item => item.id === userId);
        if (!user) throw new Error('Account not found for provider event balance credit.');
        const res = this.applyBalanceDelta(state, user, currency, delta, accountTypeId, {
          entryId: 'JRN-EVT-' + params.eventKey,
          entryType: params.purpose === 'late_expiry_refund' ? 'LATE_EXPIRY_CREDIT' : 'DEPOSIT',
          orderId: params.orderId,
          reference: params.eventKey,
          createdAt: params.nowIso
        });
        if (!res.ok) throw new Error('Insufficient account balance for provider event adjustment.');
      }
      if (params.orderStatusUpdate) {
        state.paymentOrders ??= {};
        const order = state.paymentOrders[params.orderStatusUpdate.orderId];
        if (order) {
          order.status = params.orderStatusUpdate.status;
          order.updatedAt = params.nowIso;
          if (params.orderStatusUpdate.statusReason !== undefined) order.statusReason = params.orderStatusUpdate.statusReason;
          if (params.orderStatusUpdate.walletDebited !== undefined) order.walletDebited = params.orderStatusUpdate.walletDebited;
          if (params.orderStatusUpdate.walletRefunded !== undefined) order.walletRefunded = params.orderStatusUpdate.walletRefunded;
        }
      }
      if (params.recoveryException) this.insertRecoveryException(state, params.recoveryException);
      if (params.idempotencyCommit) {
        const ic = params.idempotencyCommit;
        state.idempotency[ic.key] = { owner: ic.owner, hash: ic.hash, expiresAt: ic.expiresAt, response: ic.response };
      }

      state.providerEvents[params.eventKey] = {
        ...existing,
        status: 'PROCESSED',
        processedAt: params.nowIso,
        updatedAt: params.nowIso,
        leaseOwner: undefined,
        leaseExpiresAt: undefined,
        lastError: undefined,
        userId: params.userId ?? existing.userId,
        orderId: params.orderId ?? existing.orderId,
        reservationReference: params.reservationReference ?? existing.reservationReference,
        purpose: params.purpose ?? existing.purpose,
        amount: params.amount ?? existing.amount,
        currency: params.currency ?? existing.currency
      };
      return { applied: true, alreadyProcessed: false };
    };
    const credit = params.balanceAdjustment;
    if (params.purpose !== 'deposit' || !credit || params.orderId || params.reservationReference ||
        params.orderStatusUpdate || params.recoveryException || params.idempotencyCommit) {
      return this.mutate(complete);
    }

    // Standalone deposits only touch one user and one event. Keep those
    // changes private until validation succeeds so an expired lease cannot
    // reject a different customer's deposit in the same snapshot.
    return this.snapshotStep((state, changed) => {
      const index = state.users.findIndex(user => user.id === credit.userId);
      const users = index < 0 ? [] : [structuredClone(state.users[index])];
      const receipt = state.providerEvents?.[params.eventKey];
      const providerEvents: Record<string, DbProviderEvent> = {};
      if (receipt) providerEvents[params.eventKey] = structuredClone(receipt);
      const draft: LedgerState = { ...state, users, providerEvents, ledgerEntries: [] };
      let result;
      try { result = complete(draft); }
      catch (error) { return { error }; }
      state.users[index] = users[0];
      state.providerEvents![params.eventKey] = draft.providerEvents![params.eventKey];
      state.ledgerEntries ??= [];
      state.ledgerEntries.push(...(draft.ledgerEntries ?? []));
      changed();
      return { result };
    }).then(outcome => {
      if ('error' in outcome) throw outcome.error;
      return outcome.result;
    });
  }

  listRecoverableProviderEvents(nowIso: string, limit = 100, offset = 0): Promise<DbProviderEvent[]> {
    const nowMs = Date.parse(nowIso);
    const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 500));
    const safeOffset = Math.max(0, Math.trunc(offset));
    return this.read(state =>
      structuredClone(
        Object.values(state.providerEvents ?? {})
          .filter(item => {
            const st = item.status ?? 'PROCESSED';
            if (st === 'RECEIVED' || st === 'RETRY_PENDING') return true;
            if (st === 'PROCESSING') {
              return !item.leaseExpiresAt || Date.parse(item.leaseExpiresAt) <= nowMs;
            }
            return false;
          })
          .sort(
            (a, b) =>
              (Date.parse(a.updatedAt ?? a.receivedAt) - Date.parse(b.updatedAt ?? b.receivedAt)) ||
              (Date.parse(a.receivedAt) - Date.parse(b.receivedAt)) ||
              a.eventKey.localeCompare(b.eventKey)
          )
          .slice(safeOffset, safeOffset + safeLimit)
      )
    );
  }

  listProviderEventsByReference(provider: DbProviderEvent['provider'], providerReference: string): Promise<DbProviderEvent[]> {
    return this.read(state =>
      structuredClone(
        Object.values(state.providerEvents ?? {}).filter(
          item => item.provider === provider && item.providerReference === providerReference
        )
      )
    );
  }

  private insertRecoveryException(state: LedgerState, entry: DbRecoveryException) {
    state.recoveryExceptions ??= [];
    if (state.recoveryExceptions.some(item => item.id === entry.id)) return;
    state.recoveryExceptions.unshift(entry);
    if (state.recoveryExceptions.length > 2000) {
      state.recoveryExceptions = state.recoveryExceptions.filter((item, i) => i < 2000 || !item.resolved);
    }
  }

  recordRecoveryException(entry: DbRecoveryException): Promise<void> {
    return this.mutate(state => this.insertRecoveryException(state, entry));
  }

  reviewQueue(): Promise<ReviewQueue> {
    return this.read(state => structuredClone({
      receipts: Object.values(state.providerEvents ?? {}).filter(needsReview).slice(0, 100).map(receiptForReview),
      exceptions: (state.recoveryExceptions ?? []).filter(e => !e.resolved).slice(0, 100),
      outstandingOrders: Object.values(state.paymentOrders ?? {}).filter(o =>
        ['INITIATED','COLLECTION_PENDING','COLLECTION_CONFIRMED','WALLET_DEBITED','FULFILLMENT_PENDING','EXCEPTION'].includes(o.status)).length
    }));
  }

  reviewCase(input: ReviewInput): Promise<boolean> {
    return this.mutate(state => {
      const row = input.kind === 'receipt'
        ? Object.values(state.providerEvents ?? {}).find(e => e.eventKey === input.id && needsReview(e))
        : state.recoveryExceptions?.find(e => e.id === input.id && !e.resolved);
      if (!row) return false;
      const review = nextReview(row.review, input);
      if (!review) return false;
      row.review = review;
      if ('resolved' in row) row.resolved = Boolean(review.evidenceRef);
      return true;
    });
  }

  listRecoveryExceptions(limit = 100): Promise<DbRecoveryException[]> {
    return this.read(state => structuredClone((state.recoveryExceptions ?? []).slice(0, limit)));
  }

  expireStaleReservations(nowIso: string): Promise<number> {
    const nowMs = Date.parse(nowIso);
    // Every callback sweeps reservations. Empty sweeps must not replace
    // the ledger. Real expirations and their linked orders commit together.
    return this.snapshotStep((state, changed) => {
      let expired = 0;
      const expiredRefs = new Set<string>();
      for (const item of state.reservations) {
        if (item.status === 'RESERVED' && Date.parse(item.expiresAt) <= nowMs) {
          item.status = 'EXPIRED';
          expired++;
          expiredRefs.add(item.reference);
        }
      }
      if (expired) changed();
      if (expiredRefs.size > 0 && state.paymentOrders) {
        for (const order of Object.values(state.paymentOrders)) {
          if (order.rechargeReference && expiredRefs.has(order.rechargeReference) && ['INITIATED', 'COLLECTION_PENDING'].includes(order.status)) {
            order.status = 'EXPIRED';
            order.updatedAt = nowIso;
            order.statusReason = 'Reservation window elapsed before settlement.';
          }
        }
      }
      return expired;
    });
  }

  refundOrderToWallet(
    orderId: string,
    reason: string,
    exceptionId = `EXC-REF-${orderId}`
  ): Promise<{ refunded: boolean; alreadyRefunded: boolean }> {
    return this.mutate(state => this.applyRefundInState(state, orderId, reason, exceptionId, 'REFUND_ISSUED'));
  }

  getSystemControls(): Promise<SystemControls> {
    return this.snapshotStep(state => ({
      pilotRelease: state.systemControls?.pilotRelease,
      purchasesPaused: state.systemControls?.purchasesPaused ?? false,
      pauseReason: state.systemControls?.pauseReason ?? null,
      updatedAt: state.systemControls?.updatedAt ?? state.meta.initializedAt,
      updatedBy: state.systemControls?.updatedBy ?? 'system'
    }), true);
  }

  setSystemControls(input: { pilotRelease?: string; purchasesPaused: boolean; pauseReason?: string | null; updatedBy?: string | null }): Promise<SystemControls> {
    return this.mutate(state => {
      const now = new Date().toISOString();
      const next: SystemControls = {
        pilotRelease: input.purchasesPaused ? undefined : input.pilotRelease,
        purchasesPaused: input.purchasesPaused,
        pauseReason: input.pauseReason ?? null,
        updatedAt: now,
        updatedBy: input.updatedBy ?? null
      };
      state.systemControls = next;
      state.auditLogs.unshift({
        id: 'AUD-CTRL-' + randomUUID(),
        timestamp: now,
        endpoint: '/api/v3/admin/controls/purchases',
        method: input.purchasesPaused ? 'PAUSE' : 'RESUME',
        statusCode: 200,
        durationMs: 0
      });
      if (state.auditLogs.length > 5_000) state.auditLogs.length = 5_000;
      return next;
    });
  }

  getOperationalMetrics(nowIso = new Date().toISOString()): Promise<OperationalMetrics> {
    const staleCutoffMs = Date.parse(nowIso) - 5 * 60_000;
    return this.read(state => {
      const controls = state.systemControls ?? {
        purchasesPaused: false,
        pauseReason: null,
        updatedAt: state.meta.initializedAt,
        updatedBy: 'system'
      };
      const pending = state.transactions.filter(item => item.status === 'PENDING');
      const stalePendingOver5m = pending.filter(item => Date.parse(item.timestamp) <= staleCutoffMs).length;
      const activeReservations = state.reservations.filter(item => item.status === 'RESERVED').length;
      const unresolvedRecoveryExceptions = (state.recoveryExceptions ?? []).filter(item => !item.resolved).length;
      const events = Object.values(state.providerEvents ?? {});
      const pendingProviderEvents = events.filter(item =>
        ['RECEIVED', 'PROCESSING', 'RETRY_PENDING'].includes(item.status ?? 'PROCESSED')
      ).length;
      const manualReviewProviderEvents = events.filter(item => (item.status ?? 'PROCESSED') === 'MANUAL_REVIEW').length;
      const alerts: OperationalAlert[] = [];
      if (controls.purchasesPaused) {
        alerts.push({
          code: 'PURCHASES_PAUSED',
          severity: 'WARN',
          message: controls.pauseReason || 'New purchases are paused while reconciliation continues.'
        });
      }
      if (manualReviewProviderEvents > 0) {
        alerts.push({
          code: 'MANUAL_REVIEW_PROVIDER_EVENTS',
          severity: 'CRITICAL',
          message: `${manualReviewProviderEvents} provider callback event(s) require manual review.`
        });
      }
      if (pendingProviderEvents > 0) {
        alerts.push({
          code: 'UNRESOLVED_PROVIDER_EVENTS',
          severity: 'WARN',
          message: `${pendingProviderEvents} provider callback event(s) are pending recovery completion.`
        });
      }
      if (unresolvedRecoveryExceptions > 0) {
        alerts.push({
          code: 'UNRESOLVED_RECOVERY_EXCEPTIONS',
          severity: 'CRITICAL',
          message: `${unresolvedRecoveryExceptions} unresolved payment recovery exception(s) require inspection.`
        });
      }
      if (stalePendingOver5m > 0) {
        alerts.push({
          code: 'STALE_PENDING_TRANSACTIONS',
          severity: 'WARN',
          message: `${stalePendingOver5m} transaction(s) have remained PENDING for over 5 minutes.`
        });
      }
      return {
        purchasesPaused: controls.purchasesPaused,
        pauseReason: controls.pauseReason,
        pendingTransactions: pending.length,
        stalePendingOver5m,
        activeReservations,
        unresolvedRecoveryExceptions,
        pendingProviderEvents,
        manualReviewProviderEvents,
        alerts
      };
    });
  }

  async getLedgerEntries(userId: string, limit = 100): Promise<DbLedgerEntry[]> {
    const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 1_000));
    return this.read(state =>
      structuredClone(
        (state.ledgerEntries ?? [])
          .filter(item => item.userId === userId)
          .sort((a, b) => (Date.parse(b.createdAt) - Date.parse(a.createdAt)) || b.entryId.localeCompare(a.entryId))
          .slice(0, safeLimit)
      )
    );
  }

  async verifyLedgerJournal(): Promise<LedgerJournalAudit> {
    return this.read(state => {
      const entries = state.ledgerEntries ?? [];
      const sumMap = new Map<string, { userId: string; accountTypeId: 1 | 2 | 3 | 4; currency: 'USD' | 'ZiG'; sumCents: number }>();
      for (const entry of entries) {
        const key = `${entry.userId}:${entry.accountTypeId}:${entry.currency}`;
        const cur = sumMap.get(key) ?? {
          userId: entry.userId,
          accountTypeId: entry.accountTypeId,
          currency: entry.currency,
          sumCents: 0
        };
        cur.sumCents += entry.deltaCents;
        sumMap.set(key, cur);
      }

      const discrepancies: LedgerJournalDiscrepancy[] = [];
      const seenKeys = new Set<string>();
      let accountsChecked = 0;

      for (const user of state.users) {
        const balances = user.stockBalances ?? [user.walletBalanceZig, 0, user.walletBalanceUsd, 0];
        for (const accountTypeId of [1, 2, 3, 4] as const) {
          const currency: 'USD' | 'ZiG' = accountTypeId < 3 ? 'ZiG' : 'USD';
          const key = `${user.id}:${accountTypeId}:${currency}`;
          seenKeys.add(key);
          accountsChecked++;
          const stockCents = Money.minorUnits(balances[accountTypeId - 1] ?? 0);
          const journalCents = sumMap.get(key)?.sumCents ?? 0;
          if (stockCents !== journalCents) {
            discrepancies.push({
              userId: user.id,
              accountTypeId,
              currency,
              stockBalanceCents: stockCents,
              journalSumCents: journalCents
            });
          }
        }
      }

      for (const [key, item] of sumMap.entries()) {
        if (!seenKeys.has(key)) {
          accountsChecked++;
          discrepancies.push({
            userId: item.userId,
            accountTypeId: item.accountTypeId,
            currency: item.currency,
            stockBalanceCents: -1,
            journalSumCents: item.sumCents
          });
        }
      }

      return {
        accountsChecked,
        journalEntries: entries.length,
        discrepancyCount: discrepancies.length,
        discrepancies: discrepancies.slice(0, 100)
      };
    });
  }

  async close(): Promise<void> {
    await (pathQueues.get(this.resolvedLocation) ?? Promise.resolve());
  }
}
