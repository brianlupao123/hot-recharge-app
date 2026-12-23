import { createHash } from 'node:crypto';
import { LedgerCheckoutError, type WalletClaim, type IdempotentSideEffects } from '../infrastructure/persistence/ledgerStore';
import type { DatabaseService } from '../services/database';
import { HttpError, type FinancialExecutionPhase } from './errorHandler';

const REPLAY_MS = 24 * 60 * 60_000;
const instanceLocks = new WeakMap<DatabaseService, Map<string, Promise<unknown>>>();

function locksFor(database: DatabaseService): Map<string, Promise<unknown>> {
  let map = instanceLocks.get(database);
  if (!map) {
    map = new Map();
    instanceLocks.set(database, map);
  }
  return map;
}

export type JsonResult = Record<string, any>;
export type Commit = { response: JsonResult; sideEffects?: IdempotentSideEffects };

export interface IdempotencyContext {
  readonly walletClaim?: WalletClaim;
  readonly phase: FinancialExecutionPhase | 'UNSPECIFIED';
  markPhase(phase: FinancialExecutionPhase): void;
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map(key => [key, canonical((value as Record<string, unknown>)[key])])
  );
}

export function payloadDigest(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(canonical(payload))).digest('hex');
}

export async function idempotency(
  database: DatabaseService,
  key: string,
  owner: string,
  payload: unknown,
  execute: (ctx: IdempotencyContext) => Promise<Commit>,
  claimWithDebit = false
): Promise<JsonResult> {
  const hash = payloadDigest(payload);
  const locks = locksFor(database);
  const inFlight = locks.get(key);
  if (inFlight) {
    await inFlight.catch(() => undefined);
  }

  const run = (async () => {
    const now = Date.now();
    // A read permits replay even while paused. Only the atomic wallet write
    // below can win a new reference, so there is no separate claim to clean up.
    if (claimWithDebit) {
      let existing;
      try {
        existing = await database.store.lookupIdempotency(key);
      } catch (error) {
        if (error instanceof LedgerCheckoutError && !error.certificateFailure) {
          throw new HttpError(503, 'Ledger busy. Retry with the same reference.',
            { phase: 'PRE_DISPATCH', code: 'LEDGER_BUSY', retryable: true });
        }
        throw error;
      }
      if (existing) {
        if (existing.owner !== owner || existing.hash !== hash) throw new HttpError(409, 'Agent reference is already in use.');
        if (!existing.response) throw new HttpError(409, 'Transaction confirmation is pending.');
        if (!(existing.expiresAt >= now)) throw new HttpError(409, 'Agent reference has already been used.');
        return { ...existing.response, idempotent: true };
      }
    } else {
      const claim = await database.claimIdempotency(key, owner, hash, now, REPLAY_MS);
      if (claim.kind === 'replay') return claim.response;
      if (claim.kind === 'conflict') {
        throw new HttpError(409, claim.reason === 'mismatch' ? 'Agent reference is already in use.'
          : claim.reason === 'expired' ? 'Agent reference has already been used.' : 'Transaction confirmation is pending.');
      }
    }

    const state: { phase: FinancialExecutionPhase | 'UNSPECIFIED' } = { phase: 'UNSPECIFIED' };
    const ctx: IdempotencyContext = {
      walletClaim: claimWithDebit ? { key, owner, hash, expiresAt: now + REPLAY_MS } : undefined,
      get phase() {
        return state.phase;
      },
      markPhase(next: FinancialExecutionPhase) {
        state.phase = next;
      }
    };

    let result: Commit;
    try {
      result = await execute(ctx);
    } catch (error) {
      if (claimWithDebit) {
        // A failed COMMIT acknowledgement could still have persisted both
        // changes. Do not erase a claim on any wallet error.
        if (error instanceof LedgerCheckoutError && !error.certificateFailure && state.phase === 'PRE_DISPATCH') {
          throw new HttpError(503, 'Ledger busy. Retry with the same reference.',
            { phase: 'PRE_DISPATCH', code: 'LEDGER_BUSY', retryable: true });
        }
      } else if (state.phase === 'VALIDATION' || state.phase === 'PRE_DISPATCH') {
        await database.releaseIdempotency(key);
      } else if (state.phase === 'UNSPECIFIED' && error instanceof HttpError && error.status < 500) {
        await database.releaseIdempotency(key);
      }
      // LOCAL_COMMITTED, EXTERNAL_DISPATCHED, EXTERNAL_UNCERTAIN, DEFINITIVE_SUCCESS,
      // DEFINITIVE_FAILURE, and REFUND_COMPLETED never release the idempotency claim.
      throw error;
    }

    return database.commitIdempotency(key, owner, hash, Date.now() + REPLAY_MS, result.response, result.sideEffects);
  })();

  locks.set(key, run);
  try {
    return await run;
  } finally {
    if (locks.get(key) === run) locks.delete(key);
  }
}
