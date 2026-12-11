import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { LedgerState, LedgerStore } from './ledgerStore';

const pendingWrites = new Map<string, Promise<void>>();

export class AtomicJsonLedgerStore implements LedgerStore {
  private initial?: LedgerState;

  constructor(public readonly location: string, private readonly seed: () => LedgerState) {}

  private async load(): Promise<LedgerState> {
    try {
      const persisted: LedgerState = JSON.parse(await readFile(this.location, 'utf8'));
      return { ...persisted, attempts: persisted.attempts ?? {}, idempotency: persisted.idempotency ?? {}, fiscalInvoices: persisted.fiscalInvoices ?? {} };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        this.initial ??= this.seed();
        return structuredClone(this.initial);
      }
      throw error;
    }
  }

  async read<T>(project: (state: LedgerState) => T): Promise<T> {
    await pendingWrites.get(this.location);
    return project(await this.load());
  }

  mutate<T>(apply: (state: LedgerState) => T): Promise<T> {
    const pending = (pendingWrites.get(this.location) ?? Promise.resolve()).then(async () => {
      const next = await this.load();
      const result = apply(next);
      next.meta.lastUpdated = new Date().toISOString();
      await this.persist(next);
      return result;
    });
    const barrier = pending.then(() => undefined, () => undefined);
    pendingWrites.set(this.location, barrier);
    void barrier.then(() => {
      if (pendingWrites.get(this.location) === barrier) pendingWrites.delete(this.location);
    });
    return pending;
  }

  private async persist(next: LedgerState): Promise<void> {
    await mkdir(dirname(this.location), { recursive: true });
    const temporary = this.location + '.' + randomUUID() + '.tmp';
    try {
      const file = await open(temporary, 'wx', 0o600);
      try {
        await file.writeFile(JSON.stringify(next), 'utf8');
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(temporary, this.location);
    } finally {
      await unlink(temporary).catch(() => undefined);
    }
  }

  async close(): Promise<void> {
    await pendingWrites.get(this.location);
  }
}
