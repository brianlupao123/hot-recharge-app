import type { DbTransaction, DbReservation } from '../entities/ledger';

export interface ILedgerRepository {
  saveTransaction(transaction: DbTransaction): DbTransaction | Promise<DbTransaction>;
  getTransactionByReference(reference: string): DbTransaction | undefined | Promise<DbTransaction | undefined>;
  getTransactions(limit?: number, userId?: string): DbTransaction[] | Promise<DbTransaction[]>;
  saveReservation(reservation: DbReservation): DbReservation | Promise<DbReservation>;
  getReservation(reference: string): DbReservation | undefined | Promise<DbReservation | undefined>;
}
