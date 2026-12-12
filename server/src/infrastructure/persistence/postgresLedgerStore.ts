import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Config } from '../../config';
import { TIMEZONE } from '../../config/constants';
import { Money } from '../../domain/value-objects/Money';
import type { LedgerState, LedgerStore } from './ledgerStore';

interface SqlClient {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>;
  release(): void;
}

interface SqlPool {
  connect(): Promise<SqlClient>;
  on(event: 'error', handler: () => void): void;
  end(): Promise<void>;
}

export class PostgresLedgerStore implements LedgerStore {
  readonly location = 'postgres';
  private readonly pool: SqlPool;
  private ready?: Promise<void>;

  constructor(config: Config, private readonly seed: () => LedgerState) {
    const { Pool } = require('pg');
    const url = new URL(config.databaseUrl!);
    // Let the explicit pool TLS settings govern verification; pg otherwise lets URL flags override them.
    for (const param of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'ssl']) {
      if (url.searchParams.has(param) && config.databaseSsl) url.searchParams.delete(param);
    }
    this.pool = new Pool({
      connectionString: url.href,
      ssl: config.databaseSsl
        ? {
            rejectUnauthorized: config.databaseSslRejectUnauthorized,
            ...(config.databaseSslCa ? { ca: config.databaseSslCa } : {})
          }
        : undefined,
      options: '-c timezone=' + TIMEZONE + ' -c search_path=hot_ledger,public',
      connectionTimeoutMillis: 5000,
      max: 20
    });
    this.pool.on('error', () => console.error('[Postgres] Idle connection closed.'));
  }

  initialize(): Promise<void> {
    this.ready ??= this.transaction('BEGIN', async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(774122894)');
      const migration = await readFile(resolve(__dirname, '../../../migrations/001_initial_fintech_ledger.sql'), 'utf8');
      await client.query(migration);
      const seed = this.seed();
      const inserted = await client.query(
        'INSERT INTO ledger_control (meta) VALUES ($1) ON CONFLICT DO NOTHING RETURNING singleton', [seed.meta]
      );
      if (inserted.rows.length) await this.writeChanges(client, { ...seed, users: [], transactions: [], reservations: [], auditLogs: [], attempts: {}, idempotency: {}, fiscalInvoices: {} }, seed);
    }).catch((error) => {
      this.ready = undefined;
      throw error;
    });
    return this.ready;
  }

  async read<T>(project: (state: LedgerState) => T): Promise<T> {
    await this.initialize();
    return this.transaction('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY', async (client) =>
      project(await this.load(client, false)));
  }

  async mutate<T>(apply: (state: LedgerState) => T): Promise<T> {
    await this.initialize();
    return this.transaction('BEGIN', async (client) => {
      const before = await this.load(client, true);
      const next = structuredClone(before);
      const result = apply(next);
      next.meta.lastUpdated = new Date().toISOString();
      await this.writeChanges(client, before, next);
      await client.query('UPDATE ledger_control SET meta = $1 WHERE singleton', [next.meta]);
      return result;
    });
  }

  private async transaction<T>(begin: string, action: (client: SqlClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query(begin);
      await client.query("SET LOCAL lock_timeout = '5s'");
      await client.query("SET LOCAL statement_timeout = '10s'");
      const result = await action(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  private async load(client: SqlClient, lock: boolean): Promise<LedgerState> {
    const { rows: [control] } = await client.query('SELECT meta FROM ledger_control WHERE singleton' + (lock ? ' FOR UPDATE' : ''));
    const { rows: users } = await client.query('SELECT data FROM users');
    const { rows: transactions } = await client.query('SELECT data FROM transactions ORDER BY timestamp DESC, id DESC');
    const { rows: reservations } = await client.query('SELECT data FROM reservations');
    const { rows: audit } = await client.query('SELECT data FROM audit_logs ORDER BY timestamp DESC LIMIT 200');
    const { rows: attempts } = await client.query('SELECT * FROM login_attempts');
    const { rows: idempotency } = await client.query('SELECT key, data FROM idempotency');
    const { rows: invoices } = await client.query('SELECT receipt_number, data FROM fiscal_invoices');
    return {
      meta: control.meta,
      users: users.map(row => row.data),
      transactions: transactions.map(row => row.data),
      reservations: reservations.map(row => row.data),
      auditLogs: audit.map(row => row.data),
      idempotency: Object.fromEntries(idempotency.map(row => [row.key, row.data])),
      fiscalInvoices: Object.fromEntries(invoices.map(row => [row.receipt_number, row.data])),
      attempts: Object.fromEntries(attempts.map(row => [row.attempt_key, { count: row.failed_attempts, expiresAt: Number(row.expires_at) }]))
    };
  }

  private async writeChanges(client: SqlClient, before: LedgerState, next: LedgerState) {
    for (const user of changes(before.users, next.users, row => row.id)) {
      await client.query(
        'INSERT INTO users (id,name,phone,email,pin_hash,pin_salt,pin_iterations,account_type,national_id,failed_attempts,locked_until,can_reconcile,data) ' +
        'VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT (id) DO UPDATE SET ' +
        'name=EXCLUDED.name, phone=EXCLUDED.phone, email=EXCLUDED.email, pin_hash=EXCLUDED.pin_hash, pin_salt=EXCLUDED.pin_salt, pin_iterations=EXCLUDED.pin_iterations, ' +
        'account_type=EXCLUDED.account_type, national_id=EXCLUDED.national_id, failed_attempts=EXCLUDED.failed_attempts, locked_until=EXCLUDED.locked_until, can_reconcile=EXCLUDED.can_reconcile, data=EXCLUDED.data',
        [user.id,user.name,user.phone,user.email,user.pinHash,user.salt,user.pinIterations ?? 10000,user.accountType ?? 'Individuals',user.nationalId,user.failedAttempts ?? 0,user.lockedUntil ? new Date(user.lockedUntil) : null,user.canReconcile ?? false,user]
      );
      const balances = user.stockBalances ?? [user.walletBalanceZig, 0, user.walletBalanceUsd, 0];
      for (const [index, balance] of balances.entries()) {
        await client.query(
          'INSERT INTO stock_accounts VALUES ($1,$2,$3,$4) ON CONFLICT (user_id,account_type_id) DO UPDATE SET balance_cents=EXCLUDED.balance_cents',
          [user.id,index + 1,index < 2 ? 'ZiG' : 'USD',Money.minorUnits(balance)]
        );
      }
    }

    for (const tx of changes(before.transactions, next.transactions, row => row.agentReference)) {
      await client.query(
        'INSERT INTO transactions (id,user_id,reference,agent_reference,product_id,timestamp,amount_cents,currency,account_type_id,status,vat_rate,vat_cents,pin,pin_serial,data) ' +
        'VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT(agent_reference) DO UPDATE SET ' +
        'reference=EXCLUDED.reference, status=EXCLUDED.status, timestamp=EXCLUDED.timestamp, pin=EXCLUDED.pin, pin_serial=EXCLUDED.pin_serial, data=EXCLUDED.data',
        [tx.id,tx.userId,tx.reference,tx.agentReference,tx.productId,tx.timestamp,Money.minorUnits(tx.amount),tx.currency,tx.accountTypeId,tx.status,tx.vatRate,Money.minorUnits(tx.vatAmount),tx.pin,tx.pinSerial,tx]
      );
    }

    for (const reservation of changes(before.reservations, next.reservations, row => row.reference)) {
      await client.query(
        'INSERT INTO reservations VALUES ($1,$2,$3,$4,$5) ON CONFLICT(reference) DO UPDATE SET status=EXCLUDED.status,data=EXCLUDED.data',
        [reservation.reference,reservation.reservedAt,reservation.expiresAt,reservation.status,reservation]
      );
    }

    for (const log of changes(before.auditLogs, next.auditLogs, row => row.id)) {
      await client.query('INSERT INTO audit_logs VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [log.id,log.timestamp,log.endpoint,log.method,log.statusCode,log.correlationId,log]);
    }

    for (const key of Object.keys(before.idempotency)) {
      if (!(key in next.idempotency)) await client.query('DELETE FROM idempotency WHERE key=$1', [key]);
    }
    for (const [key, row] of Object.entries(next.idempotency)) {
      if (JSON.stringify(row) === JSON.stringify(before.idempotency[key])) continue;
      await client.query('INSERT INTO idempotency VALUES ($1,$2) ON CONFLICT(key) DO UPDATE SET data=EXCLUDED.data', [key,row]);
    }
    for (const [key, row] of Object.entries(next.fiscalInvoices)) {
      if (!before.fiscalInvoices[key]) await client.query('INSERT INTO fiscal_invoices VALUES ($1,$2)', [key,row]);
    }
    for (const key of Object.keys(before.attempts)) {
      if (!(key in next.attempts)) await client.query('DELETE FROM login_attempts WHERE attempt_key=$1', [key]);
    }
    for (const [key, attempt] of Object.entries(next.attempts)) {
      const old = before.attempts[key];
      if (old?.count === attempt.count && old.expiresAt === attempt.expiresAt) continue;
      await client.query(
        'INSERT INTO login_attempts VALUES ($1,$2,$3) ON CONFLICT(attempt_key) DO UPDATE SET failed_attempts=EXCLUDED.failed_attempts,expires_at=EXCLUDED.expires_at',
        [key,attempt.count,attempt.expiresAt]
      );
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

function changes<T>(previous: T[], next: T[], key: (row: T) => string): T[] {
  const snapshots = new Map(previous.map(row => [key(row), JSON.stringify(row)]));
  return next.filter(row => snapshots.get(key(row)) !== JSON.stringify(row));
}
