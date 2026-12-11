import type { FiscalInvoiceResult } from '../../domain/entities/fiscal';
import type { DbUser, DbTransaction, DbReservation, DbAuditLog } from '../../domain/entities/ledger';

export interface LoginAttempt {
  count: number;
  expiresAt: number;
}

export interface IdempotencyRecord {
  owner: string;
  hash: string;
  expiresAt: number;
  response?: Record<string, unknown>;
}

export interface LedgerState {
  users: DbUser[];
  transactions: DbTransaction[];
  reservations: DbReservation[];
  auditLogs: DbAuditLog[];
  attempts: Record<string, LoginAttempt>;
  idempotency: Record<string, IdempotencyRecord>;
  fiscalInvoices: Record<string, { owner: string; invoice: FiscalInvoiceResult }>;
  meta: { initializedAt: string; lastUpdated: string; version: string; fiscalCounter?: number };
}

export interface LedgerStore {
  readonly location: string;
  read<T>(project: (state: LedgerState) => T): Promise<T>;
  mutate<T>(apply: (state: LedgerState) => T): Promise<T>;
  close(): Promise<void>;
}
