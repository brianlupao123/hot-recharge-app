import { LedgerCheckoutError } from './ledgerStore';
import type { SqlClient, SqlPool } from './postgresLedgerStore';

// Preserve the failure class for the locked boot checks without copying
// driver messages, host names, credentials or certificate contents.
const certificateErrors = new Set([
  'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'CERT_HAS_EXPIRED',
  'CERT_NOT_YET_VALID', 'CERT_REVOKED', 'CERT_UNTRUSTED', 'ERR_TLS_CERT_ALTNAME_INVALID'
]);

type Request = {
  deadline: number;
  timer?: NodeJS.Timeout;
  resolve: (value: SqlClient) => void;
  reject: (error: Error) => void;
};

// Share newly available connections in FIFO order. A slow TLS handshake
// must not pin a particular request while warm clients are being returned.
// Only connection acquisition is scheduled here. No SQL is ever retried.
export class PostgresCheckout {
  private readonly pending = new Set<Request>();
  private cold = 0;
  private readonly connectingFor = new Set<Request>();
  private growAfter = 0;
  private growthTimer?: NodeJS.Timeout;
  private supersededFailures = 0;
  private reuse = false;
  private closing = false;
  private readonly opening = new Set<Promise<void>>();
  private peak = 0;
  private failures = 0;

  private readonly onPoolRemove = () => {
    this.available();
  };

  constructor(private readonly pool: SqlPool, private readonly max: number, private readonly timeoutMs: number) {
    this.pool.on?.('remove', this.onPoolRemove);
  }

  get waiting() { return this.pending.size; }
  get waitingCount() { return this.waiting; }
  get metrics() { return { waiting: this.waiting, peak: this.peak, failures: this.failures }; }
  get lateFailures() { return this.supersededFailures; }

  connect(): Promise<SqlClient> {
    if (this.closing || this.waiting >= 1024) {
      this.failures++;
      return Promise.reject(new LedgerCheckoutError());
    }
    return new Promise<SqlClient>((resolve, reject) => {
      const ticket: Request = { resolve, reject,
        deadline: this.timeoutMs > 0 ? performance.now() + this.timeoutMs : Infinity };
      if (this.timeoutMs > 0) ticket.timer = setTimeout(() => this.fail(ticket), this.timeoutMs);
      this.pending.add(ticket);
      this.peak = Math.max(this.peak, this.waiting);
      this.available();
    });
  }

  private fail(ticket: Request, certificateFailure = false) {
    if (!this.pending.delete(ticket)) return;
    clearTimeout(ticket.timer);
    this.failures++;
    ticket.reject(new LedgerCheckoutError(certificateFailure));
  }

  private oldest(): Request | undefined {
    for (const ticket of this.pending) {
      if (performance.now() < ticket.deadline) return ticket;
      this.fail(ticket);
    }
  }

  available() {
    if (this.closing || !this.waiting || this.reuse) return;
    const warm = (this.pool.idleCount ?? 0) > 0;
    if (!warm && (this.cold >= 2 || this.cold >= this.waiting || (this.pool.totalCount ?? 0) >= this.max)) return;
    // A warm client can serve the oldest waiter even while its handshake
    // is pending. A failed handshake belongs only to its original waiter.
    let owner: Request | undefined;
    if (warm) {
      owner = this.oldest();
      if (!owner) return;
      this.reuse = true;
    } else {
      const delay = this.growAfter - performance.now();
      if (delay > 0 && (this.pool.totalCount ?? 0) > this.cold) {
        if (!this.growthTimer) this.growthTimer = setTimeout(() => {
          this.growthTimer = undefined;
          this.available();
        }, Math.ceil(delay));
        return;
      }
      for (const candidate of this.pending) {
        if (!this.connectingFor.has(candidate)) { owner = candidate; break; }
      }
      if (!owner) return;
      this.connectingFor.add(owner);
      this.cold++;
      // Let a burst reuse a working pool before adding more TLS handshakes.
      // Sustained demand can still reach the configured maximum.
      if ((this.pool.totalCount ?? 0) >= 8) this.growAfter = performance.now() + 40;
    }
    const ticket = owner;
    const op = this.obtain(ticket).finally(() => {
      this.opening.delete(op);
      if (warm) this.reuse = false;
      else {
        this.connectingFor.delete(ticket);
        this.cold--;
      }
      this.available();
    });
    this.opening.add(op);
  }

  private async obtain(owner: Request) {
    let client: SqlClient;
    try {
      client = await this.pool.connect();
    } catch (error) {
      if (this.pending.has(owner)) {
        this.fail(owner, certificateErrors.has((error as NodeJS.ErrnoException)?.code ?? ''));
      } else {
        this.supersededFailures++;
        this.growAfter = performance.now() + 100;
      }
      return;
    }
    const ticket = this.oldest();
    if (!ticket) return client.release?.();
    clearTimeout(ticket.timer);
    this.pending.delete(ticket);
    ticket.resolve(client);
  }

  async close() {
    this.closing = true;
    this.pool.off?.('remove', this.onPoolRemove);
    clearTimeout(this.growthTimer);
    for (const ticket of this.pending) this.fail(ticket);
    await Promise.all(this.opening);
  }
}
