import { createHash, randomUUID } from 'node:crypto';
import { readConfig } from '../config';
import type { DbUser, DbTransaction, DbReservation, DbAuditLog } from '../domain/entities/ledger';
import type { ILedgerRepository } from '../domain/repositories/ILedgerRepository';
import { Money } from '../domain/value-objects/Money';
import { statutoryTaxPolicy } from '../domain/tariffs/statutoryTaxPolicy';
import { configuredLedgerStore } from '../infrastructure/persistence/configuredLedgerStore';
import type { LedgerState, LedgerStore } from '../infrastructure/persistence/ledgerStore';
import { hashPin, verifyPin, PIN_ITERATIONS } from '../infrastructure/security/pinCrypto';
import { sanitizeLog } from '../infrastructure/security/piiMasker';
import { ledgerSeed } from '../infrastructure/persistence/ledgerSeed';

export type { DbUser, DbTransaction, DbReservation, DbAuditLog } from '../domain/entities/ledger';

const LOCKOUT_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const DUMMY_DIGEST = '0'.repeat(64);
const CANDIDATE_IDENTIFIERS = new Set(['brianlupao98@gmail.com', 'lupaobrian98@gmail.com', 'lupaob@africau.edu']);

export function transactionStockAccount(tx: Pick<DbTransaction, 'productId' | 'currency' | 'accountTypeId'>) {
  if (tx.accountTypeId) return tx.accountTypeId;
  const utility = [15, 24, 41, 42].includes(tx.productId);
  return (tx.currency === 'USD' ? 3 : 1) + Number(utility);
}

function findUser(state: LedgerState, identifier: string): DbUser | undefined {
  const clean = identifier.trim().toLowerCase();
  return state.users.find((user) =>
    user.phone.toLowerCase() === clean || user.email.toLowerCase() === clean || user.id.toLowerCase() === clean
    || (user.id === 'USR-AU-001' && CANDIDATE_IDENTIFIERS.has(clean)));
}

export function saveLedgerTransaction(state: LedgerState, tx: DbTransaction): DbTransaction {
  const previous = state.transactions.find(item => item.agentReference === tx.agentReference);
  const accountTypeId = transactionStockAccount(tx);
  const tax = statutoryTaxPolicy(Money.minorUnits(tx.amount), accountTypeId);
  const record = { ...tx, id: previous?.id ?? tx.id, accountTypeId, vatRate: tax.vatRate, vatAmount: tax.vatAmount };
  state.transactions = [record, ...state.transactions.filter(item => item.agentReference !== tx.agentReference)];
  return record;
}

export class DatabaseService implements ILedgerRepository {
  constructor(public readonly store: LedgerStore) {}

  async registerUser(name: string, phone: string, email: string, pin: string, profile?: { accountType?: string; nationalId?: string }): Promise<DbUser> {
    const digest = hashPin(pin);
    return this.store.mutate(state => {
      if (findUser(state, phone) || findUser(state, email)) throw new Error('An account with this phone number or email already exists.');
      const now = new Date().toISOString();
      const user: DbUser = {
        id: 'USR-' + randomUUID(),
        name: name.trim(), phone: phone.trim(), email: email.trim().toLowerCase(),
        ...digest, ...profile,
        walletBalanceUsd: 50, walletBalanceZig: 1_000,
        stockBalances: [1_000, 0, 50, 0], createdAt: now, lastLogin: now
      };
      state.users.push(user);
      return user;
    });
  }

  async attemptLogin(identifier: string, pin: string, ip = 'local', now = Date.now()): Promise<{ user: DbUser | null; retryAfter?: number }> {
    return this.store.mutate(state => {
      const user = findUser(state, identifier);
      const scope = (user?.id || identifier.trim().toLowerCase()) + '\0' + ip;
      const key = createHash('sha256').update(scope).digest('hex');
      for (const [attemptKey, attempt] of Object.entries(state.attempts)) {
        if (attempt.expiresAt <= now) delete state.attempts[attemptKey];
      }
      const previous = state.attempts[key];
      if (previous?.count >= MAX_ATTEMPTS) return { user: null, retryAfter: Math.ceil((previous.expiresAt - now) / 1000) };

      const valid = user
        ? verifyPin(pin, user.salt, user.pinHash, user.pinIterations)
        : verifyPin(pin, 'unregistered-login', DUMMY_DIGEST, PIN_ITERATIONS);

      if (!valid || !user) {
        const count = (previous?.count ?? 0) + 1;
        const expiresAt = count === MAX_ATTEMPTS ? now + LOCKOUT_MS : previous?.expiresAt ?? now + LOCKOUT_MS;
        state.attempts[key] = { count, expiresAt };
        if (user) {
          user.failedAttempts = count;
          user.lockedUntil = count === MAX_ATTEMPTS ? expiresAt : undefined;
        }
        return { user: null, retryAfter: count === MAX_ATTEMPTS ? LOCKOUT_MS / 1000 : undefined };
      }

      delete state.attempts[key];
      user.failedAttempts = 0;
      user.lockedUntil = undefined;
      user.lastLogin = new Date(now).toISOString();
      if (user.pinIterations !== PIN_ITERATIONS) Object.assign(user, hashPin(pin));
      return { user };
    });
  }

  async authenticateUser(identifier: string, pin: string): Promise<DbUser | null> {
    return (await this.attemptLogin(identifier, pin)).user;
  }

  getUserById(id: string) {
    return this.store.read(state => state.users.find(user => user.id === id));
  }

  deductUserBalance(userId: string, amount: number, currency: 'USD' | 'ZiG') {
    if (amount <= 0) return Promise.resolve(false);
    return this.changeBalance(userId, -amount, currency);
  }

  depositUserBalance(userId: string, amount: number, currency: 'USD' | 'ZiG') {
    if (amount <= 0) return Promise.resolve(false);
    return this.changeBalance(userId, amount, currency);
  }

  private changeBalance(userId: string, amount: number, currency: 'USD' | 'ZiG') {
    const cents = Money.minorUnits(amount);
    return this.store.mutate(state => {
      const user = state.users.find(item => item.id === userId);
      if (!user) return false;
      const key = currency === 'USD' ? 'walletBalanceUsd' : 'walletBalanceZig';
      const balance = Money.minorUnits(user[key]) + cents;
      if (balance < 0) return false;
      user[key] = balance / 100;
      user.stockBalances ??= [user.walletBalanceZig, 0, user.walletBalanceUsd, 0];
      user.stockBalances[currency === 'USD' ? 2 : 0] = user[key];
      return true;
    });
  }

  saveTransaction(tx: DbTransaction) {
    return this.store.mutate(state => saveLedgerTransaction(state, tx));
  }

  getTransactions(limit = 50, userId?: string) {
    return this.store.read(state => state.transactions.filter(t => !userId || t.userId === userId).slice(0, limit));
  }

  getTransactionByReference(reference: string) {
    return this.store.read(state => state.transactions.find(t => t.reference === reference || t.agentReference === reference));
  }

  saveReservation(reservation: DbReservation) {
    return this.store.mutate(state => {
      state.reservations = [...state.reservations.filter(item => item.reference !== reservation.reference), reservation];
      return reservation;
    });
  }

  getReservation(reference: string) {
    return this.store.read(state => state.reservations.find(item => item.reference === reference));
  }

  completeReservation(reference: string) {
    return this.store.mutate(state => {
      const reservation = state.reservations.find(item => item.reference === reference);
      if (!reservation) return false;
      reservation.status = 'COMPLETED';
      return true;
    });
  }

  logAudit(log: DbAuditLog) {
    return this.store.mutate(state => {
      state.auditLogs.unshift(sanitizeLog(log) as DbAuditLog);
    });
  }

  getAuditLogs(limit = 50) {
    return this.store.read(state => state.auditLogs.slice(0, limit));
  }

  getStats() {
    return this.store.read(state => ({
      totalUsers: state.users.length,
      totalTransactions: state.transactions.length,
      totalVolumeUsd: state.transactions.filter(t => t.currency === 'USD').reduce((sum, t) => sum + t.amount, 0),
      totalVolumeZig: state.transactions.filter(t => t.currency === 'ZiG').reduce((sum, t) => sum + t.amount, 0),
      activeReservations: state.reservations.filter(t => t.status === 'RESERVED').length,
      auditLogCount: state.auditLogs.length,
      databasePath: this.store.location,
      meta: state.meta
    }));
  }
}

export function createDatabase(config = readConfig()) {
  return new DatabaseService(configuredLedgerStore(config, () => ledgerSeed(!config.production)));
}

export const Database = createDatabase();
