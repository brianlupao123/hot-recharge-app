import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { LedgerState, LedgerStore } from './ledgerStore';

export class AtomicJsonLedgerStore implements LedgerStore {
  private queue: Promise<void> = Promise.resolve();

  constructor(public readonly location: string, private readonly seed: () => LedgerState) {}

  private async load(): Promise<LedgerState> {
    try {
      const persisted: LedgerState = JSON.parse(await readFile(this.location, 'utf8'));
      return { ...persisted, attempts: persisted.attempts ?? {} };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return this.seed();
      throw error;
    }
  }

  async read<T>(project: (state: LedgerState) => T): Promise<T> {
    await this.queue;
    return project(await this.load());
  }

  mutate<T>(apply: (state: LedgerState) => T): Promise<T> {
    const pending = this.queue.then(async () => {
      const next = await this.load();
      const result = apply(next);
      next.meta.lastUpdated = new Date().toISOString();
      await this.persist(next);
      return result;
    });
    this.queue = pending.then(() => undefined, () => undefined);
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
    await this.queue;
  }
}
