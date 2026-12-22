type Entry<T, R> = { value: T; resolve: (result: R) => void; reject: (error: unknown) => void };

// The default is one event-loop turn. A busy store can collect adjacent
// requests for a few milliseconds. The first arrival sets the deadline,
// subsequent arrivals never extend it, and full groups run immediately.
// A caller receives a result only after the whole statement has committed.
// Duplicate keys go into different statements (PostgreSQL ON CONFLICT rule).
export class PostgresBatch<T, R> {
  private readonly waiting: Entry<T, R>[] = [];
  private readonly running = new Map<Promise<void>, Set<string>>();
  private scheduled?: ReturnType<typeof setImmediate>;
  private collectTimer?: ReturnType<typeof setTimeout>;
  private overflowTimer?: ReturnType<typeof setTimeout>;
  private overflowCount = 0;
  private closed = false;

  constructor(private readonly key: ((value: T) => string) | null,
    private readonly write: (values: T[]) => Promise<R[]>,
    private readonly canExpand?: () => boolean,
    private readonly collectMs = 0) {}

  get backlog() { return this.waiting.length; }
  get overflowBatches() { return this.overflowCount; }

  enqueue(value: T): Promise<R> {
    if (this.closed) return Promise.reject(new Error('Batch is closing'));
    return new Promise<R>((resolve, reject) => {
      this.waiting.push({ value, resolve, reject });
      if (this.running.size >= 2) this.scheduleOverflow();
      else if (this.waiting.length >= 64) this.pump();
      else if (!this.scheduled && !this.collectTimer) {
        if (this.collectMs > 0) this.collectTimer = setTimeout(() => this.pump(), this.collectMs);
        else this.scheduled = setImmediate(() => this.pump());
      }
    });
  }

  // Two stalled statements should not block independent customers on a
  // pool with spare capacity. Never race a second copy of an existing write.
  private scheduleOverflow() {
    if (!this.canExpand || this.overflowTimer || this.closed || this.running.size !== 2 || !this.waiting.length) return;
    this.overflowTimer = setTimeout(() => {
      this.overflowTimer = undefined;
      if (this.running.size === 2 && this.canExpand?.()) this.pump(true);
    }, 12);
  }

  private pump(overflow = false) {
    if (this.collectTimer) clearTimeout(this.collectTimer);
    this.collectTimer = undefined;
    if (this.scheduled) clearImmediate(this.scheduled);
    this.scheduled = undefined;
    if (this.overflowTimer) clearTimeout(this.overflowTimer);
    this.overflowTimer = undefined;
    while (this.running.size < (overflow ? 3 : 2) && this.waiting.length) {
      const distinct = new Set<string>();
      const busy = overflow ? [...this.running.values()] : [];
      const group: Entry<T, R>[] = [];
      // A hot key must not prevent unrelated customers joining this group.
      // Compact deferred duplicates in place, keeping their original order.
      let deferred = 0, scanned = 0;
      while (group.length < 64 && scanned < this.waiting.length) {
        const row = this.waiting[scanned++];
        // Pure SELECTs can include repeated keys. Their reader must give
        // each caller a detached result in request order.
        if (!this.key) { group.push(row); continue; }
        const id = this.key(row.value);
        if (distinct.has(id) || busy.some(keys => keys.has(id))) this.waiting[deferred++] = row;
        else {
          distinct.add(id);
          group.push(row);
        }
      }
      this.waiting.splice(deferred, scanned - deferred);
      if (!group.length) return;
      if (overflow) this.overflowCount++;
      const pending = this.submit(group).finally(() => {
        this.running.delete(pending);
        this.pump();
      });
      this.running.set(pending, distinct);
    }
    this.scheduleOverflow();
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
    while (this.running.size) await Promise.all(this.running.keys());
  }
}
