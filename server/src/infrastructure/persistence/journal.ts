import type { DbLedgerEntry, LedgerEntryType, LedgerJournalAudit, LedgerJournalDiscrepancy } from '../../domain/entities/ledger';
import { Money } from '../../domain/value-objects/Money';
import type { IdempotencyRecord, IdempotentSideEffects, LedgerState } from './ledgerStore';

const accounts: Record<LedgerEntryType, string> = {
  OPENING_FLOAT: 'OPENING_EQUITY', DEPOSIT: 'COLLECTION_CLEARING', SANDBOX_DEPOSIT: 'SANDBOX_CLEARING',
  RECHARGE_DEBIT: 'RECHARGE_CLEARING', ORDER_REFUND: 'RECHARGE_CLEARING',
  LATE_EXPIRY_CREDIT: 'COLLECTION_CLEARING', MANUAL_ADJUSTMENT: 'ADJUSTMENTS'
};

export function offsetFor(entry: DbLedgerEntry) {
  return { entryId: entry.entryId, account: accounts[entry.entryType], currency: entry.currency, deltaCents: -entry.deltaCents };
}

export function appendMovement(state: LedgerState, entry: DbLedgerEntry) {
  if (state.ledgerEntries?.some(row => row.entryId === entry.entryId)) throw new Error('Duplicate financial event');
  (state.ledgerEntries ??= []).push(entry);
  (state.ledgerOffsets ??= []).push(offsetFor(entry));
}

export function adjustmentIdentity(change: NonNullable<IdempotentSideEffects['balanceAdjustment']>) {
  return JSON.stringify([change.userId, change.currency, change.accountTypeId ?? (change.currency === 'USD' ? 3 : 1),
    Money.minorUnits(change.delta)]);
}

export function replayAdjustment(record: IdempotencyRecord | undefined, owner: string, hash: string, identity: string) {
  if (!record) return;
  if (record.owner !== owner || record.hash !== hash ||
      (record.response && (record.adjustment !== identity || record.expiresAt < Date.now()))) {
    throw new Error('Conflicting financial adjustment');
  }
  if (record.response) return structuredClone(record.response);
}

// These arrays are ordered by committed mutation, never by client timestamps.
export function auditJournal(state: LedgerState, checkOrderCoverage = true): LedgerJournalAudit {
  const entries = state.ledgerEntries;
  const offsets = state.ledgerOffsets;
  if (!Array.isArray(entries) || !Array.isArray(offsets) || state.journalVersion !== 2) {
    throw new Error('Missing or malformed JSON journal');
  }
  const sums = new Map<string, number>();
  const ids = new Map<string, DbLedgerEntry>();
  const invalid = new Map<string, LedgerJournalDiscrepancy>();
  const key = (id: string, n: number) => JSON.stringify([id, n]);
  const flag = (userId: string, id: DbLedgerEntry['accountTypeId'], stock = -1) => {
    const k = key(userId, id);
    invalid.set(k, { userId, accountTypeId: id, currency: id < 3 ? 'ZiG' : 'USD',
      stockBalanceCents: stock, journalSumCents: sums.get(k) ?? 0 });
  };
  const users = new Set(state.users.map(u => u.id));
  for (const [i, e] of entries.entries()) {
    const other = offsets[i];
    const k = key(e.userId, e.accountTypeId);
    const sum = (sums.get(k) ?? 0) + e.deltaCents;
    sums.set(k, sum);
    if (!users.has(e.userId) || ![1,2,3,4].includes(e.accountTypeId) ||
        e.currency !== (e.accountTypeId < 3 ? 'ZiG' : 'USD') || !e.entryId || ids.has(e.entryId) ||
        !Number.isSafeInteger(e.deltaCents) || !e.deltaCents || !Number.isSafeInteger(sum) || sum < 0 ||
        sum !== e.balanceAfterCents || !Number.isFinite(Date.parse(e.createdAt)) ||
        !Object.hasOwn(accounts, e.entryType) || other?.entryId !== e.entryId || other.currency !== e.currency ||
        other.account !== accounts[e.entryType] || other.deltaCents !== -e.deltaCents) flag(e.userId, e.accountTypeId);
    ids.set(e.entryId, e);
    if (e.entryId.startsWith('JRN-EVT-')) {
      const receipt = e.reference && state.providerEvents?.[e.reference];
      if (!receipt || e.entryId !== 'JRN-EVT-' + receipt.eventKey ||
          receipt.userId !== e.userId || receipt.currency !== e.currency || receipt.amount === undefined ||
          Money.minorUnits(receipt.amount) !== e.deltaCents || receipt.status !== 'PROCESSED' ||
          e.entryType !== (receipt.purpose === 'late_expiry_refund' ? 'LATE_EXPIRY_CREDIT' : 'DEPOSIT')) {
        flag(e.userId, e.accountTypeId);
      }
    }
    if (e.entryType === 'RECHARGE_DEBIT' || e.entryType === 'ORDER_REFUND' || e.entryType === 'SANDBOX_DEPOSIT') {
      const o = e.orderId && state.paymentOrders?.[e.orderId];
      const debit = e.entryType === 'RECHARGE_DEBIT';
      const refund = e.entryType === 'ORDER_REFUND';
      if (!o || e.reference !== o.agentReference || e.userId !== o.userId || e.accountTypeId !== o.accountTypeId ||
          e.currency !== o.currency || e.deltaCents !== (debit ? -1 : 1) * Money.minorUnits(o.amount) ||
          e.entryId !== (debit ? 'JRN-DEB-' : refund ? 'JRN-REF-' : 'JRN-SBX-') + o.orderId ||
          (debit ? !o.walletDebited : refund ? !o.walletRefunded : o.status !== 'DELIVERED' || o.purpose !== 'deposit')) {
        flag(e.userId, e.accountTypeId);
      }
    }
  }
  if (offsets.length > entries.length) throw new Error('Unpaired journal offsets');
  for (const r of Object.values(state.providerEvents ?? {})) {
    if (r.journalEntryId && (r.journalEntryId !== 'JRN-EVT-' + r.eventKey || !ids.has(r.journalEntryId))) {
      flag(r.userId ?? '', r.currency === 'USD' ? 3 : 1);
    }
  }
  // Historical orders imported by recovery can predate journaling. Keep
  // recovery available but always report gaps to reconciliation and release.
  for (const o of checkOrderCoverage ? Object.values(state.paymentOrders ?? {}) : []) {
    const missing = (prefix: string, type: LedgerEntryType) => {
      const entry = ids.get(prefix + o.orderId);
      return entry?.entryType !== type || entry.orderId !== o.orderId;
    };
    if ((o.paymentMethod === 'Wallet' && o.walletDebited && missing('JRN-DEB-', 'RECHARGE_DEBIT')) ||
        (o.paymentMethod === 'Wallet' && o.walletRefunded && missing('JRN-REF-', 'ORDER_REFUND')) ||
        (o.sandboxPayerTag && o.status === 'DELIVERED' && o.purpose === 'deposit' && missing('JRN-SBX-', 'SANDBOX_DEPOSIT'))) {
      flag(o.userId ?? '', o.accountTypeId);
    }
  }
  for (const u of state.users) {
    for (const n of [1,2,3,4] as const) {
      const stock = u.stockBalances?.[n-1];
      const amount = typeof stock === 'number' ? Money.minorUnits(stock) : -1;
      const k = key(u.id, n);
      if (invalid.has(k) || !Array.isArray(u.stockBalances) || u.stockBalances.length !== 4 ||
          amount < 0 || amount !== (sums.get(k) ?? 0) || (n === 1 && stock !== u.walletBalanceZig) ||
          (n === 3 && stock !== u.walletBalanceUsd)) flag(u.id, n, amount);
    }
  }
  if (users.size !== state.users.length) throw new Error('Duplicate journal user');
  return { accountsChecked: users.size * 4, journalEntries: entries.length, postingCount: entries.length + offsets.length,
    discrepancyCount: invalid.size, discrepancies: Array.from(invalid.values()).slice(0, 100) };
}
