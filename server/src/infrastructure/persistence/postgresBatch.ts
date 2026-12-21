type Entry<T, R> = { value: T; resolve: (result: R) => void; reject: (error: unknown) => void };

// Group pending work once per event-loop turn, without a fixed delay.
// A caller receives a result only after the whole statement has committed.
// Duplicate keys go into different statements (PostgreSQL ON CONFLICT rule).
export class PostgresBatch<T, R> {
  private readonly waiting: Entry<T, R>[] = [];
  private readonly running = new Set<Promise<void>>();
  private scheduled?: ReturnType<typeof setImmediate>;
  private closed = false;

  constructor(private readonly key: (value: T) => string,
    private readonly write: (values: T[]) => Promise<R[]>) {}

  get backlog() { return this.waiting.length; }

  enqueue(value: T): Promise<R> {
    if (this.closed) return Promise.reject(new Error('Batch is closing'));
    return new Promise<R>((resolve, reject) => {
      this.waiting.push({ value, resolve, reject });
      if (this.waiting.length >= 64) this.pump();
      else if (!this.scheduled && this.running.size < 2) this.scheduled = setImmediate(() => this.pump());
    });
  }

  private pump() {
    if (this.scheduled) clearImmediate(this.scheduled);
    this.scheduled = undefined;
    while (this.running.size < 2 && this.waiting.length) {
      const distinct = new Set<string>();
      const group: Entry<T, R>[] = [];
      // A hot key must not prevent unrelated customers joining this group.
      // Compact deferred duplicates in place, keeping their original order.
      let deferred = 0, scanned = 0;
      while (group.length < 64 && scanned < this.waiting.length) {
        const row = this.waiting[scanned++];
        const id = this.key(row.value);
        if (distinct.has(id)) this.waiting[deferred++] = row;
        else {
          distinct.add(id);
          group.push(row);
        }
      }
      this.waiting.splice(deferred, scanned - deferred);
      const pending = this.submit(group).finally(() => {
        this.running.delete(pending);
        this.pump();
      });
      this.running.add(pending);
    }
  }

  private async submit(group: Entry<T, R>[]) {
    try {
      const results = await this.write(group.map(row => row.value));
      if (results.length !== group.length) throw new Error('Incomplete batch');
      group.forEach((row, i) => row.resolve(results[i]));
    } catch (error) {
      for (const row of group) row.reject(error);
    }
  }

  async close() {
    this.closed = true;
    this.pump();
    while (this.running.size) await Promise.all(this.running);
  }
}
