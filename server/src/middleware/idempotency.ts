import { createHash } from 'node:crypto';
import type { LedgerState } from '../infrastructure/persistence/ledgerStore';
import type { DatabaseService } from '../services/database';
import { HttpError } from './errorHandler';

const REPLAY_MS = 24 * 60 * 60_000;
type JsonResult = Record<string, unknown>;
type Commit = { response: JsonResult; apply: (state: LedgerState) => void };
type Active = { owner: string; hash: string; run: Promise<JsonResult> };
const active = new WeakMap<DatabaseService, Map<string, Active>>();

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .filter(([, item]) => item !== undefined)
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, item]) => [key, canonical(item)]));
  return value;
}

export function payloadDigest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
}

function assertMatch(prior: { owner: string; hash: string }, owner: string, hash: string) {
  if (prior.owner !== owner || prior.hash !== hash) throw new HttpError(409, 'Agent reference is already in use.');
}

export async function idempotency(
  database: DatabaseService, key: string, owner: string, payload: unknown, execute: () => Promise<Commit>
): Promise<JsonResult> {
  const hash = payloadDigest(payload);
  const pending = active.get(database) ?? new Map<string, Active>();
  active.set(database, pending);
  const existing = pending.get(key);
  if (existing) {
    assertMatch(existing, owner, hash);
    return { ...await existing.run, idempotent: true };
  }

  const run = (async () => {
    const replay = await database.store.mutate(state => {
      const record = state.idempotency[key];
      if (record) {
        assertMatch(record, owner, hash);
        if (record.response && record.expiresAt >= Date.now()) return { ...record.response, idempotent: true };
        throw new HttpError(409, record.response ? 'Agent reference has already been used.' : 'Transaction confirmation is pending.');
      }
      state.idempotency[key] = { owner, hash, expiresAt: Date.now() + REPLAY_MS };
    });
    if (replay) return replay;
    let result: Commit;
    try {
      result = await execute();
    } catch (error) {
      // Validation failures occur before the transport starts. Other failures retain the claim for reconciliation.
      if (error instanceof HttpError && error.status < 500) {
        await database.store.mutate(state => { delete state.idempotency[key]; });
      }
      throw error;
    }
    return database.store.mutate(state => {
      result.apply(state);
      state.idempotency[key].response = result.response;
      state.idempotency[key].expiresAt = Date.now() + REPLAY_MS;
      return result.response;
    });
  })();
  pending.set(key, { owner, hash, run });
  try {
    return await run;
  } finally {
    pending.delete(key);
  }
}
