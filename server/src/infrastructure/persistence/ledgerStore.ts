import type { DbUser, DbTransaction, DbReservation, DbAuditLog } from '../../domain/entities/ledger';

export interface LoginAttempt {
  count: number;
  expiresAt: number;
}

export interface LedgerState {
  users: DbUser[];
  transactions: DbTransaction[];
  reservations: DbReservation[];
  auditLogs: DbAuditLog[];
  attempts: Record<string, LoginAttempt>;
  meta: { initializedAt: string; lastUpdated: string; version: string };
}

export interface LedgerStore {
  readonly location: string;
  read<T>(project: (state: LedgerState) => T): Promise<T>;
  mutate<T>(apply: (state: LedgerState) => T): Promise<T>;
  close(): Promise<void>;
}
