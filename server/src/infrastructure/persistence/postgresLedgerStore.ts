import { nextReview, receiptForReview, type ReviewInput, type ReviewQueue } from '../../domain/services/review';
import { inPilotWindow, type PilotPolicy } from '../../config/pilot';
import { withinBudget } from './pilotBudget';
import { PostgresBatch } from './postgresBatch';
import { PostgresCheckout } from './postgresCheckout';
import { resolveDeliveryRace, walletDelivery } from './walletDelivery';
import { checkSettlementOrder, collectionReview, conflictingOutcome, identityConflict, requireActiveClaim } from '../../domain/services/providerEventGuard';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Config } from '../../config';
import type { FiscalInvoiceResult } from '../../domain/entities/fiscal';
import type {
  DbAuditLog,
  DbLedgerEntry,
  DbPaymentOrder,
  DbProviderEvent,
  DbRecoveryException,
  DbReservation,
  DbTransaction,
  DbUser,
  LedgerEntryType,
  LedgerJournalAudit,
  LedgerJournalDiscrepancy,
  ProviderEventStatus,
  RecoveryCategory
} from '../../domain/entities/ledger';
import { Money } from '../../domain/value-objects/Money';
import {
  AtomicWalletOrderResult,
  WalletClaim,
  IdempotencyRecord,
  CANDIDATE_IDENTIFIERS,
  ClaimIdempotencyResult,
  ClaimProviderEventResult,
  DatabaseReadiness,
  FleetMeterSummary,
  IdempotentSideEffects,
  IssueFiscalResult,
  LedgerCheckoutError,
  LedgerJournalContext,
  LedgerState,
  RecoveryBatch,
  RecoveryPositions,
  LedgerStore,
  LoginAttempt,
  normalizeLedgerTransaction,
  OperationalAlert,
  OperationalMetrics,
  RateLimitCheckResult,
  ScopedAccountAggregate,
  ScopedAgentMetrics,
  ScopedReconciliationSummary,
  SystemControls,
  transactionStockAccount,
  withoutPinSecrets
} from './ledgerStore';

// Migration 005 defaulted old receipts to PROCESSED without completion evidence.
const unreviewedReceipt = `(status = 'MANUAL_REVIEW' OR (status = 'PROCESSED' AND processed_at IS NULL))
  AND data->'review'->>'evidenceRef' IS NULL`;

export interface SqlClient {
  release?(err?: Error): void;
  query(sql: string | { name: string; text: string; values: unknown[] }, params?: unknown[]): Promise<{ rows: any[] }>;
}

export interface SqlPool {
  readonly options?: { max?: number; connectionTimeoutMillis?: number };
  readonly waitingCount?: number;
  readonly totalCount?: number;
  readonly idleCount?: number;
  connect(): Promise<SqlClient>;
  end(): Promise<void>;
}

const DEFAULT_META = (now = new Date().toISOString()) => ({
  initializedAt: now,
  lastUpdated: now,
  version: '3'
});

function createDefaultPgPool(config: Config): SqlPool {
  const { Pool } = require('pg');
  const ssl = config.databaseSsl
    ? {
        rejectUnauthorized: config.databaseSslRejectUnauthorized,
        ...(config.databaseSslCa ? { ca: config.databaseSslCa } : {})
      }
    : undefined;
  const pool = new Pool({
    connectionString: config.databaseUrl,
    max: Number(process.env.PG_POOL_MAX ?? 20),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: Number(process.env.PG_CONNECT_TIMEOUT_MS ?? 5_000),
    ssl
  });
  // pg removes broken idle clients before emitting this event. Without a
  // listener, losing an idle socket can terminate the whole gateway. Never
  // log the Error or client here as both may include connection details.
  pool.on('error', () => {
    console.warn('[Ledger] Idle PostgreSQL connection lost.');
  });
  return pool;
}

function hydrateUserRow(
  row: {
    data: DbUser;
    balances?: Record<string, string | number> | null;
    pin_hash?: string;
    pin_salt?: string;
    pin_iterations?: number | string | null;
  },
  includePinSecrets = false
): DbUser {
  const user: DbUser = { ...row.data };
  const balances = row.balances ?? {};
  const b1 = balances['1'] !== undefined ? Number(balances['1']) / 100 : user.walletBalanceZig;
  const b2 = balances['2'] !== undefined ? Number(balances['2']) / 100 : user.stockBalances?.[1] ?? 0;
  const b3 = balances['3'] !== undefined ? Number(balances['3']) / 100 : user.walletBalanceUsd;
  const b4 = balances['4'] !== undefined ? Number(balances['4']) / 100 : user.stockBalances?.[3] ?? 0;
  const hydrated: DbUser = {
    ...user,
    ...(includePinSecrets
      ? {
          pinHash: row.pin_hash ?? user.pinHash,
          salt: row.pin_salt ?? user.salt,
          pinIterations: row.pin_iterations != null ? Number(row.pin_iterations) : user.pinIterations
        }
      : {}),
    walletBalanceZig: b1,
    walletBalanceUsd: b3,
    stockBalances: [b1, b2, b3, b4]
  };
  return includePinSecrets ? hydrated : withoutPinSecrets(hydrated);
}

interface ReadAdmission {
  bucket: string;
  subject: string;
  limit: number;
  now: number;
  windowMs: number;
}

type UserCharge = Pick<ReadAdmission, 'bucket' | 'limit' | 'now'>;

export class PostgresLedgerStore implements LedgerStore {
  public readonly location: string;
  public readonly driver = 'postgres' as const;
  private readonly pool: SqlPool;
  private readonly checkouts?: PostgresCheckout;
  private readonly prepared: boolean;
  private readonly allowDemoAliases: boolean;
  private ready: Promise<void> | null = null;
  private closed = false;
  private rejectedReads = 0;
  private auditRetries = 0;
  private auditFailures = 0;
  private fullLoadCount = 0;
  private readonly admissions: PostgresBatch<ReadAdmission, RateLimitCheckResult>;
  private readonly userCharges: PostgresBatch<UserCharge, RateLimitCheckResult>;
  private readonly users: PostgresBatch<string, DbUser | undefined>;
  private readonly claims: PostgresBatch<string, IdempotencyRecord | undefined>;
  private readonly controls: PostgresBatch<void, SystemControls>;
  private readonly audits: PostgresBatch<DbAuditLog, void>;
  private readonly ipCharges = new Map<string, { size: number; result: Promise<{ count: number; windowEnd: number }> }>();

  constructor(config: Config, private readonly seed: () => LedgerState, pool?: SqlPool) {
    this.location = 'postgres://configured';
    this.pool = pool ?? createDefaultPgPool(config);
    this.prepared = config.preparedLedgerQueries && !pool;
    this.allowDemoAliases = !config.restricted;
    // At most three statements per queue on a direct, sufficiently large pool.
    // Do not add work when other clients are already waiting for connections.
    const max = this.pool.options?.max ?? 0;
    if (!pool && max > 0) {
      this.checkouts = new PostgresCheckout(this.pool, max, this.pool.options?.connectionTimeoutMillis ?? 5000);
    }
    const spare = this.prepared && max >= 8
      ? () => !this.checkouts?.waiting && this.pool.waitingCount === 0 &&
          ((this.pool.idleCount ?? 0) > 0 || (this.pool.totalCount ?? max) < max)
      : undefined;
    // Spread the cost of synchronous commits over nearby arrivals. No
    // permissions, balances or responses survive a statement boundary.
    this.admissions = new PostgresBatch(item => item.bucket, items => this.admitReads(items), spare, 4);
    this.userCharges = new PostgresBatch(item => item.bucket, items => this.chargeUsers(items), spare, 2);
    this.audits = new PostgresBatch(item => item.id, items => this.persistAudits(items), spare, 6);
    this.users = new PostgresBatch(null, ids => this.readUsers(ids));
    this.claims = new PostgresBatch(null, keys => this.readClaims(keys));
    this.controls = new PostgresBatch(null, async requests => {
      const current = await this.readControls();
      return requests.map(() => ({ ...current }));
    });
  }

  // Bound the number of statement names to static SQL shapes. No values
  // (including the customer ID) enter the name or survive as query results.
  private hotQuery(client: SqlClient, name: string, text: string, values: unknown[]) {
    return this.prepared
      ? client.query({ name: 'ledger_v1_' + name, text, values })
      : client.query(text, values);
  }

  public getFullLoadCount(): number {
    return this.fullLoadCount;
  }

  private ensureReady(): Promise<void> {
    if (!this.ready) {
      this.ready = this.initialize().catch(err => {
        this.ready = null;
        throw err;
      });
    }
    return this.ready;
  }

  private readonly discard = new WeakSet<SqlClient>();

  private async withClient<T>(work: (client: SqlClient) => Promise<T>): Promise<T> {
    const client = await (this.checkouts ?? this.pool).connect();
    try {
      return await work(client);
    } finally {
      client.release?.(this.discard.has(client) ? new Error('Ledger rollback failed') : undefined);
      this.checkouts?.available();
    }
  }

  private async initialize(): Promise<void> {
    await this.transaction('BEGIN', async client => {
      await client.query('SELECT pg_advisory_xact_lock(948201)');
      await client.query('CREATE SCHEMA IF NOT EXISTS hot_ledger');
      await client.query('SET LOCAL search_path = hot_ledger, public');
      await client.query(
        'CREATE TABLE IF NOT EXISTS hot_ledger.schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())'
      );

      const migrationsDir = resolve(__dirname, '../../../migrations');
      const files = (await readdir(migrationsDir))
        .filter(name => /^\d+_.*\.sql$/.test(name) && !name.endsWith('.down.sql'))
        .sort((a, b) => a.localeCompare(b));
      const applied = new Set(
        (await client.query('SELECT id FROM hot_ledger.schema_migrations')).rows.map(row => String(row.id))
      );

      for (const file of files) {
        if (applied.has(file)) continue;
        const sql = await readFile(resolve(migrationsDir, file), 'utf8');
        await client.query('SET LOCAL search_path = hot_ledger, public');
        await client.query(sql);
        await client.query('INSERT INTO hot_ledger.schema_migrations (id) VALUES ($1) ON CONFLICT (id) DO NOTHING', [file]);
      }

      const control = await client.query('SELECT 1 FROM hot_ledger.ledger_control LIMIT 1');
      if (control.rows.length > 0) return;

      const initial = this.seed();
      await client.query(
        'INSERT INTO hot_ledger.ledger_control (singleton, meta) VALUES (true, $1::jsonb) ON CONFLICT (singleton) DO NOTHING',
        [JSON.stringify(initial.meta)]
      );

      for (const user of initial.users) {
        await this.insertUserSql(client, user);
      }
      for (const tx of initial.transactions) {
        await this.upsertTxSql(client, tx);
      }
      for (const res of initial.reservations) {
        await this.upsertReservationSql(client, res);
      }
      for (const log of initial.auditLogs) {
        await this.insertAuditSql(client, log);
      }
      for (const [key, attempt] of Object.entries(initial.attempts)) {
        await client.query(
          `INSERT INTO hot_ledger.login_attempts (attempt_key, failed_attempts, expires_at)
           VALUES ($1, $2, $3) ON CONFLICT (attempt_key) DO NOTHING`,
          [key, attempt.count, attempt.expiresAt]
        );
      }
      for (const [key, item] of Object.entries(initial.idempotency)) {
        await client.query(
          `INSERT INTO hot_ledger.idempotency (key, expires_at, data)
           VALUES ($1, $2, $3::jsonb) ON CONFLICT (key) DO NOTHING`,
          [key, item.expiresAt, JSON.stringify(item)]
        );
      }
      for (const [receipt, item] of Object.entries(initial.fiscalInvoices)) {
        await client.query(
          `INSERT INTO hot_ledger.fiscal_invoices (receipt_number, data)
           VALUES ($1, $2::jsonb) ON CONFLICT (receipt_number) DO NOTHING`,
          [receipt, JSON.stringify(item)]
        );
      }
    });
  }

  private async transaction<T>(begin: string, action: (client: SqlClient) => Promise<T>): Promise<T> {
    return this.withClient(async client => {
      await client.query(begin);
      try {
        const result = await action(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        // A failed rollback leaves the session state unknown. Never lend it
        // to a later request or retry a possibly committed payment.
        await client.query('ROLLBACK').catch(() => this.discard.add(client));
        throw error;
      }
    });
  }

  private async insertUserSql(client: SqlClient, user: DbUser): Promise<void> {
    const zigCents = Money.minorUnits(user.stockBalances?.[0] ?? user.walletBalanceZig ?? 0);
    const zigUtilCents = Money.minorUnits(user.stockBalances?.[1] ?? 0);
    const usdCents = Money.minorUnits(user.stockBalances?.[2] ?? user.walletBalanceUsd ?? 0);
    const usdUtilCents = Money.minorUnits(user.stockBalances?.[3] ?? 0);
    const normalized: DbUser = {
      ...user,
      walletBalanceZig: zigCents / 100,
      walletBalanceUsd: usdCents / 100,
      stockBalances: [zigCents / 100, zigUtilCents / 100, usdCents / 100, usdUtilCents / 100]
    };

    await client.query(
      `INSERT INTO hot_ledger.users
       (id, name, phone, email, pin_hash, pin_salt, pin_iterations, account_type, national_id, failed_attempts, locked_until, can_reconcile, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)`,
      [
        normalized.id,
        normalized.name,
        normalized.phone,
        normalized.email,
        normalized.pinHash,
        normalized.salt,
        normalized.pinIterations ?? 100_000,
        normalized.accountType ?? 'Individuals',
        normalized.nationalId ?? null,
        normalized.failedAttempts ?? 0,
        normalized.lockedUntil ? new Date(normalized.lockedUntil).toISOString() : null,
        normalized.canReconcile === true,
        JSON.stringify(withoutPinSecrets(normalized))
      ]
    );

    const accounts: Array<[1 | 2 | 3 | 4, 'ZiG' | 'USD', number]> = [
      [1, 'ZiG', zigCents],
      [2, 'ZiG', zigUtilCents],
      [3, 'USD', usdCents],
      [4, 'USD', usdUtilCents]
    ];
    const createdAt = normalized.createdAt || new Date().toISOString();
    for (const [accountTypeId, currency, cents] of accounts) {
      const inserted = await client.query(
        `INSERT INTO hot_ledger.stock_accounts (user_id, account_type_id, currency, balance_cents)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, account_type_id) DO NOTHING
         RETURNING balance_cents`,
        [normalized.id, accountTypeId, currency, cents]
      );
      if (inserted.rows.length > 0 && cents > 0) {
        const entry: DbLedgerEntry = {
          entryId: `JRN-OPEN-${normalized.id}-${accountTypeId}`,
          userId: normalized.id,
          accountTypeId,
          currency,
          entryType: 'OPENING_FLOAT',
          deltaCents: cents,
          balanceAfterCents: cents,
          reference: 'USER-INIT',
          createdAt
        };
        await client.query(
          `INSERT INTO hot_ledger.ledger_entries
           (entry_id, user_id, account_type_id, currency, entry_type, delta_cents, balance_after_cents, order_id, reference, created_at, data)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz, $11::jsonb)
           ON CONFLICT (entry_id) DO NOTHING`,
          [
            entry.entryId,
            entry.userId,
            entry.accountTypeId,
            entry.currency,
            entry.entryType,
            entry.deltaCents,
            entry.balanceAfterCents,
            null,
            entry.reference,
            entry.createdAt,
            JSON.stringify(entry)
          ]
        );
      }
    }
  }

  private async planStockChange(
    client: SqlClient,
    userId: string,
    currency: 'USD' | 'ZiG',
    delta: number,
    accountTypeId?: 1 | 2 | 3 | 4,
    locked?: { account_type_id: number; balance_cents: string | number }[]
  ): Promise<
    | { ok: true; balance: number; deltaCents: number; nextCents: number; targetAccountType: 1 | 2 | 3 | 4; values: unknown[] }
    | { ok: false; reason: 'not_found' | 'insufficient_funds' }
  > {
    const targetAccountType: 1 | 2 | 3 | 4 = accountTypeId ?? (currency === 'USD' ? 3 : 1);
    const deltaCents = Money.minorUnits(delta);
    // Serialize the four mirrors in the same order even for concurrent USD
    // and ZiG changes. The locked rows are the only source of balances.
    const lockAccounts = () => this.hotQuery(client, 'lock_stock',
      `SELECT account_type_id, balance_cents FROM hot_ledger.stock_accounts
       WHERE user_id = $1 ORDER BY account_type_id FOR UPDATE`, [userId]);
    let rows = locked ?? (await lockAccounts()).rows;
    const selected = () => rows.find(row => Number(row.account_type_id) === targetAccountType);
    if (!selected()) {
      const userRows = (
        await client.query('SELECT data FROM hot_ledger.users WHERE id = $1 FOR UPDATE', [userId])
      ).rows;
      if (userRows.length === 0) return { ok: false, reason: 'not_found' };
      const u = userRows[0].data as DbUser;
      const seedRows: Array<[1 | 2 | 3 | 4, 'ZiG' | 'USD', number]> = [
        [1, 'ZiG', Money.minorUnits(u.stockBalances?.[0] ?? u.walletBalanceZig ?? 0)],
        [2, 'ZiG', Money.minorUnits(u.stockBalances?.[1] ?? 0)],
        [3, 'USD', Money.minorUnits(u.stockBalances?.[2] ?? u.walletBalanceUsd ?? 0)],
        [4, 'USD', Money.minorUnits(u.stockBalances?.[3] ?? 0)]
      ];
      const createdAt = u.createdAt || new Date().toISOString();
      for (const [id, cur, cents] of seedRows) {
        const seeded = await client.query(
          `INSERT INTO hot_ledger.stock_accounts (user_id, account_type_id, currency, balance_cents)
           VALUES ($1, $2, $3, $4) ON CONFLICT (user_id, account_type_id) DO NOTHING
           RETURNING balance_cents`,
          [userId, id, cur, cents]
        );
        if (seeded.rows.length > 0 && cents > 0) {
          const entry: DbLedgerEntry = {
            entryId: `JRN-OPEN-${userId}-${id}`,
            userId,
            accountTypeId: id,
            currency: cur,
            entryType: 'OPENING_FLOAT',
            deltaCents: cents,
            balanceAfterCents: cents,
            reference: 'LAZY-BACKFILL',
            createdAt
          };
          await client.query(
            `INSERT INTO hot_ledger.ledger_entries
             (entry_id, user_id, account_type_id, currency, entry_type, delta_cents, balance_after_cents, order_id, reference, created_at, data)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz, $11::jsonb)
             ON CONFLICT (entry_id) DO NOTHING`,
            [entry.entryId, entry.userId, entry.accountTypeId, entry.currency, entry.entryType, entry.deltaCents, entry.balanceAfterCents, null, entry.reference, entry.createdAt, JSON.stringify(entry)]
          );
        }
      }
      rows = (await lockAccounts()).rows;
    }

    const nextCents = Number(selected()?.balance_cents) + deltaCents;
    if (!Number.isSafeInteger(nextCents)) throw new Error('Invalid stock balance');
    if (nextCents < 0) return { ok: false, reason: 'insufficient_funds' };
    const balances = [0, 0, 0, 0];
    for (const row of rows) balances[Number(row.account_type_id) - 1] = Number(row.balance_cents) / 100;
    balances[targetAccountType - 1] = nextCents / 100;
    return {
      ok: true,
      balance: nextCents / 100,
      deltaCents,
      nextCents,
      targetAccountType,
      values: [userId, targetAccountType, nextCents, JSON.stringify({
        stockBalances: balances, walletBalanceUsd: balances[2], walletBalanceZig: balances[0]
      })]
    };
  }

  // Always used inside the same transaction as planStockChange, which
  // holds the row locks. The wallet order also consumes the mirrored row.
  private readonly writeStock = `WITH changed AS (
      UPDATE hot_ledger.stock_accounts SET balance_cents = $3
      WHERE user_id = $1 AND account_type_id = $2 RETURNING user_id
    ), mirrored AS (
      UPDATE hot_ledger.users AS u SET data = u.data || $4::jsonb
      FROM changed WHERE u.id = changed.user_id RETURNING u.id
    )`;

  private async adjustStockAccountSql(
    client: SqlClient,
    userId: string,
    currency: 'USD' | 'ZiG',
    delta: number,
    accountTypeId?: 1 | 2 | 3 | 4,
    journal?: LedgerJournalContext
  ): Promise<{ ok: true; balance: number } | { ok: false; reason: 'not_found' | 'insufficient_funds' }> {
    const plan = await this.planStockChange(client, userId, currency, delta, accountTypeId);
    if (!plan.ok) return plan;
    if (plan.deltaCents === 0) return { ok: true, balance: plan.balance };
    const entryType: LedgerEntryType = journal?.entryType ?? (plan.deltaCents > 0 ? 'DEPOSIT' : 'MANUAL_ADJUSTMENT');
    const entry: DbLedgerEntry = {
      entryId: journal?.entryId ?? `JRN-${randomUUID()}`,
      userId,
      accountTypeId: plan.targetAccountType,
      currency,
      entryType,
      deltaCents: plan.deltaCents,
      balanceAfterCents: plan.nextCents,
      ...(journal?.orderId ? { orderId: journal.orderId } : {}),
      ...(journal?.reference ? { reference: journal.reference } : {}),
      createdAt: journal?.createdAt ?? new Date().toISOString()
    };
    const updated = await this.hotQuery(
      client,
      'write_stock',
      this.writeStock + `, journaled AS (
        INSERT INTO hot_ledger.ledger_entries
        (entry_id, user_id, account_type_id, currency, entry_type, delta_cents, balance_after_cents, order_id, reference, created_at, data)
        SELECT $5, id, $2, $6, $7, $8, $3, $9, $10, $11, $12::jsonb
        FROM mirrored RETURNING entry_id
      ) SELECT id, (SELECT entry_id FROM journaled) AS entry_id FROM mirrored`,
      [
        ...plan.values,
        entry.entryId,
        entry.currency,
        entry.entryType,
        entry.deltaCents,
        entry.orderId ?? null,
        entry.reference ?? null,
        entry.createdAt,
        JSON.stringify(entry)
      ]
    );
    if (updated.rows.length !== 1 || updated.rows[0]?.entry_id !== entry.entryId) {
      throw new Error('Stock account mirror or journal entry missing');
    }
    return { ok: true, balance: plan.balance };
  }

  private async upsertTxSql(client: SqlClient, tx: DbTransaction): Promise<DbTransaction> {
    const existing = (
      await client.query('SELECT id FROM hot_ledger.transactions WHERE agent_reference = $1 FOR UPDATE', [tx.agentReference])
    ).rows[0];
    const record = normalizeLedgerTransaction(tx, existing?.id);
    const review = collectionReview(record);
    if (review) await this.insertRecoveryException(client, review);
    const amountCents = Money.minorUnits(record.amount);
    const vatCents = Money.minorUnits(record.vatAmount);

    await client.query(
      `INSERT INTO hot_ledger.transactions
       (id, user_id, reference, agent_reference, product_id, timestamp, amount_cents, currency, account_type_id, status, vat_rate, vat_cents, pin, pin_serial, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb)
       ON CONFLICT (agent_reference) DO UPDATE SET
         reference = EXCLUDED.reference,
         product_id = EXCLUDED.product_id,
         amount_cents = EXCLUDED.amount_cents,
         currency = EXCLUDED.currency,
         account_type_id = EXCLUDED.account_type_id,
         status = EXCLUDED.status,
         vat_rate = EXCLUDED.vat_rate,
         vat_cents = EXCLUDED.vat_cents,
         pin = EXCLUDED.pin,
         pin_serial = EXCLUDED.pin_serial,
         data = EXCLUDED.data`,
      [
        record.id,
        record.userId ?? null,
        record.reference,
        record.agentReference,
        record.productId,
        record.timestamp,
        amountCents,
        record.currency,
        record.accountTypeId ?? transactionStockAccount(record),
        record.status,
        record.vatRate,
        vatCents,
        record.pin ?? null,
        record.pinSerial ?? null,
        JSON.stringify(record)
      ]
    );
    return record;
  }

  private async upsertReservationSql(client: SqlClient, reservation: DbReservation): Promise<void> {
    await client.query(
      `INSERT INTO hot_ledger.reservations (reference, reserved_at, expires_at, status, data)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (reference) DO UPDATE SET
         reserved_at = EXCLUDED.reserved_at,
         expires_at = EXCLUDED.expires_at,
         status = EXCLUDED.status,
         data = EXCLUDED.data`,
      [reservation.reference, reservation.reservedAt, reservation.expiresAt, reservation.status, JSON.stringify(reservation)]
    );
  }

  private async insertAuditSql(client: SqlClient, log: DbAuditLog): Promise<void> {
    await this.hotQuery(client, 'audit_one',
      `INSERT INTO hot_ledger.audit_logs (id, timestamp, endpoint, method, status_code, correlation_id, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [log.id, log.timestamp, log.endpoint, log.method, log.statusCode, log.correlationId ?? null, JSON.stringify(log)]
    );
  }

  async ping(): Promise<DatabaseReadiness> {
    const started = performance.now();
    try {
      await this.ensureReady();
      await this.withClient(client => client.query('SELECT 1'));
      return { ok: true, driver: 'postgres', latencyMs: Math.round((performance.now() - started) * 100) / 100 };
    } catch {
      return { ok: false, driver: 'postgres', latencyMs: Math.round((performance.now() - started) * 100) / 100 };
    }
  }

  async findUserByIdentifier(identifier: string): Promise<DbUser | undefined> {
    await this.ensureReady();
    const clean = identifier.trim().toLowerCase();
    const isCandidateAlias = this.allowDemoAliases && CANDIDATE_IDENTIFIERS.has(clean);
    const sql = isCandidateAlias
      ? `SELECT u.data, u.pin_hash, u.pin_salt, u.pin_iterations,
           COALESCE((SELECT json_object_agg(sa.account_type_id, sa.balance_cents) FROM hot_ledger.stock_accounts sa WHERE sa.user_id = u.id), '{}'::json) AS balances
         FROM hot_ledger.users u
         WHERE lower(u.phone) = $1 OR lower(u.email) = $1 OR lower(u.id) = $1 OR u.id = 'USR-AU-001'
         ORDER BY CASE WHEN lower(u.phone) = $1 OR lower(u.email) = $1 OR lower(u.id) = $1 THEN 0 ELSE 1 END
         LIMIT 1`
      : `SELECT u.data, u.pin_hash, u.pin_salt, u.pin_iterations,
           COALESCE((SELECT json_object_agg(sa.account_type_id, sa.balance_cents) FROM hot_ledger.stock_accounts sa WHERE sa.user_id = u.id), '{}'::json) AS balances
         FROM hot_ledger.users u
         WHERE lower(u.phone) = $1 OR lower(u.email) = $1 OR lower(u.id) = $1
         LIMIT 1`;
    return this.withClient(async client => {
      const { rows } = await client.query(sql, [clean]);
      return rows[0] ? hydrateUserRow(rows[0], true) : undefined;
    });
  }

  async getUserById(id: string): Promise<DbUser | undefined> {
    if (!this.checkouts) return (await this.readUsers([id]))[0];
    if (this.users.backlog >= 512) throw new LedgerCheckoutError();
    return this.users.enqueue(id);
  }

  private async readUsers(ids: string[]): Promise<(DbUser | undefined)[]> {
    await this.ensureReady();
    const { rows } = await this.withClient(client => this.hotQuery(client, 'session_users',
      `SELECT u.id, u.data,
         (SELECT json_object_agg(sa.account_type_id, sa.balance_cents)
          FROM hot_ledger.stock_accounts sa WHERE sa.user_id = u.id) AS balances
       FROM hot_ledger.users u WHERE u.id = ANY($1::text[])`, [ids]));
    const byId = new Map<string, DbUser>();
    for (const row of rows) {
      if (row.data.id !== row.id) throw new Error('Invalid user lookup result');
      byId.set(row.id, hydrateUserRow(row));
    }
    return ids.map(id => structuredClone(byId.get(id)));
  }

  async createUser(user: DbUser): Promise<DbUser> {
    await this.ensureReady();
    try {
      return await this.transaction('BEGIN', async client => {
        const dup = await client.query(
          'SELECT id FROM hot_ledger.users WHERE lower(phone) = lower($1) OR lower(email) = lower($2) LIMIT 1',
          [user.phone, user.email]
        );
        if (dup.rows.length > 0) {
          throw new Error('An account with this phone number or email already exists.');
        }
        await this.insertUserSql(client, user);
        return withoutPinSecrets(user);
      });
    } catch (error: any) {
      if (error?.code === '23505') {
        throw new Error('An account with this phone number or email already exists.');
      }
      throw error;
    }
  }

  async getLoginAttempt(attemptKey: string, now: number): Promise<LoginAttempt | undefined> {
    await this.ensureReady();
    return this.withClient(async client => {
      const { rows } = await this.hotQuery(client, 'login_attempt',
        'SELECT failed_attempts, expires_at FROM hot_ledger.login_attempts WHERE attempt_key = $1',
        [attemptKey]
      );
      if (rows.length === 0) return undefined;
      const expiresAt = Number(rows[0].expires_at);
      if (expiresAt <= now) return undefined;
      return { count: Number(rows[0].failed_attempts), expiresAt };
    });
  }

  async recordLoginFailure(attemptKey: string, count: number, expiresAt: number, userId?: string, lockUntil?: number): Promise<void> {
    await this.ensureReady();
    await this.transaction('BEGIN', async client => {
      await client.query(
        `INSERT INTO hot_ledger.login_attempts (attempt_key, failed_attempts, expires_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (attempt_key) DO UPDATE SET failed_attempts = EXCLUDED.failed_attempts, expires_at = EXCLUDED.expires_at`,
        [attemptKey, count, expiresAt]
      );
      if (userId) {
        const lockIso = lockUntil ? new Date(lockUntil).toISOString() : null;
        await client.query(
          `UPDATE hot_ledger.users
           SET failed_attempts = $2,
               locked_until = $3,
               data = jsonb_set(jsonb_set(data, '{failedAttempts}', to_jsonb($2::int)), '{lockedUntil}', COALESCE(to_jsonb($4::bigint), 'null'::jsonb))
           WHERE id = $1`,
          [userId, count, lockIso, lockUntil ?? null]
        );
      }
    });
  }

  async clearLoginAttempts(attemptKey: string, userId: string, lastLoginIso: string): Promise<void> {
    await this.ensureReady();
    // A data-modifying CTE preserves the transaction boundary in one trip.
    await this.withClient(client => this.hotQuery(client, 'login_success',
        `WITH cleared AS (
           DELETE FROM hot_ledger.login_attempts WHERE attempt_key = $3 RETURNING 1
         )
         UPDATE hot_ledger.users
         SET failed_attempts = 0,
             locked_until = NULL,
             data = jsonb_set(jsonb_set(data - 'lockedUntil', '{failedAttempts}', '0'::jsonb), '{lastLogin}', to_jsonb($2::text))
         FROM (SELECT COUNT(*) FROM cleared) AS prior
         WHERE id = $1`,
        [userId, lastLoginIso, attemptKey]
    ));
  }

  async adjustUserBalance(
    userId: string,
    currency: 'USD' | 'ZiG',
    delta: number,
    accountTypeId?: 1 | 2 | 3 | 4
  ): Promise<{ ok: true; balance: number } | { ok: false; reason: 'not_found' | 'insufficient_funds' }> {
    await this.ensureReady();
    return this.transaction('BEGIN', client => this.adjustStockAccountSql(client, userId, currency, delta, accountTypeId));
  }

  async upsertTransaction(tx: DbTransaction): Promise<DbTransaction> {
    await this.ensureReady();
    return this.transaction('BEGIN', client => this.upsertTxSql(client, tx));
  }

  async takeRecoveryBatch(nowIso: string, limit: number): Promise<RecoveryBatch> {
    await this.ensureReady();
    return this.transaction('BEGIN', async client => {
      // The lock only covers picking work. No gateway request is made in this transaction.
      const { rows } = await client.query('SELECT meta FROM hot_ledger.ledger_control WHERE singleton FOR UPDATE');
      const saved = rows[0]?.meta?.recoveryPositions;
      const positions: RecoveryPositions = { ...saved };
      const select = async (queue: keyof RecoveryBatch) => {
        // Identifiers and predicates are closed over these constants, never supplied by a caller.
        const [table, stamp, id, predicate] = {
          transactions: ['transactions', 'timestamp', 'id', "status = 'PENDING'"],
          orders: ['payment_orders', 'created_at', 'order_id', "status IN ('WALLET_DEBITED','FULFILLMENT_PENDING')"],
          events: ['provider_events', 'updated_at', 'event_key',
            `(status = 'RECEIVED'
              OR (status = 'RETRY_PENDING' AND (attempt_count <= 1 OR
                updated_at + LEAST(300, power(2, LEAST(attempt_count, 9))) * interval '1 second' <= $1::timestamptz))
              OR (status = 'PROCESSING' AND (lease_expires_at IS NULL OR lease_expires_at <= $1::timestamptz)))`]
        }[queue];
        const fetchPage = async (cursor?: RecoveryPositions[keyof RecoveryBatch]) => {
          const columns = queue === 'events' ? '*' : 'data';
          const end = cursor ? ' AND (' + stamp + ', ' + id + ') > ($3::timestamptz, $4) AND ' + stamp + ' <= $5::timestamptz' : '';
          const args = cursor ? [nowIso, limit + 1, cursor.at, cursor.id, cursor.horizon] : [nowIso, limit + 1];
          return (await client.query(
            `SELECT ${columns}, ${stamp}::text AS cursor_at, ${id} AS cursor_id FROM hot_ledger.${table}
             WHERE ${predicate} AND $1::timestamptz IS NOT NULL${end}
             ORDER BY ${stamp}, ${id} LIMIT $2`, args)).rows;
        };
        let cursor = positions[queue];
        let page = await fetchPage(cursor);
        if (!page.length && cursor) {
          cursor = undefined;
          page = await fetchPage();
        }
        if (page.length > limit) {
          page.pop();
          positions[queue] = {
            at: page[limit - 1].cursor_at, id: page[limit - 1].cursor_id, horizon: cursor?.horizon ?? nowIso
          };
        } else delete positions[queue];
        return page.map(row => queue === 'events' ? this.hydrateProviderEventRow(row) : row.data);
      };
      const transactions = await select('transactions');
      const orders = await select('orders');
      const events = await select('events');
      if (Object.keys(positions).length || (saved && Object.keys(saved).length)) {
        await client.query(
          "UPDATE hot_ledger.ledger_control SET meta = jsonb_set(meta, '{recoveryPositions}', $1::jsonb) WHERE singleton",
          [JSON.stringify(positions)]
        );
      }
      return { transactions, orders, events };
    });
  }

  async getTransactions(options: Parameters<LedgerStore['getTransactions']>[0]): Promise<DbTransaction[]> {
    await this.ensureReady();
    const safeOffset = Math.max(0, Math.trunc(options.offset ?? 0));
    const safeLimit = Number.isFinite(options.limit) ? Math.max(0, Math.min(Math.trunc(options.limit!), 10_000)) : 50;
    if (safeLimit === 0) return [];
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (options.nullUserOnly) {
      conditions.push('user_id IS NULL');
    } else if (options.userId) {
      params.push(options.userId);
      conditions.push(`user_id = $${params.length}`);
    }
    if (options.status) {
      params.push(options.status);
      conditions.push(`status = $${params.length}`);
    }
    if (options.fromIso) {
      params.push(options.fromIso);
      conditions.push(`timestamp >= $${params.length}::timestamptz`);
    }
    if (options.toIso) {
      params.push(options.toIso);
      conditions.push(`timestamp <= $${params.length}::timestamptz`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const direction = options.sortOrder === 'asc' ? 'ASC' : 'DESC';
    params.push(safeLimit, safeOffset);
    const sql = `SELECT data FROM hot_ledger.transactions ${whereClause} ORDER BY timestamp ${direction}, id ${direction} LIMIT $${params.length - 1} OFFSET $${params.length}`;

    return this.withClient(async client => {
      const simpleHistory = options.userId && !options.nullUserOnly && !options.status &&
        !options.fromIso && !options.toIso && direction === 'DESC';
      const { rows } = await (simpleHistory
        ? this.hotQuery(client, 'history', sql, params)
        : client.query(sql, params));
      return rows.map(row => row.data as DbTransaction);
    });
  }

  async getTransactionByReference(reference: string): Promise<DbTransaction | undefined> {
    await this.ensureReady();
    return this.withClient(async client => {
      const { rows } = await client.query(
        `SELECT data FROM (
           (SELECT data, timestamp FROM hot_ledger.transactions WHERE agent_reference = $1 LIMIT 1)
           UNION ALL
           (SELECT data, timestamp FROM hot_ledger.transactions WHERE reference = $1 ORDER BY timestamp DESC LIMIT 1)
         ) matched
         ORDER BY timestamp DESC
         LIMIT 1`,
        [reference]
      );
      return rows[0]?.data as DbTransaction | undefined;
    });
  }

  async getLatestUserTransaction(userId: string): Promise<DbTransaction | undefined> {
    await this.ensureReady();
    return this.withClient(async client => {
      const { rows } = await client.query(
        'SELECT data FROM hot_ledger.transactions WHERE user_id = $1 ORDER BY timestamp DESC, id DESC LIMIT 1',
        [userId]
      );
      return rows[0]?.data as DbTransaction | undefined;
    });
  }

  async getUserAgentMetrics(userId: string, harareDay: string, fromIso?: string, toIso?: string): Promise<ScopedAgentMetrics> {
    await this.ensureReady();
    return this.withClient(async client => {
      const params: unknown[] = [userId, harareDay];
      let rangeSql = '';
      if (fromIso) {
        params.push(fromIso);
        rangeSql += ` AND timestamp >= $${params.length}::timestamptz`;
      }
      if (toIso) {
        params.push(toIso);
        rangeSql += ` AND timestamp <= $${params.length}::timestamptz`;
      }

      // Reuse one customer/date snapshot for totals, categories and meter.
      // Keep only the fields used by the aggregates in the working set.
      const agg = (
        await this.hotQuery(client, 'analytics_' + Number(Boolean(fromIso)) + Number(Boolean(toIso)),
          `WITH scoped AS MATERIALIZED (
             SELECT status, timestamp, currency, product_id, amount_cents,
                    data->>'productName' AS product_name, data->>'target' AS target,
                    data->>'productCode' AS code, data->>'kwh' AS kwh
             FROM hot_ledger.transactions WHERE user_id = $1${rangeSql}
           ), categories AS (
             SELECT product_id, COALESCE(MAX(product_name), 'Product ' || product_id) AS product_name,
                    currency, COUNT(*)::int AS cnt, SUM(amount_cents)::bigint AS total_cents
             FROM scoped WHERE status = 'SUCCESS'
             GROUP BY product_id, currency ORDER BY total_cents DESC, product_id, currency LIMIT 20
           )
           SELECT
             (SELECT json_agg(c ORDER BY total_cents DESC, product_id, currency) FROM categories c) AS categories,
             (SELECT target FROM scoped WHERE status = 'SUCCESS' AND product_id IN (24, 41)
                AND COALESCE(target, '') <> ''
              GROUP BY target ORDER BY COUNT(*) DESC, MAX(timestamp) DESC, target LIMIT 1) AS top_meter,
             COUNT(*)::int AS total_count,
             COUNT(*) FILTER (WHERE status = 'SUCCESS')::int AS success_count,
             COUNT(*) FILTER (WHERE status IN ('PENDING', 'RESERVED'))::int AS pending_count,
             COUNT(*) FILTER (WHERE status = 'FAILED')::int AS failed_count,
             COUNT(*) FILTER (WHERE status = 'SUCCESS' AND (timestamp AT TIME ZONE 'Africa/Harare')::date = $2::date)::int AS today_sales_count,
             COALESCE(SUM(amount_cents) FILTER (WHERE status = 'SUCCESS' AND currency = 'USD'), 0)::bigint AS usd_cents,
             COALESCE(SUM(amount_cents) FILTER (WHERE status = 'SUCCESS' AND currency = 'ZiG'), 0)::bigint AS zig_cents,
             COALESCE(SUM(amount_cents) FILTER (WHERE status = 'SUCCESS' AND currency = 'USD' AND product_id IN (24, 41)), 0)::bigint AS zesa_usd_cents,
             COALESCE(SUM(amount_cents) FILTER (
               WHERE status = 'SUCCESS' AND currency = 'USD'
                 AND (product_id IN (16, 35, 47, 111)
                   OR (product_id NOT IN (15, 24, 30, 31, 32, 33, 40, 41, 42) AND COALESCE(code, '') <> ''))
             ), 0)::bigint AS bundles_usd_cents,
             COALESCE(SUM(amount_cents) FILTER (
               WHERE status = 'SUCCESS' AND currency = 'USD'
                 AND product_id NOT IN (15, 16, 24, 30, 31, 32, 33, 35, 40, 41, 42, 47, 111)
                 AND COALESCE(code, '') = ''
             ), 0)::bigint AS airtime_usd_cents,
             COALESCE(SUM(amount_cents) FILTER (WHERE status = 'SUCCESS' AND currency = 'USD' AND product_id IN (30, 31, 32, 33, 40)), 0)::bigint AS telone_usd_cents,
             COALESCE(SUM(amount_cents) FILTER (WHERE status = 'SUCCESS' AND currency = 'ZiG' AND product_id IN (30, 31, 32, 33, 40)), 0)::bigint AS telone_zig_cents,
             COALESCE(SUM(amount_cents) FILTER (WHERE status = 'SUCCESS' AND currency = 'USD' AND product_id IN (15, 42)), 0)::bigint AS nyaradzo_usd_cents,
             COALESCE(SUM(amount_cents) FILTER (WHERE status = 'SUCCESS' AND currency = 'ZiG' AND product_id IN (15, 42)), 0)::bigint AS nyaradzo_zig_cents,
             COALESCE(SUM(GREATEST(0,
               ROUND((CASE WHEN COALESCE(kwh, '') ~ '^[0-9]+([.][0-9]+)?$' THEN kwh::numeric ELSE 0 END) * 12) - amount_cents
             )) FILTER (
               WHERE status = 'SUCCESS' AND currency = 'USD' AND product_id IN (24, 41)
                 AND to_char(timestamp AT TIME ZONE 'Africa/Harare', 'YYYY-MM') = to_char($2::date, 'YYYY-MM')
             ), 0)::bigint AS lifeline_savings_cents,
             COALESCE(SUM(CASE WHEN status = 'SUCCESS' AND currency = 'USD'
               THEN ROUND(amount_cents::numeric * (CASE WHEN product_id IN (24, 41) THEN 150 WHEN product_id IN (30, 31, 32, 33, 40) THEN 200 WHEN product_id IN (15, 42) THEN 0 ELSE 250 END) / 10000.0)
               ELSE 0 END), 0)::bigint AS comm_usd_cents,
             COALESCE(SUM(CASE WHEN status = 'SUCCESS' AND currency = 'ZiG'
               THEN ROUND(amount_cents::numeric * (CASE WHEN product_id IN (24, 41) THEN 150 WHEN product_id IN (30, 31, 32, 33, 40) THEN 200 WHEN product_id IN (15, 42) THEN 0 ELSE 250 END) / 10000.0)
               ELSE 0 END), 0)::bigint AS comm_zig_cents
           FROM scoped`,
          params
        )
      ).rows[0];

      const catRows: Record<string, unknown>[] = agg.categories ?? [];

      return {
        transactionCount: Number(agg?.total_count ?? 0),
        totalSettledCount: Number(agg?.success_count ?? 0),
        todaySalesCount: Number(agg?.today_sales_count ?? 0),
        pendingCount: Number(agg?.pending_count ?? 0),
        failedCount: Number(agg?.failed_count ?? 0),
        settledUsd: Number(agg?.usd_cents ?? 0) / 100,
        settledZig: Number(agg?.zig_cents ?? 0) / 100,
        commissionsEarnedUsd: Number(agg?.comm_usd_cents ?? 0) / 100,
        commissionsEarnedZig: Number(agg?.comm_zig_cents ?? 0) / 100,
        zesaTotalUsd: Number(agg?.zesa_usd_cents ?? 0) / 100,
        airtimeTotalUsd: Number(agg?.airtime_usd_cents ?? 0) / 100,
        bundlesTotalUsd: Number(agg?.bundles_usd_cents ?? 0) / 100,
        teloneTotal: {
          USD: Number(agg?.telone_usd_cents ?? 0) / 100,
          ZiG: Number(agg?.telone_zig_cents ?? 0) / 100
        },
        nyaradzoTotal: {
          USD: Number(agg?.nyaradzo_usd_cents ?? 0) / 100,
          ZiG: Number(agg?.nyaradzo_zig_cents ?? 0) / 100
        },
        monthlySavingsLifeline: Number(agg?.lifeline_savings_cents ?? 0) / 100,
        topMeter: agg.top_meter ? String(agg.top_meter) : 'No settled meter purchases',
        byCategory: catRows.map(row => ({
          productId: Number(row.product_id),
          productName: String(row.product_name),
          currency: row.currency as 'USD' | 'ZiG',
          amount: Number(row.total_cents) / 100,
          count: Number(row.cnt)
        }))
      };
    });
  }

  async getReconciliationSummary(): Promise<ScopedReconciliationSummary> {
    await this.ensureReady();
    return this.withClient(async client => {
      const { rows } = await client.query(
        `SELECT
           account_type_id,
           status,
           COUNT(*)::int AS cnt,
           COALESCE(SUM(amount_cents), 0)::bigint AS amount_cents,
           COALESCE(SUM(CASE WHEN account_type_id IN (2, 4) THEN 0 ELSE ROUND(amount_cents::numeric * 15.0 / 115.0) END), 0)::bigint AS expected_vat_cents,
           COALESCE(SUM(vat_cents), 0)::bigint AS recorded_vat_cents
         FROM hot_ledger.transactions
         GROUP BY account_type_id, status`
      );

      const accountMap = new Map<1 | 2 | 3 | 4, ScopedAccountAggregate>();
      for (const id of [1, 2, 3, 4] as const) {
        accountMap.set(id, {
          accountTypeId: id,
          counts: { SUCCESS: 0, FAILED: 0, RESERVED: 0, PENDING: 0 },
          debitCents: 0,
          expectedVatCents: 0,
          recordedVatCents: 0
        });
      }
      const counts = { SUCCESS: 0, FAILED: 0, RESERVED: 0, PENDING: 0 };
      for (const row of rows) {
        const accountTypeId = Number(row.account_type_id) as 1 | 2 | 3 | 4;
        const status = row.status as keyof typeof counts;
        const cnt = Number(row.cnt);
        const agg = accountMap.get(accountTypeId);
        if (!agg || !(status in counts)) continue;
        agg.counts[status] += cnt;
        counts[status] += cnt;
        if (status === 'SUCCESS') {
          agg.debitCents += Number(row.amount_cents);
          agg.expectedVatCents += Number(row.expected_vat_cents);
          agg.recordedVatCents += Number(row.recorded_vat_cents);
        }
      }
      return { byAccount: ([1, 2, 3, 4] as const).map(id => accountMap.get(id)!), counts };
    });
  }

  async getUserFleetMeters(userId: string, limit = 50): Promise<FleetMeterSummary[]> {
    await this.ensureReady();
    const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 200));
    return this.withClient(async client => {
      const { rows } = await client.query(
        `SELECT meter_number, customer_name, currency, amount_cents, timestamp
         FROM (
           SELECT DISTINCT ON (data->>'target')
             data->>'target' AS meter_number,
             COALESCE(data->>'customerName', 'Registered Meter') AS customer_name,
             currency,
             amount_cents,
             timestamp
           FROM hot_ledger.transactions
           WHERE user_id = $1 AND status = 'SUCCESS' AND product_id IN (24, 41) AND (data->>'target') IS NOT NULL
           ORDER BY data->>'target', timestamp DESC
         ) latest_meters
         ORDER BY timestamp DESC
         LIMIT $2`,
        [userId, safeLimit]
      );
      return rows.map(row => ({
        meterNumber: String(row.meter_number),
        customerName: String(row.customer_name),
        currency: row.currency as 'USD' | 'ZiG',
        lastAmount: Number(row.amount_cents) / 100,
        lastPurchaseAt: new Date(row.timestamp).toISOString()
      }));
    });
  }

  async upsertReservation(reservation: DbReservation): Promise<void> {
    await this.ensureReady();
    await this.transaction('BEGIN', client => this.upsertReservationSql(client, reservation));
  }

  async getReservation(reference: string): Promise<DbReservation | undefined> {
    await this.ensureReady();
    return this.withClient(async client => {
      const { rows } = await client.query('SELECT data FROM hot_ledger.reservations WHERE reference = $1', [reference]);
      return rows[0]?.data as DbReservation | undefined;
    });
  }

  async completeReservation(reference: string, status: DbReservation['status']): Promise<void> {
    await this.ensureReady();
    await this.transaction('BEGIN', async client => {
      await client.query(
        `UPDATE hot_ledger.reservations
         SET status = $2,
             data = jsonb_set(data, '{status}', to_jsonb($2::text))
         WHERE reference = $1`,
        [reference, status]
      );
    });
  }

  async appendAuditLog(log: DbAuditLog): Promise<void> {
    if (this.closed) throw new Error('Ledger is closing');
    try {
      if (this.audits.backlog >= 2048) throw new Error('Audit queue full');
      await this.audits.enqueue(log);
    } catch (error) {
      this.auditFailures++;
      throw error;
    }
  }

  private async persistAudits(logs: DbAuditLog[]): Promise<void[]> {
    try {
      return await this.writeAuditGroup(logs);
    } catch {
      // INSERT ON CONFLICT by the original audit IDs is safe even when a
      // disconnect hides the commit result. Never retry a quota or purchase.
      this.auditRetries += logs.length;
      await new Promise(resolve => setTimeout(resolve, 50));
      return this.writeAuditGroup(logs);
    }
  }

  private async writeAuditGroup(logs: DbAuditLog[]): Promise<void[]> {
    await this.ensureReady();
    await this.withClient(async client => {
      if (logs.length === 1) return this.insertAuditSql(client, logs[0]);
      await this.hotQuery(client, 'audit_group',
        `INSERT INTO hot_ledger.audit_logs (id, timestamp, endpoint, method, status_code, correlation_id, data)
         SELECT item->>'id', (item->>'timestamp')::timestamptz, item->>'endpoint',
                item->>'method', (item->>'statusCode')::int, item->>'correlationId', item
         FROM jsonb_array_elements($1::jsonb) AS item
         ORDER BY item->>'id'
         ON CONFLICT (id) DO NOTHING`,
        [JSON.stringify(logs)]
      );
    });
    return logs.map(() => undefined);
  }

  async getAuditLogs(limit = 50): Promise<DbAuditLog[]> {
    await this.ensureReady();
    const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 1_000));
    return this.withClient(async client => {
      const { rows } = await client.query(
        'SELECT data FROM hot_ledger.audit_logs ORDER BY timestamp DESC LIMIT $1',
        [safeLimit]
      );
      return rows.map(row => row.data as DbAuditLog);
    });
  }

  async getStats() {
    await this.ensureReady();
    return this.withClient(async client => {
      const usersRes = await client.query('SELECT COUNT(*)::int AS cnt FROM hot_ledger.users');
      const txRes = await client.query(
        `SELECT COUNT(*)::int AS cnt,
                COALESCE(SUM(amount_cents) FILTER (WHERE currency = 'USD'), 0)::bigint AS usd_cents,
                COALESCE(SUM(amount_cents) FILTER (WHERE currency = 'ZiG'), 0)::bigint AS zig_cents
         FROM hot_ledger.transactions`
      );
      const resRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM hot_ledger.reservations WHERE status = 'RESERVED'`);
      const auditRes = await client.query('SELECT COUNT(*)::int AS cnt FROM hot_ledger.audit_logs');
      const ctrlRes = await client.query('SELECT meta FROM hot_ledger.ledger_control LIMIT 1');

      return {
        totalUsers: Number(usersRes.rows[0]?.cnt ?? 0),
        totalTransactions: Number(txRes.rows[0]?.cnt ?? 0),
        totalVolumeUsd: Number(txRes.rows[0]?.usd_cents ?? 0) / 100,
        totalVolumeZig: Number(txRes.rows[0]?.zig_cents ?? 0) / 100,
        activeReservations: Number(resRes.rows[0]?.cnt ?? 0),
        auditLogCount: Number(auditRes.rows[0]?.cnt ?? 0),
        databasePath: this.location,
        meta: ctrlRes.rows[0]?.meta ?? DEFAULT_META()
      };
    });
  }

  async claimIdempotency(key: string, owner: string, hash: string, now: number, ttlMs: number): Promise<ClaimIdempotencyResult> {
    await this.ensureReady();
    return this.transaction('BEGIN', async client => {
      const initial = { owner, hash, expiresAt: now + ttlMs };
      const inserted = await client.query(
        `INSERT INTO hot_ledger.idempotency (key, expires_at, data)
         VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (key) DO NOTHING
         RETURNING key`,
        [key, initial.expiresAt, JSON.stringify(initial)]
      );
      if (inserted.rows.length > 0) return { kind: 'claimed' as const };

      const existing = await client.query(
        'SELECT data, expires_at FROM hot_ledger.idempotency WHERE key = $1 FOR UPDATE',
        [key]
      );
      if (existing.rows.length === 0) {
        const reclaimed = await client.query(
          `INSERT INTO hot_ledger.idempotency (key, expires_at, data)
           VALUES ($1, $2, $3::jsonb)
           ON CONFLICT (key) DO NOTHING RETURNING key`,
          [key, initial.expiresAt, JSON.stringify(initial)]
        );
        if (!reclaimed.rows.length) return { kind: 'conflict' as const, reason: 'pending' as const };
        return { kind: 'claimed' as const };
      }
      const record = existing.rows[0].data;
      const expiresAt = Number(existing.rows[0].expires_at ?? record.expiresAt ?? 0);
      if (record.owner !== owner || record.hash !== hash) {
        return { kind: 'conflict' as const, reason: 'mismatch' as const };
      }
      if (record.response && expiresAt >= now) {
        return { kind: 'replay' as const, response: { ...record.response, idempotent: true } };
      }
      return { kind: 'conflict' as const, reason: record.response ? ('expired' as const) : ('pending' as const) };
    });
  }

  async lookupIdempotency(key: string): Promise<IdempotencyRecord | undefined> {
    if (!this.checkouts) return (await this.readClaims([key]))[0];
    if (this.claims.backlog >= 512) throw new LedgerCheckoutError();
    return this.claims.enqueue(key);
  }

  private async readClaims(keys: string[]): Promise<(IdempotencyRecord | undefined)[]> {
    await this.ensureReady();
    const { rows } = await this.withClient(client => this.hotQuery(client, 'lookup_claims',
      'SELECT key, data FROM hot_ledger.idempotency WHERE key = ANY($1::text[])', [keys]));
    const byKey = new Map(rows.map(row => [row.key, row.data]));
    return keys.map(key => structuredClone(byKey.get(key)));
  }

  async hasIdempotencyKey(key: string): Promise<boolean> {
    await this.ensureReady();
    return this.withClient(async client => {
      const { rows } = await client.query('SELECT 1 FROM hot_ledger.idempotency WHERE key = $1 LIMIT 1', [key]);
      return rows.length > 0;
    });
  }

  async releaseIdempotency(key: string): Promise<void> {
    await this.ensureReady();
    await this.transaction('BEGIN', async client => {
      await client.query(
        `DELETE FROM hot_ledger.idempotency
         WHERE key = $1 AND (data->>'response') IS NULL`,
        [key]
      );
    });
  }

  // Only a direct, confirmed wallet delivery uses this statement. The row
  // locks bind the pending order to its original claim before inserting the
  // receipt. A collision aborts the entire statement. There is no redispatch.
  private async deliverWallet(key: string, owner: string, hash: string, expiresAt: number,
    response: Record<string, any>, tx: DbTransaction, orderId: string, reason?: string) {
    const record = normalizeLedgerTransaction(tx);
    const change = { status: 'DELIVERED', updatedAt: new Date().toISOString(), statusReason: reason };
    const result = await this.withClient(client => this.hotQuery(client, 'wallet_delivery',
      `WITH eligible AS MATERIALIZED (
         SELECT p.order_id FROM hot_ledger.payment_orders p
         JOIN hot_ledger.idempotency i ON i.key = $1
         WHERE p.order_id = $2 AND p.user_id = $3 AND p.agent_reference = $4
           AND p.status = 'FULFILLMENT_PENDING' AND p.wallet_debited AND NOT p.wallet_refunded
           AND p.amount_cents = $5 AND p.currency = $6 AND p.payment_method = 'Wallet'
           AND p.product_id = $10 AND p.target = $22
           AND i.data->>'owner' = $3 AND i.data->>'hash' = $7 AND NOT (i.data ? 'response')
         FOR UPDATE OF p, i
       ), receipt AS (
         INSERT INTO hot_ledger.transactions
         (id, user_id, reference, agent_reference, product_id, timestamp, amount_cents, currency,
          account_type_id, status, vat_rate, vat_cents, pin, pin_serial, data)
         SELECT $8, $3, $9, $4, $10, $11, $5, $6, $12, 'SUCCESS', $13, $14, $15, $16, $17::jsonb
         FROM eligible RETURNING agent_reference
       ), delivered AS (
         UPDATE hot_ledger.payment_orders p
         SET status = 'DELIVERED', updated_at = $18, data = p.data || $19::jsonb
         FROM receipt WHERE p.order_id = $2 AND p.agent_reference = receipt.agent_reference
         RETURNING p.order_id
       )
       UPDATE hot_ledger.idempotency SET expires_at = $20, data = $21::jsonb
       FROM delivered WHERE key = $1 RETURNING key`,
      [key, orderId, owner, record.agentReference, Money.minorUnits(record.amount), record.currency,
        hash, record.id, record.reference, record.productId, record.timestamp, record.accountTypeId,
        record.vatRate, Money.minorUnits(record.vatAmount), record.pin ?? null, record.pinSerial ?? null,
        JSON.stringify(record), change.updatedAt, JSON.stringify(change), expiresAt,
        JSON.stringify({ owner, hash, expiresAt, response }), record.target]));
    if (result.rows.length === 1) return response;
    return resolveDeliveryRace(this, orderId, key, owner, hash);
  }

  async commitIdempotency(
    key: string,
    owner: string,
    hash: string,
    expiresAt: number,
    response: Record<string, any>,
    sideEffects?: IdempotentSideEffects
  ): Promise<Record<string, any>> {
    await this.ensureReady();
    const delivery = walletDelivery(key, owner, sideEffects);
    if (delivery) {
      const { tx, update } = delivery;
      return this.deliverWallet(key, owner, hash, expiresAt, response, tx, update.orderId, update.statusReason);
    }
    return this.transaction('BEGIN', async client => {
      if (sideEffects?.providerClaim) {
        const locked = await client.query(
          'SELECT * FROM hot_ledger.provider_events WHERE event_key = $1 FOR UPDATE',
          [sideEffects.providerClaim.eventKey]
        );
        const event = locked.rows[0] && this.hydrateProviderEventRow(locked.rows[0]);
        if (!event) throw new Error('Missing payment claim.');
        requireActiveClaim(event, sideEffects.providerClaim.claimId, new Date().toISOString());
      }
      if (sideEffects?.balanceAdjustment) {
        const { userId, currency, delta, accountTypeId } = sideEffects.balanceAdjustment;
        const adjusted = await this.adjustStockAccountSql(client, userId, currency, delta, accountTypeId, {
          entryId: 'JRN-IDM-' + key,
          entryType: delta > 0 ? 'DEPOSIT' : 'MANUAL_ADJUSTMENT',
          reference: key
        });
        if (!adjusted.ok) {
          throw new Error(adjusted.reason === 'not_found' ? 'Account not found.' : 'Insufficient account balance.');
        }
      }
      if (sideEffects?.transaction) {
        await this.upsertTxSql(client, sideEffects.transaction);
      }
      if (sideEffects?.reservation) {
        await this.upsertReservationSql(client, sideEffects.reservation);
      }
      if (sideEffects?.reservationStatus) {
        await client.query(
          `UPDATE hot_ledger.reservations
           SET status = $2,
               data = jsonb_set(data, '{status}', to_jsonb($2::text))
           WHERE reference = $1`,
          [sideEffects.reservationStatus.reference, sideEffects.reservationStatus.status]
        );
      }
      if (sideEffects?.paymentOrder) {
        await this.upsertPaymentOrderSql(client, sideEffects.paymentOrder);
      }
      if (sideEffects?.orderStatusUpdate) {
        const update = sideEffects.orderStatusUpdate;
        const rowRes = await client.query(
          'SELECT data FROM hot_ledger.payment_orders WHERE order_id = $1 FOR UPDATE',
          [update.orderId]
        );
        if (rowRes.rows.length > 0) {
          const order = {
            ...(rowRes.rows[0].data as DbPaymentOrder),
            status: update.status,
            updatedAt: new Date().toISOString(),
            ...(update.statusReason !== undefined ? { statusReason: update.statusReason } : {}),
            ...(update.walletDebited !== undefined ? { walletDebited: update.walletDebited } : {}),
            ...(update.walletRefunded !== undefined ? { walletRefunded: update.walletRefunded } : {})
          };
          await this.upsertPaymentOrderSql(client, order);
        }
      }
      if (sideEffects?.refundOrder) {
        await this.refundOrderSql(
          client,
          sideEffects.refundOrder.orderId,
          sideEffects.refundOrder.reason,
          sideEffects.refundOrder.exceptionId ?? `EXC-REF-${sideEffects.refundOrder.orderId}`,
          'REFUND_ISSUED'
        );
      }
      await client.query(
        `INSERT INTO hot_ledger.idempotency (key, expires_at, data)
         VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (key) DO UPDATE SET expires_at = EXCLUDED.expires_at, data = EXCLUDED.data`,
        [key, expiresAt, JSON.stringify({ owner, hash, expiresAt, response })]
      );
      return response;
    });
  }

  async reconcilePendingTransaction(
    agentReference: string,
    applyResolution: (current: DbTransaction) => DbTransaction,
    options?: { completionKey?: string; fallbackKey?: string }
  ): Promise<DbTransaction | undefined> {
    await this.ensureReady();
    return this.transaction('BEGIN', async client => {
      const { rows } = await client.query(
        'SELECT data FROM hot_ledger.transactions WHERE agent_reference = $1 FOR UPDATE',
        [agentReference]
      );
      if (rows.length === 0) return undefined;
      const current = rows[0].data as DbTransaction;
      if (current.status !== 'PENDING') return current;

      const resolved = await this.upsertTxSql(client, applyResolution(current));
      if (options?.completionKey && resolved.status === 'SUCCESS') {
        await client.query(
          `UPDATE hot_ledger.reservations
           SET status = 'COMPLETED',
               data = jsonb_set(data, '{status}', '"COMPLETED"'::jsonb)
           WHERE reference = $1`,
          [agentReference]
        );
      }

      const idempKey = options?.completionKey || options?.fallbackKey;
      if (idempKey) {
        const idempRes = await client.query(
          'SELECT data, expires_at FROM hot_ledger.idempotency WHERE key = $1 FOR UPDATE',
          [idempKey]
        );
        if (idempRes.rows.length > 0) {
          const existing = idempRes.rows[0].data ?? {};
          const prevResp = existing.response ?? {};
          const envelope = 'reservation' in prevResp ? 'reservation' : 'recharge';
          existing.response = { ...prevResp, success: resolved.status !== 'FAILED', [envelope]: resolved };
          await client.query('UPDATE hot_ledger.idempotency SET data = $2::jsonb WHERE key = $1', [
            idempKey,
            JSON.stringify(existing)
          ]);
        }
      }
      return resolved;
    });
  }

  async issueOrGetFiscalInvoice(params: {
    userId: string;
    canReconcile: boolean;
    reference: string;
    receiptNumber?: string;
    buildInvoice: (tx: DbTransaction, counter: number) => FiscalInvoiceResult;
    buildDirectInvoice?: (counter: number) => { receiptKey: string; invoice: FiscalInvoiceResult };
  }): Promise<IssueFiscalResult> {
    await this.ensureReady();
    return this.transaction('BEGIN', async client => {
      const txRes = await client.query(
        `SELECT data FROM (
           (SELECT data, timestamp FROM hot_ledger.transactions WHERE agent_reference = $1 LIMIT 1)
           UNION ALL
           (SELECT data, timestamp FROM hot_ledger.transactions WHERE reference = $1 ORDER BY timestamp DESC LIMIT 1)
           UNION ALL
           (SELECT data, timestamp FROM hot_ledger.transactions WHERE id = $1 LIMIT 1)
         ) matched
         ORDER BY timestamp DESC
         LIMIT 1`,
        [params.reference]
      );
      let tx = txRes.rows[0]?.data as DbTransaction | undefined;
      if (!tx && params.receiptNumber) {
        const byRec = await client.query(
          `SELECT data FROM hot_ledger.transactions WHERE data->>'receiptNumber' = $1 ORDER BY timestamp DESC LIMIT 1`,
          [params.receiptNumber]
        );
        tx = byRec.rows[0]?.data as DbTransaction | undefined;
      }

      if (tx) {
        if (!params.canReconcile && tx.userId !== params.userId) return { status: 'forbidden' as const };
        const key = 'receipt:' + (tx.receiptNumber || tx.agentReference);
        const existing = await client.query(
          'SELECT data FROM hot_ledger.fiscal_invoices WHERE receipt_number = $1 FOR UPDATE',
          [key]
        );
        if (existing.rows.length > 0) {
          if (existing.rows[0].data.owner !== params.userId && !params.canReconcile) return { status: 'conflict' as const };
          return { status: 'ok' as const, invoice: existing.rows[0].data.invoice as FiscalInvoiceResult };
        }
        const seqRes = await client.query(`SELECT nextval('hot_ledger.fiscal_invoice_seq')::bigint AS seq`);
        const invoice = params.buildInvoice(tx, Number(seqRes.rows[0].seq));
        await client.query(
          `INSERT INTO hot_ledger.fiscal_invoices (receipt_number, data)
           VALUES ($1, $2::jsonb)
           ON CONFLICT (receipt_number) DO NOTHING`,
          [key, JSON.stringify({ owner: tx.userId ?? params.userId, invoice })]
        );
        return { status: 'ok' as const, invoice };
      }

      if (!params.buildDirectInvoice) return { status: 'not_found' as const };
      if (params.receiptNumber) {
        const directKey = 'receipt:' + params.receiptNumber;
        const existing = await client.query(
          'SELECT data FROM hot_ledger.fiscal_invoices WHERE receipt_number = $1 FOR UPDATE',
          [directKey]
        );
        if (existing.rows.length > 0) {
          if (existing.rows[0].data.owner !== params.userId) return { status: 'conflict' as const };
          return { status: 'ok' as const, invoice: existing.rows[0].data.invoice as FiscalInvoiceResult };
        }
      }
      const seqRes = await client.query(`SELECT nextval('hot_ledger.fiscal_invoice_seq')::bigint AS seq`);
      const { receiptKey, invoice } = params.buildDirectInvoice(Number(seqRes.rows[0].seq));
      await client.query(
        `INSERT INTO hot_ledger.fiscal_invoices (receipt_number, data)
         VALUES ($1, $2::jsonb)
         ON CONFLICT (receipt_number) DO NOTHING`,
        [receiptKey, JSON.stringify({ owner: params.userId, invoice })]
      );
      return { status: 'ok' as const, invoice };
    });
  }

  async getFiscalInvoice(receiptNumber: string): Promise<{ owner: string; invoice: FiscalInvoiceResult } | undefined> {
    await this.ensureReady();
    return this.withClient(async client => {
      const { rows } = await client.query('SELECT data FROM hot_ledger.fiscal_invoices WHERE receipt_number = $1', [receiptNumber]);
      return rows[0]?.data;
    });
  }

  // Only signed-in GETs share this path. Quotas are still committed in
  // PostgreSQL before admission. The user and balances come from the same
  // statement snapshot. Lock bucket keys in a common order on all instances.
  private async admitReads(items: ReadAdmission[]): Promise<RateLimitCheckResult[]> {
    await this.ensureReady();
    const first = items[0];
    // One arrival is the common case at low load. Avoid JSON encoding,
    // recordset expansion, sorting and joining the same input twice.
    const { rows } = await this.withClient(client => items.length === 1
      ? this.hotQuery(client, 'admit_one',
        `WITH charged AS (
           INSERT INTO hot_ledger.rate_limit_buckets AS b (bucket_key, count, window_end)
           VALUES ($1, 1, $2)
           ON CONFLICT (bucket_key) DO UPDATE SET
             count = CASE WHEN b.window_end <= $3 THEN 1 ELSE b.count + 1 END,
             window_end = CASE WHEN b.window_end <= $3 THEN EXCLUDED.window_end ELSE b.window_end END
           RETURNING bucket_key, count, window_end
         )
         SELECT c.*, u.data,
            (SELECT json_object_agg(sa.account_type_id, sa.balance_cents)
             FROM hot_ledger.stock_accounts sa WHERE sa.user_id = u.id) AS balances
         FROM charged c LEFT JOIN hot_ledger.users u ON u.id = $4`,
        [first.bucket, first.now + first.windowMs, first.now, first.subject])
      : this.hotQuery(client, 'admit_group',
      `WITH incoming AS MATERIALIZED (
         SELECT * FROM jsonb_to_recordset($1::jsonb)
           AS i(bucket text, subject text, deadline bigint)
       ), charged AS (
         INSERT INTO hot_ledger.rate_limit_buckets AS b (bucket_key, count, window_end)
         SELECT bucket, 1, deadline FROM incoming ORDER BY bucket COLLATE "C"
         ON CONFLICT (bucket_key) DO UPDATE SET
           count = CASE WHEN b.window_end <= EXCLUDED.window_end - $2::bigint
             THEN 1 ELSE b.count + 1 END,
           window_end = CASE WHEN b.window_end <= EXCLUDED.window_end - $2::bigint
             THEN EXCLUDED.window_end ELSE b.window_end END
         RETURNING bucket_key, count, window_end
       )
       SELECT c.*, u.data,
          (SELECT json_object_agg(sa.account_type_id, sa.balance_cents)
           FROM hot_ledger.stock_accounts sa WHERE sa.user_id = u.id) AS balances
       FROM charged c JOIN incoming i ON i.bucket = c.bucket_key
       LEFT JOIN hot_ledger.users u ON u.id = i.subject`,
      [JSON.stringify(items.map(({ bucket, subject, now, windowMs }) =>
        ({ bucket, subject, deadline: now + windowMs }))), items[0].windowMs]
    ));
    const byKey = new Map(rows.map(row => [row.bucket_key, row]));
    return items.map(item => {
      const row = byKey.get(item.bucket);
      if (!row || (row.data && row.data.id !== item.subject)) throw new Error('Invalid admission result');
      const count = Number(row.count);
      return { count, allowed: count <= item.limit,
        retryAfterSeconds: Math.max(1, Math.ceil((Number(row.window_end) - item.now) / 1000)),
        sessionUser: row.data ? hydrateUserRow(row) : null };
    });
  }

  // Signed POSTs still consume each applicable quota before routing. Each row
  // has its own deadline. Duplicate keys use separate statements and all
  // gateways acquire overlapping buckets in the same order.
  private async chargeUsers(items: UserCharge[]): Promise<RateLimitCheckResult[]> {
    if (items.length === 1) {
      const { bucket, now, limit } = items[0];
      const { count, windowEnd } = await this.chargeBucket(bucket, now, 60_000, 1);
      return [{ count, allowed: count <= limit, retryAfterSeconds: Math.max(1, Math.ceil((windowEnd - now) / 1000)) }];
    }
    const { rows } = await this.withClient(client => this.hotQuery(client, 'user_charges',
      `INSERT INTO hot_ledger.rate_limit_buckets AS b (bucket_key, count, window_end)
       SELECT bucket, 1, deadline FROM jsonb_to_recordset($1::jsonb) AS i(bucket text, deadline bigint)
       ORDER BY bucket COLLATE "C"
       ON CONFLICT (bucket_key) DO UPDATE SET
         count = CASE WHEN b.window_end <= EXCLUDED.window_end - 60000 THEN 1 ELSE b.count + 1 END,
         window_end = CASE WHEN b.window_end <= EXCLUDED.window_end - 60000
           THEN EXCLUDED.window_end ELSE b.window_end END
       RETURNING bucket_key, count, window_end`,
      [JSON.stringify(items.map(({ bucket, now }) => ({ bucket, deadline: now + 60_000 })))]));
    const byKey = new Map(rows.map(row => [row.bucket_key, row]));
    return items.map(({ bucket, limit, now }) => {
      const row = byKey.get(bucket);
      const count = Number(row?.count);
      const end = Number(row?.window_end);
      if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(end)) {
        throw new Error('Invalid shared quota result');
      }
      return { count, allowed: count <= limit, retryAfterSeconds: Math.max(1, Math.ceil((end - now) / 1000)) };
    });
  }

  async consumeRateLimit(bucketKey: string, limit: number, windowMs: number, now: number, readUserId?: string): Promise<RateLimitCheckResult> {
    if (this.closed) throw new Error('Ledger is closing');
    if (readUserId && windowMs === 60_000 && bucketKey === 'global:user:' + readUserId) {
      if (this.admissions.backlog >= 512 || this.audits.backlog >= 512) {
        this.rejectedReads++;
        throw new Error('Ledger read backlog full');
      }
      return this.admissions.enqueue({ bucket: bucketKey, subject: readUserId, limit, now, windowMs });
    }
    await this.ensureReady();
    if (this.checkouts && !readUserId && windowMs === 60_000 &&
        (bucketKey.startsWith('global:user:') || bucketKey.startsWith('recharge:user:'))) {
      if (this.userCharges.backlog >= 512) throw new Error('Ledger quota backlog full');
      return this.userCharges.enqueue({ bucket: bucketKey, now, limit });
    }
    // Only combine IP charges with exactly the same cutoff and deadline.
    // A request that crosses a window boundary always gets its own charge.
    if (this.prepared && windowMs === 60_000 &&
        (bucketKey.startsWith('login:ip:') || bucketKey.startsWith('global:ip:'))) {
      const id = now + ':' + bucketKey;
      let group = this.ipCharges.get(id);
      if (!group) {
        const result = new Promise<void>(resolve => setImmediate(resolve)).then(() => {
          this.ipCharges.delete(id);
          return this.chargeBucket(bucketKey, now, windowMs, group!.size);
        });
        group = { size: 0, result };
        this.ipCharges.set(id, group);
      }
      const index = ++group.size;
      const { count: last, windowEnd } = await group.result;
      const count = last - group.size + index;
      return { count, allowed: count <= limit, retryAfterSeconds: Math.max(1, Math.ceil((windowEnd - now) / 1000)) };
    }
    const { count, windowEnd } = await this.chargeBucket(bucketKey, now, windowMs, 1);
    return { count, allowed: count <= limit, retryAfterSeconds: Math.max(1, Math.ceil((windowEnd - now) / 1000)) };
  }

  private async chargeBucket(bucketKey: string, now: number, windowMs: number, size: number) {
    const { rows } = await this.withClient(client =>
      this.hotQuery(client, 'charge_bucket',
        `INSERT INTO hot_ledger.rate_limit_buckets (bucket_key, count, window_end)
         VALUES ($1, $4, $2)
         ON CONFLICT (bucket_key) DO UPDATE SET
           count = CASE
             WHEN hot_ledger.rate_limit_buckets.window_end <= $3 THEN EXCLUDED.count
             ELSE hot_ledger.rate_limit_buckets.count + EXCLUDED.count
           END,
           window_end = CASE
             WHEN hot_ledger.rate_limit_buckets.window_end <= $3 THEN $2
             ELSE hot_ledger.rate_limit_buckets.window_end
           END
         RETURNING count, window_end`,
        [bucketKey, now + windowMs, now, size]
      )
    );
    const count = Number(rows[0]?.count);
    const windowEnd = Number(rows[0]?.window_end);
    if (!Number.isSafeInteger(count) || count < size || !Number.isSafeInteger(windowEnd)) {
      throw new Error('Invalid shared quota result');
    }
    return { count, windowEnd };
  }

  private async upsertPaymentOrderSql(client: SqlClient, order: DbPaymentOrder): Promise<DbPaymentOrder> {
    await this.writePaymentOrderSql(client, order, false);
    return order;
  }

  private async writePaymentOrderSql(client: SqlClient, order: DbPaymentOrder, insertOnly: boolean) {
    const amountCents = Money.minorUnits(order.amount);
    return client.query(
      `INSERT INTO hot_ledger.payment_orders
       (order_id, agent_reference, user_id, purpose, payment_method, product_id, target, amount_cents, currency, account_type_id, status, provider_reference, recharge_reference, wallet_debited, wallet_refunded, created_at, updated_at, expires_at, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19::jsonb)
       ` + (insertOnly ? 'ON CONFLICT DO NOTHING RETURNING order_id' : `ON CONFLICT (order_id) DO UPDATE SET
         status = EXCLUDED.status,
         provider_reference = COALESCE(EXCLUDED.provider_reference, hot_ledger.payment_orders.provider_reference),
         recharge_reference = COALESCE(EXCLUDED.recharge_reference, hot_ledger.payment_orders.recharge_reference),
         wallet_debited = EXCLUDED.wallet_debited OR hot_ledger.payment_orders.wallet_debited,
         wallet_refunded = EXCLUDED.wallet_refunded OR hot_ledger.payment_orders.wallet_refunded,
         updated_at = EXCLUDED.updated_at,
         data = EXCLUDED.data`),
      [
        order.orderId,
        order.agentReference,
        order.userId ?? null,
        order.purpose,
        order.paymentMethod,
        order.productId ?? null,
        order.target ?? null,
        amountCents,
        order.currency,
        order.accountTypeId,
        order.status,
        order.providerReference ?? null,
        order.rechargeReference ?? null,
        order.walletDebited,
        order.walletRefunded,
        order.createdAt,
        order.updatedAt,
        order.expiresAt ?? null,
        JSON.stringify(order)
      ]
    );
  }

  async recordSandboxCollection(order: DbPaymentOrder): Promise<'created' | 'duplicate' | 'paused'> {
    await this.ensureReady();
    return this.transaction('BEGIN', async client => {
      const controls = await client.query(
        'SELECT purchases_paused FROM hot_ledger.system_controls WHERE singleton_id = 1 FOR SHARE'
      );
      if (!controls.rows[0] || controls.rows[0].purchases_paused) return 'paused' as const;
      const inserted = await this.writePaymentOrderSql(client, order, true);
      if (!inserted.rows.length) return 'duplicate' as const;
      if (order.status === 'DELIVERED') {
        if (!order.userId || !(await this.adjustStockAccountSql(client, order.userId, order.currency,
          order.amount, order.accountTypeId, {
            entryId: 'JRN-SBX-' + order.orderId,
            entryType: 'SANDBOX_DEPOSIT',
            orderId: order.orderId,
            reference: order.agentReference,
            createdAt: order.updatedAt
          })).ok) throw new Error('Sandbox deposit rejected');
      }
      return 'created' as const;
    });
  }

  async upsertPaymentOrder(order: DbPaymentOrder): Promise<DbPaymentOrder> {
    await this.ensureReady();
    return this.transaction('BEGIN', client => this.upsertPaymentOrderSql(client, order));
  }

  async getPaymentOrder(idOrRef: string): Promise<DbPaymentOrder | undefined> {
    await this.ensureReady();
    return this.withClient(async client => {
      const { rows } = await client.query(
        `SELECT data FROM hot_ledger.payment_orders
         WHERE order_id = $1 OR agent_reference = $1 OR recharge_reference = $1 OR provider_reference = $1
         ORDER BY updated_at DESC
         LIMIT 1`,
        [idOrRef]
      );
      return rows[0]?.data as DbPaymentOrder | undefined;
    });
  }

  async listPendingOrders(limit = 100, offset = 0): Promise<DbPaymentOrder[]> {
    await this.ensureReady();
    const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 500));
    const safeOffset = Math.max(0, Math.trunc(offset));
    return this.withClient(async client => {
      const { rows } = await client.query(
        `SELECT data FROM hot_ledger.payment_orders
         WHERE status IN ('INITIATED', 'COLLECTION_PENDING', 'COLLECTION_CONFIRMED', 'WALLET_DEBITED', 'FULFILLMENT_PENDING')
         ORDER BY created_at ASC, order_id ASC
         LIMIT $1 OFFSET $2`,
        [safeLimit, safeOffset]
      );
      return rows.map(row => row.data as DbPaymentOrder);
    });
  }

  async debitWalletAndCreateOrder(params: {
    claim?: WalletClaim;
    pilot?: PilotPolicy;
    order: DbPaymentOrder;
    checkNotPaused?: boolean;
  }): Promise<AtomicWalletOrderResult> {
    await this.ensureReady();
    return this.transaction('BEGIN', async client => {
      const checkPause = Boolean(params.checkNotPaused || params.pilot);
      const guard = await this.hotQuery(client, params.pilot ? 'pilot_guard' : 'wallet_guard',
        `WITH controls AS MATERIALIZED (
           SELECT purchases_paused, pause_reason FROM hot_ledger.system_controls
           WHERE singleton_id = 1 AND $3::boolean ${params.pilot ? 'FOR UPDATE' : 'FOR SHARE'}
         ), checks AS MATERIALIZED (
           SELECT (SELECT purchases_paused FROM controls) AS paused,
                (SELECT pause_reason FROM controls) AS reason,
                EXISTS (SELECT 1 FROM hot_ledger.transactions WHERE agent_reference = $2)
                OR EXISTS (SELECT 1 FROM hot_ledger.payment_orders WHERE order_id = $1 OR agent_reference = $2)
                AS duplicate
         )
         SELECT checks.*, stock.account_type_id, stock.balance_cents
         FROM checks LEFT JOIN LATERAL (
           SELECT account_type_id, balance_cents FROM hot_ledger.stock_accounts
           WHERE user_id = $4 AND NOT checks.duplicate AND checks.paused IS NOT TRUE
           ORDER BY account_type_id FOR UPDATE
         ) stock ON true`,
        // Pilot spending still requires a new snapshot under the exclusive
        // control lock. Only regular purchases lock stock in this statement.
        [params.order.orderId, params.order.agentReference, checkPause, params.pilot ? null : params.order.userId]);
      const row = guard.rows[0];
      if (params.pilot && row.paused == null) return { kind: 'pilot_blocked' as const };
      if (row.paused) return { kind: 'paused' as const, pauseReason: row.reason ?? null };
      if (row.duplicate) return { kind: 'duplicate_reference' as const };

      if (!params.order.userId) return { kind: 'not_found' as const };
      if (params.pilot) {
        // The singleton is locked before this query, so concurrent workers see
        // each prior reservation before admitting the next debit.
        const usage = await client.query(
          `SELECT
             (SELECT meta->>'pilotRelease' FROM hot_ledger.ledger_control WHERE singleton) AS release_id,
             EXISTS (SELECT 1 FROM hot_ledger.recovery_exceptions WHERE NOT resolved) AS review,
             COALESCE(sum(amount_cents), 0) AS total,
             COALESCE(sum(amount_cents) FILTER (WHERE user_id = $1), 0) AS personal
           FROM hot_ledger.payment_orders
           WHERE wallet_debited AND currency = $2 AND (created_at >= $3 OR data->>'pilotApproval' = $4)`,
          [params.order.userId, params.pilot.currency, params.pilot.startsAt, params.pilot.approvalRef]
        );
        const row = usage.rows[0];
        if (row.review || !withinBudget(params.pilot, params.order, row.release_id, Number(row.total), Number(row.personal))) {
          return { kind: 'pilot_blocked' as const };
        }
      }
      const adjusted = await this.planStockChange(
        client,
        params.order.userId,
        params.order.currency,
        -params.order.amount,
        params.order.accountTypeId,
        params.pilot ? undefined : guard.rows.filter(r => r.account_type_id != null)
      );
      if (!adjusted.ok) return { kind: adjusted.reason };

      const persistedOrder: DbPaymentOrder = {
        ...params.order,
        ...(params.pilot ? { pilotApproval: params.pilot.approvalRef, pilotRelease: params.pilot.releaseId,
          fundingRef: params.pilot.fundingRef } : {}),
        status: 'WALLET_DEBITED',
        walletDebited: true,
        walletRefunded: false
      };
      // The locked balance, order, journal entry and optional new claim share
      // a single statement. No ON CONFLICT overwrite. Check all row counts
      // before COMMIT so any suppressed insert also rolls back the debit.
      const claim = params.claim;
      const debitCents = Money.minorUnits(persistedOrder.amount);
      const debitEntry: DbLedgerEntry = {
        entryId: `JRN-DEB-${persistedOrder.orderId}`,
        userId: persistedOrder.userId!,
        accountTypeId: adjusted.targetAccountType,
        currency: persistedOrder.currency,
        entryType: 'RECHARGE_DEBIT',
        deltaCents: -debitCents,
        balanceAfterCents: adjusted.nextCents,
        orderId: persistedOrder.orderId,
        reference: persistedOrder.agentReference,
        createdAt: persistedOrder.createdAt
      };
      const result = await this.hotQuery(client, 'place_order', this.writeStock + `, placed AS (
          INSERT INTO hot_ledger.payment_orders
          (order_id, agent_reference, user_id, purpose, payment_method, product_id, target,
           amount_cents, currency, account_type_id, status, provider_reference, recharge_reference,
           wallet_debited, wallet_refunded, created_at, updated_at, expires_at, data)
          SELECT $5, $6, id, $7, $8, $9, $10, $11, $12, $2, 'WALLET_DEBITED', $13, $14,
                 true, false, $15, $16, $17, $18::jsonb FROM mirrored RETURNING order_id
        ), claimed AS (
          INSERT INTO hot_ledger.idempotency (key, expires_at, data)
          SELECT $19::text, $20, $21::jsonb FROM placed WHERE $19::text IS NOT NULL RETURNING key
        ), journaled AS (
          INSERT INTO hot_ledger.ledger_entries
          (entry_id, user_id, account_type_id, currency, entry_type, delta_cents, balance_after_cents, order_id, reference, created_at, data)
          SELECT $22, $1, $2, $12, 'RECHARGE_DEBIT', -$11::bigint, $3, $5, $6, $15, $23::jsonb
          FROM placed RETURNING entry_id
        )
        SELECT order_id, (SELECT key FROM claimed) AS claim_key, (SELECT entry_id FROM journaled) AS journal_entry_id FROM placed`,
        [...adjusted.values, persistedOrder.orderId, persistedOrder.agentReference,
          persistedOrder.purpose, persistedOrder.paymentMethod, persistedOrder.productId ?? null,
          persistedOrder.target ?? null, debitCents, persistedOrder.currency,
          persistedOrder.providerReference ?? null, persistedOrder.rechargeReference ?? null,
          persistedOrder.createdAt, persistedOrder.updatedAt, persistedOrder.expiresAt ?? null,
          JSON.stringify(persistedOrder), claim?.key ?? null, claim?.expiresAt ?? null,
          claim ? JSON.stringify({ owner: claim.owner, hash: claim.hash, expiresAt: claim.expiresAt }) : null,
          debitEntry.entryId, JSON.stringify(debitEntry)]);
      if (result.rows[0]?.order_id !== persistedOrder.orderId ||
          result.rows[0].claim_key !== (claim?.key ?? null) ||
          result.rows[0].journal_entry_id !== debitEntry.entryId) {
        throw new Error('Incomplete wallet order commit');
      }
      return { kind: 'created' as const, order: persistedOrder, balance: adjusted.balance };
    }).catch(error => {
      if (error?.code === '23505' && params.claim) return { kind: 'duplicate_reference' as const };
      throw error;
    });
  }

  async transitionOrderToDispatching(orderId: string, nowIso = new Date().toISOString(), pilot?: PilotPolicy): Promise<boolean> {
    await this.ensureReady();
    const arm = async (client: SqlClient) => {
      if (pilot) {
        const ctrl = await client.query(
          'SELECT purchases_paused FROM hot_ledger.system_controls WHERE singleton_id = 1 FOR SHARE'
        );
        const release = await client.query(`SELECT meta->>'pilotRelease' AS id FROM hot_ledger.ledger_control WHERE singleton`);
        if (ctrl.rows[0]?.purchases_paused !== false || release.rows[0]?.id !== pilot.releaseId || !inPilotWindow(pilot)) return false;
      }
      const res = await this.hotQuery(client, 'arm_wallet',
        `UPDATE hot_ledger.payment_orders
         SET status = 'FULFILLMENT_PENDING',
             updated_at = $2::timestamptz,
             data = jsonb_set(jsonb_set(data, '{status}', '"FULFILLMENT_PENDING"'::jsonb), '{updatedAt}', to_jsonb($2::text))
         WHERE order_id = $1 AND status = 'WALLET_DEBITED'
         RETURNING order_id`,
        [orderId, nowIso]
      );
      return res.rows.length > 0;
    };
    // The conditional UPDATE commits before dispatch. The pilot also needs
    // the pause lock and release check to be part of the same transaction.
    return pilot ? this.transaction('BEGIN', arm) : this.withClient(arm);
  }

  private hydrateProviderEventRow(row: any): DbProviderEvent {
    const data = (row.data ?? {}) as DbProviderEvent;
    return {
      ...data,
      status: (row.status ?? data.status ?? 'PROCESSED') as ProviderEventStatus,
      attemptCount: row.attempt_count !== undefined && row.attempt_count !== null ? Number(row.attempt_count) : data.attemptCount,
      leaseOwner: row.lease_owner ?? data.leaseOwner ?? undefined,
      leaseExpiresAt: row.lease_expires_at ? new Date(row.lease_expires_at).toISOString() : data.leaseExpiresAt,
      processedAt: row.processed_at ? new Date(row.processed_at).toISOString() : data.processedAt,
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : data.updatedAt,
      lastError: row.last_error ?? data.lastError ?? undefined,
      userId: row.user_id ?? data.userId ?? undefined,
      amount: row.amount_cents !== undefined && row.amount_cents !== null ? Number(row.amount_cents) / 100 : data.amount,
      currency: (row.currency ?? data.currency ?? undefined) as 'USD' | 'ZiG' | undefined,
      purpose: (row.purpose ?? data.purpose ?? undefined) as DbProviderEvent['purpose'],
      reservationReference: row.reservation_reference ?? data.reservationReference ?? undefined
    };
  }

  async recordProviderEvent(event: DbProviderEvent): Promise<{ duplicate: boolean }> {
    await this.ensureReady();
    const initial: DbProviderEvent = {
      ...event,
      status: event.status ?? 'RECEIVED',
      attemptCount: event.attemptCount ?? 1,
      updatedAt: event.updatedAt ?? event.receivedAt
    };
    return this.transaction('BEGIN', async client => {
      const res = await client.query(
        `INSERT INTO hot_ledger.provider_events
         (event_key, provider, provider_reference, order_id, received_at, outcome, status, attempt_count, updated_at, user_id, amount_cents, currency, purpose, reservation_reference, data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb)
         ON CONFLICT (event_key) DO NOTHING
         RETURNING event_key`,
        [
          initial.eventKey,
          initial.provider,
          initial.providerReference,
          initial.orderId ?? null,
          initial.receivedAt,
          initial.outcome,
          initial.status,
          initial.attemptCount,
          initial.updatedAt,
          initial.userId ?? null,
          initial.amount !== undefined ? Money.minorUnits(initial.amount) : null,
          initial.currency ?? null,
          initial.purpose ?? null,
          initial.reservationReference ?? null,
          JSON.stringify(initial)
        ]
      );
      return { duplicate: res.rows.length === 0 };
    });
  }

  async claimProviderEvent(
    event: DbProviderEvent,
    leaseOwner: string,
    leaseMs: number,
    nowIso: string
  ): Promise<ClaimProviderEventResult> {
    await this.ensureReady();
    const nowMs = Date.parse(nowIso);
    const leaseExpiresAt = new Date(nowMs + leaseMs).toISOString();
    return this.transaction('BEGIN', async client => {
      const initial: DbProviderEvent = {
        ...event,
        status: 'PROCESSING',
        attemptCount: 1,
        leaseOwner,
        leaseExpiresAt,
        updatedAt: nowIso
      };
      const inserted = await client.query(
        `INSERT INTO hot_ledger.provider_events
         (event_key, provider, provider_reference, order_id, received_at, outcome, status, attempt_count, lease_owner, lease_expires_at, updated_at, user_id, amount_cents, currency, purpose, reservation_reference, data)
         VALUES ($1, $2, $3, $4, $5, $6, 'PROCESSING', 1, $7, $8::timestamptz, $9::timestamptz, $10, $11, $12, $13, $14, $15::jsonb)
         ON CONFLICT (event_key) DO NOTHING
         RETURNING *`,
        [
          initial.eventKey,
          initial.provider,
          initial.providerReference,
          initial.orderId ?? null,
          initial.receivedAt,
          initial.outcome,
          leaseOwner,
          leaseExpiresAt,
          nowIso,
          initial.userId ?? null,
          initial.amount !== undefined ? Money.minorUnits(initial.amount) : null,
          initial.currency ?? null,
          initial.purpose ?? null,
          initial.reservationReference ?? null,
          JSON.stringify(initial)
        ]
      );
      if (inserted.rows.length > 0) {
        return { kind: 'claimed' as const, event: this.hydrateProviderEventRow(inserted.rows[0]) };
      }

      const existingRes = await client.query(
        'SELECT * FROM hot_ledger.provider_events WHERE event_key = $1 FOR UPDATE',
        [event.eventKey]
      );
      if (existingRes.rows.length === 0) {
        throw new Error(`Provider event ${event.eventKey} vanished during claim.`);
      }
      const existing = this.hydrateProviderEventRow(existingRes.rows[0]);
      const status = existing.status ?? 'PROCESSED';
      const reason = identityConflict(existing, event);
      if (status === 'PROCESSED' || status === 'MANUAL_REVIEW' || status === 'FAILED') {
        const snapshot = existing;
        if (reason) return { kind: 'conflict' as const, event: snapshot, reason };
        return status === 'PROCESSED'
          ? { kind: 'already_processed' as const, event: snapshot }
          : { kind: 'terminal_rejected' as const, event: snapshot };
      }
      if (reason) {
        const nextData: DbProviderEvent = {
          ...existing,
          status: 'MANUAL_REVIEW',
          leaseOwner: undefined,
          leaseExpiresAt: undefined,
          updatedAt: nowIso,
          lastError: reason
        };
        await client.query(
          `UPDATE hot_ledger.provider_events
           SET status = 'MANUAL_REVIEW',
               lease_owner = NULL,
               lease_expires_at = NULL,
               updated_at = $2::timestamptz,
               last_error = $3,
               data = $4::jsonb
           WHERE event_key = $1`,
          [event.eventKey, nowIso, reason, JSON.stringify(nextData)]
        );
        return { kind: 'conflict' as const, event: nextData, reason };
      }
      if (status === 'PROCESSING' && existing.leaseExpiresAt && Date.parse(existing.leaseExpiresAt) > nowMs) {
        return { kind: 'in_progress' as const, event: existing };
      }

      const claimed: DbProviderEvent = {
        ...existing,

        status: 'PROCESSING',
        attemptCount: (existing.attemptCount ?? 0) + 1,
        leaseOwner,
        leaseExpiresAt,
        updatedAt: nowIso
      };
      await client.query(
        `UPDATE hot_ledger.provider_events
         SET order_id = $2,
             reservation_reference = $3,
             user_id = $4,
             amount_cents = $5,
             currency = $6,
             purpose = $7,
             status = 'PROCESSING',
             attempt_count = $8,
             lease_owner = $9,
             lease_expires_at = $10::timestamptz,
             updated_at = $11::timestamptz,
             data = $12::jsonb
         WHERE event_key = $1`,
        [
          event.eventKey,
          claimed.orderId ?? null,
          claimed.reservationReference ?? null,
          claimed.userId ?? null,
          claimed.amount !== undefined ? Money.minorUnits(claimed.amount) : null,
          claimed.currency ?? null,
          claimed.purpose ?? null,
          claimed.attemptCount,
          leaseOwner,
          leaseExpiresAt,
          nowIso,
          JSON.stringify(claimed)
        ]
      );
      return { kind: 'claimed' as const, event: claimed };
    });
  }

  async markProviderEventStatus(
    eventKey: string,
    status: ProviderEventStatus,
    options: {
      claimId: string;
      nowIso?: string;
      lastError?: string | null;
      userId?: string;
      orderId?: string;
      reservationReference?: string;
      purpose?: DbProviderEvent['purpose'];
      amount?: number;
      currency?: 'USD' | 'ZiG';
    }
  ): Promise<DbProviderEvent | undefined> {
    await this.ensureReady();
    const nowIso = options?.nowIso ?? new Date().toISOString();
    return this.transaction('BEGIN', async client => {
      const existingRes = await client.query(
        'SELECT * FROM hot_ledger.provider_events WHERE event_key = $1 FOR UPDATE',
        [eventKey]
      );
      if (existingRes.rows.length === 0) return undefined;
      const existing = this.hydrateProviderEventRow(existingRes.rows[0]);
      requireActiveClaim(existing, options.claimId, nowIso);
      const next: DbProviderEvent = {
        ...existing,
        status,
        updatedAt: nowIso,
        processedAt: status === 'PROCESSED' ? nowIso : existing.processedAt,
        leaseOwner: status === 'PROCESSING' ? existing.leaseOwner : undefined,
        leaseExpiresAt: status === 'PROCESSING' ? existing.leaseExpiresAt : undefined,
        lastError: options?.lastError === null ? undefined : (options?.lastError ?? existing.lastError),
        userId: options?.userId ?? existing.userId,
        orderId: options?.orderId ?? existing.orderId,
        reservationReference: options?.reservationReference ?? existing.reservationReference,
        purpose: options?.purpose ?? existing.purpose,
        amount: options?.amount ?? existing.amount,
        currency: options?.currency ?? existing.currency
      };
      await client.query(
        `UPDATE hot_ledger.provider_events
         SET status = $2,
             updated_at = $3::timestamptz,
             processed_at = $4::timestamptz,
             lease_owner = $5,
             lease_expires_at = $6::timestamptz,
             last_error = $7,
             user_id = $8,
             order_id = $9,
             reservation_reference = $10,
             purpose = $11,
             amount_cents = $12,
             currency = $13,
             data = $14::jsonb
         WHERE event_key = $1`,
        [
          eventKey,
          status,
          nowIso,
          next.processedAt ?? null,
          next.leaseOwner ?? null,
          next.leaseExpiresAt ?? null,
          next.lastError ?? null,
          next.userId ?? null,
          next.orderId ?? null,
          next.reservationReference ?? null,
          next.purpose ?? null,
          next.amount !== undefined ? Money.minorUnits(next.amount) : null,
          next.currency ?? null,
          JSON.stringify(next)
        ]
      );
      return next;
    });
  }

  async completeProviderEventWithEffects(params: {
    claimId: string;
    eventKey: string;
    nowIso: string;
    userId?: string;
    orderId?: string;
    reservationReference?: string;
    purpose?: DbProviderEvent['purpose'];
    amount?: number;
    currency?: 'USD' | 'ZiG';
    balanceAdjustment?: { userId: string; currency: 'USD' | 'ZiG'; delta: number; accountTypeId: 1 | 2 | 3 | 4 };
    orderStatusUpdate?: IdempotentSideEffects['orderStatusUpdate'];
    recoveryException?: DbRecoveryException;
    idempotencyCommit?: { key: string; owner: string; hash: string; expiresAt: number; response: Record<string, any> };
  }): Promise<{ applied: boolean; alreadyProcessed: boolean }> {
    await this.ensureReady();
    return this.transaction('BEGIN', async client => {
      const existingRes = await client.query(
        'SELECT * FROM hot_ledger.provider_events WHERE event_key = $1 FOR UPDATE',
        [params.eventKey]
      );
      if (existingRes.rows.length === 0) {
        throw new Error(`Provider event ${params.eventKey} not found.`);
      }
      const existing = this.hydrateProviderEventRow(existingRes.rows[0]);
      requireActiveClaim(existing, params.claimId, params.nowIso);
      const update = params.orderStatusUpdate;
      if (update) {
        const locked = await client.query(
          'SELECT data FROM hot_ledger.payment_orders WHERE order_id = $1 FOR UPDATE', [update.orderId]
        );
        const order = locked.rows[0]?.data as DbPaymentOrder | undefined;
        checkSettlementOrder(order, update.orderId, existing, params.userId);
        requireActiveClaim(existing, params.claimId, params.nowIso);
        await this.upsertPaymentOrderSql(client, {
          ...order,
          status: update.status,
          updatedAt: params.nowIso,
          ...(update.statusReason !== undefined ? { statusReason: update.statusReason } : {}),
          ...(update.walletDebited !== undefined ? { walletDebited: update.walletDebited } : {}),
          ...(update.walletRefunded !== undefined ? { walletRefunded: update.walletRefunded } : {})
        });
      }
      if (params.balanceAdjustment) {
        const { userId, currency, delta, accountTypeId } = params.balanceAdjustment;
        const adjusted = await this.adjustStockAccountSql(client, userId, currency, delta, accountTypeId, {
          entryId: 'JRN-EVT-' + params.eventKey,
          entryType: params.purpose === 'late_expiry_refund' ? 'LATE_EXPIRY_CREDIT' : 'DEPOSIT',
          orderId: params.orderId,
          reference: params.eventKey,
          createdAt: params.nowIso
        });
        if (!adjusted.ok) {
          throw new Error(adjusted.reason === 'not_found' ? 'Account not found for provider event balance credit.' : 'Insufficient account balance.');
        }
      }
      if (params.recoveryException) {
        const exc = params.recoveryException;
        await client.query(
          `INSERT INTO hot_ledger.recovery_exceptions (id, order_id, agent_reference, user_id, category, amount_cents, currency, resolved, created_at, data)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
           ON CONFLICT (id) DO NOTHING`,
          [
            exc.id,
            exc.orderId ?? null,
            exc.agentReference ?? null,
            exc.userId ?? null,
            exc.category,
            Money.minorUnits(exc.amount),
            exc.currency,
            exc.resolved,
            exc.createdAt,
            JSON.stringify(exc)
          ]
        );
      }
      if (params.idempotencyCommit) {
        const ic = params.idempotencyCommit;
        await client.query(
          `INSERT INTO hot_ledger.idempotency (key, expires_at, data)
           VALUES ($1, $2, $3::jsonb)
           ON CONFLICT (key) DO UPDATE SET expires_at = EXCLUDED.expires_at, data = EXCLUDED.data`,
          [ic.key, ic.expiresAt, JSON.stringify({ owner: ic.owner, hash: ic.hash, expiresAt: ic.expiresAt, response: ic.response })]
        );
      }

      const next: DbProviderEvent = {
        ...existing,
        status: 'PROCESSED',
        processedAt: params.nowIso,
        updatedAt: params.nowIso,
        leaseOwner: undefined,
        leaseExpiresAt: undefined,
        lastError: undefined,
        userId: params.userId ?? existing.userId,
        orderId: params.orderId ?? existing.orderId,
        reservationReference: params.reservationReference ?? existing.reservationReference,
        purpose: params.purpose ?? existing.purpose,
        amount: params.amount ?? existing.amount,
        currency: params.currency ?? existing.currency
      };
      await client.query(
        `UPDATE hot_ledger.provider_events
         SET status = 'PROCESSED',
             processed_at = $2::timestamptz,
             updated_at = $2::timestamptz,
             lease_owner = NULL,
             lease_expires_at = NULL,
             last_error = NULL,
             user_id = $3,
             order_id = $4,
             reservation_reference = $5,
             purpose = $6,
             amount_cents = $7,
             currency = $8,
             data = $9::jsonb
         WHERE event_key = $1`,
        [
          params.eventKey,
          params.nowIso,
          next.userId ?? null,
          next.orderId ?? null,
          next.reservationReference ?? null,
          next.purpose ?? null,
          next.amount !== undefined ? Money.minorUnits(next.amount) : null,
          next.currency ?? null,
          JSON.stringify(next)
        ]
      );
      return { applied: true, alreadyProcessed: false };
    });
  }

  async listRecoverableProviderEvents(nowIso: string, limit = 100, offset = 0): Promise<DbProviderEvent[]> {
    await this.ensureReady();
    const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 500));
    const safeOffset = Math.max(0, Math.trunc(offset));
    return this.withClient(async client => {
      const { rows } = await client.query(
        `SELECT * FROM hot_ledger.provider_events
         WHERE status IN ('RECEIVED', 'RETRY_PENDING')
            OR (status = 'PROCESSING' AND (lease_expires_at IS NULL OR lease_expires_at <= $1::timestamptz))
         ORDER BY updated_at ASC, received_at ASC, event_key ASC
         LIMIT $2 OFFSET $3`,
        [nowIso, safeLimit, safeOffset]
      );
      return rows.map(row => this.hydrateProviderEventRow(row));
    });
  }

  async listProviderEventsByReference(provider: DbProviderEvent['provider'], providerReference: string): Promise<DbProviderEvent[]> {
    await this.ensureReady();
    return this.withClient(async client => {
      const { rows } = await client.query(
        'SELECT * FROM hot_ledger.provider_events WHERE provider = $1 AND provider_reference = $2 ORDER BY received_at ASC',
        [provider, providerReference]
      );
      return rows.map(row => this.hydrateProviderEventRow(row));
    });
  }

  private async insertRecoveryException(client: SqlClient, entry: DbRecoveryException) {
    await client.query(
      `INSERT INTO hot_ledger.recovery_exceptions (id, order_id, agent_reference, user_id, category, amount_cents, currency, resolved, created_at, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [
        entry.id,
        entry.orderId ?? null,
        entry.agentReference ?? null,
        entry.userId ?? null,
        entry.category,
        Money.minorUnits(entry.amount),
        entry.currency,
        entry.resolved,
        entry.createdAt,
        JSON.stringify(entry)
      ]
    );
  }

  async recordRecoveryException(entry: DbRecoveryException): Promise<void> {
    await this.ensureReady();
    await this.transaction('BEGIN', client => this.insertRecoveryException(client, entry));
  }

  async reviewQueue(): Promise<ReviewQueue> {
    await this.ensureReady();
    return this.withClient(async client => {
      const receipts = await client.query(
        `SELECT * FROM hot_ledger.provider_events WHERE ${unreviewedReceipt} ORDER BY received_at, event_key LIMIT 100`
      );
      const exceptions = await client.query(
        'SELECT data FROM hot_ledger.recovery_exceptions WHERE NOT resolved ORDER BY created_at, id LIMIT 100'
      );
      const orders = await client.query(
        `SELECT count(*) AS count FROM hot_ledger.payment_orders
         WHERE status IN ('INITIATED','COLLECTION_PENDING','COLLECTION_CONFIRMED','WALLET_DEBITED','FULFILLMENT_PENDING','EXCEPTION')`
      );
      return { receipts: receipts.rows.map(r => receiptForReview(this.hydrateProviderEventRow(r))),
        exceptions: exceptions.rows.map(r => r.data), outstandingOrders: Number(orders.rows[0].count) };
    });
  }

  async reviewCase(input: ReviewInput): Promise<boolean> {
    await this.ensureReady();
    return this.transaction('BEGIN', async client => {
      const receipt = input.kind === 'receipt';
      const result = await client.query(receipt
        ? `SELECT data FROM hot_ledger.provider_events WHERE event_key = $1 AND ${unreviewedReceipt} FOR UPDATE`
        : 'SELECT data FROM hot_ledger.recovery_exceptions WHERE id = $1 AND NOT resolved FOR UPDATE', [input.id]);
      if (!result.rows.length) return false;
      const review = nextReview(result.rows[0].data.review, input);
      if (!review) return false;
      if (receipt) {
        await client.query(
          `UPDATE hot_ledger.provider_events SET data = jsonb_set(data, '{review}', $2::jsonb) WHERE event_key = $1`,
          [input.id, JSON.stringify(review)]
        );
      } else {
        const resolved = Boolean(review.evidenceRef);
        await client.query(
          'UPDATE hot_ledger.recovery_exceptions SET data = data || $2::jsonb, resolved = $3 WHERE id = $1',
          [input.id, JSON.stringify({ review, resolved }), resolved]
        );
      }
      return true;
    });
  }

  async listRecoveryExceptions(limit = 100): Promise<DbRecoveryException[]> {
    await this.ensureReady();
    const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 500));
    return this.withClient(async client => {
      const { rows } = await client.query(
        'SELECT data FROM hot_ledger.recovery_exceptions ORDER BY created_at DESC LIMIT $1',
        [safeLimit]
      );
      return rows.map(row => row.data as DbRecoveryException);
    });
  }

  async expireStaleReservations(nowIso: string): Promise<number> {
    await this.ensureReady();
    // One atomic statement, including when the callback finds nothing due.
    const result = await this.withClient(client => this.hotQuery(client, 'expire_reservations',
      `WITH expired AS (
         UPDATE hot_ledger.reservations
         SET status = 'EXPIRED', data = jsonb_set(data, '{status}', '"EXPIRED"'::jsonb)
         WHERE status = 'RESERVED' AND expires_at <= $1::text::timestamptz
         RETURNING reference
       ), linked AS (
         UPDATE hot_ledger.payment_orders AS p
         SET status = 'EXPIRED', updated_at = $1::text::timestamptz,
             data = p.data || jsonb_build_object('status', 'EXPIRED', 'updatedAt', $1::text)
         FROM expired
         WHERE p.recharge_reference = expired.reference
           AND p.status IN ('INITIATED', 'COLLECTION_PENDING')
       )
       SELECT count(*)::int AS total FROM expired`, [nowIso]));
    return result.rows[0].total;
  }

  private async refundOrderSql(
    client: SqlClient,
    orderId: string,
    reason: string,
    exceptionId: string,
    category: RecoveryCategory = 'REFUND_ISSUED',
    now = new Date().toISOString()
  ): Promise<{ refunded: boolean; alreadyRefunded: boolean }> {
    const orderRes = await client.query(
      'SELECT data FROM hot_ledger.payment_orders WHERE order_id = $1 FOR UPDATE',
      [orderId]
    );
    if (orderRes.rows.length === 0) return { refunded: false, alreadyRefunded: false };
    const order = orderRes.rows[0].data as DbPaymentOrder;
    if (order.walletRefunded) return { refunded: false, alreadyRefunded: true };
    if (!order.walletDebited || !order.userId) return { refunded: false, alreadyRefunded: false };

    const adjusted = await this.adjustStockAccountSql(client, order.userId, order.currency, order.amount, order.accountTypeId, {
      entryId: 'JRN-REF-' + order.orderId,
      entryType: 'ORDER_REFUND',
      orderId: order.orderId,
      reference: order.agentReference,
      createdAt: now
    });
    if (!adjusted.ok) return { refunded: false, alreadyRefunded: false };

    const updatedOrder: DbPaymentOrder = {
      ...order,
      walletRefunded: true,
      status: 'REFUNDED',
      statusReason: reason,
      updatedAt: now
    };
    await this.upsertPaymentOrderSql(client, updatedOrder);

    const exc: DbRecoveryException = {
      id: exceptionId,
      orderId: order.orderId,
      agentReference: order.agentReference,
      userId: order.userId,
      category,
      amount: order.amount,
      currency: order.currency,
      resolved: true,
      createdAt: now,
      detail: reason
    };
    await client.query(
      `INSERT INTO hot_ledger.recovery_exceptions (id, order_id, agent_reference, user_id, category, amount_cents, currency, resolved, created_at, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [exc.id, exc.orderId, exc.agentReference, exc.userId, exc.category, Money.minorUnits(exc.amount), exc.currency, true, exc.createdAt, JSON.stringify(exc)]
    );
    return { refunded: true, alreadyRefunded: false };
  }

  async refundOrderToWallet(
    orderId: string,
    reason: string,
    exceptionId = `EXC-REF-${orderId}`
  ): Promise<{ refunded: boolean; alreadyRefunded: boolean }> {
    await this.ensureReady();
    return this.transaction('BEGIN', client => this.refundOrderSql(client, orderId, reason, exceptionId, 'REFUND_ISSUED'));
  }

  async finalizeOrderRecovery(params: {
    orderId: string;
    agentReference: string;
    outcome: 'SUCCESS' | 'FAILED' | 'PRE_DISPATCH_REFUND';
    nowIso: string;
    transaction?: DbTransaction;
    reason?: string;
    idempotencyKey?: string;
    idempotencyOwner?: string;
    idempotencyResponse?: Record<string, any>;
    refundExceptionCategory?: RecoveryCategory;
  }): Promise<{ settled: boolean; refunded: boolean; alreadyFinalized: boolean }> {
    await this.ensureReady();
    return this.transaction('BEGIN', async client => {
      const orderRes = await client.query(
        'SELECT data FROM hot_ledger.payment_orders WHERE order_id = $1 FOR UPDATE',
        [params.orderId]
      );
      if (orderRes.rows.length === 0) return { settled: false, refunded: false, alreadyFinalized: false };
      const order = orderRes.rows[0].data as DbPaymentOrder;
      if (order.status === 'DELIVERED' || order.status === 'REFUNDED') {
        const review = conflictingOutcome(order, params.outcome, params.nowIso);
        if (review) await this.insertRecoveryException(client, review);
        return { settled: false, refunded: false, alreadyFinalized: true };
      }

      if (params.outcome === 'PRE_DISPATCH_REFUND') {
        if (order.status !== 'WALLET_DEBITED' || order.walletRefunded) {
          return { settled: false, refunded: false, alreadyFinalized: order.walletRefunded };
        }
        if (params.transaction) await this.upsertTxSql(client, params.transaction);
        const refund = await this.refundOrderSql(
          client,
          order.orderId,
          params.reason || 'Pre-dispatch crash recovery refund before carrier submission.',
          `EXC-REF-${order.orderId}`,
          params.refundExceptionCategory ?? 'REFUND_ISSUED',
          params.nowIso
        );
        if (params.idempotencyKey && params.idempotencyResponse) {
          const expiresAt = Date.parse(params.nowIso) + 24 * 60 * 60_000;
          await client.query(
            `INSERT INTO hot_ledger.idempotency (key, expires_at, data)
             VALUES ($1, $2, $3::jsonb)
             ON CONFLICT (key) DO UPDATE SET
               data = jsonb_set(hot_ledger.idempotency.data, '{response}', $4::jsonb)`,
            [
              params.idempotencyKey,
              expiresAt,
              JSON.stringify({
                owner: params.idempotencyOwner ?? order.userId ?? '',
                hash: '',
                expiresAt,
                response: params.idempotencyResponse
              }),
              JSON.stringify(params.idempotencyResponse)
            ]
          );
        }
        return { settled: false, refunded: refund.refunded, alreadyFinalized: false };
      }

      let settled = false;
      let refunded = false;
      if (params.transaction) await this.upsertTxSql(client, params.transaction);

      if (params.outcome === 'SUCCESS') {
        await this.upsertPaymentOrderSql(client, {
          ...order,
          status: 'DELIVERED',
          updatedAt: params.nowIso,
          statusReason: params.reason ?? order.statusReason
        });
        settled = true;
      } else if (order.walletDebited && !order.walletRefunded) {
        const res = await this.refundOrderSql(
          client,
          order.orderId,
          params.reason || 'Refunded automatically after confirmed upstream failure.',
          `EXC-REF-${order.orderId}`,
          params.refundExceptionCategory ?? 'REFUND_ISSUED',
          params.nowIso
        );
        refunded = res.refunded;
      } else {
        await this.upsertPaymentOrderSql(client, {
          ...order,
          status: 'FAILED',
          updatedAt: params.nowIso,
          statusReason: params.reason ?? order.statusReason
        });
      }

      if (params.idempotencyKey) {
        if (params.idempotencyResponse) {
          const expiresAt = Date.parse(params.nowIso) + 24 * 60 * 60_000;
          await client.query(
            `INSERT INTO hot_ledger.idempotency (key, expires_at, data)
             VALUES ($1, $2, $3::jsonb)
             ON CONFLICT (key) DO UPDATE SET
               data = jsonb_set(hot_ledger.idempotency.data, '{response}', $4::jsonb)`,
            [
              params.idempotencyKey,
              expiresAt,
              JSON.stringify({
                owner: params.idempotencyOwner ?? order.userId ?? '',
                hash: '',
                expiresAt,
                response: params.idempotencyResponse
              }),
              JSON.stringify(params.idempotencyResponse)
            ]
          );
        } else if (params.transaction) {
          const idempRes = await client.query(
            'SELECT data FROM hot_ledger.idempotency WHERE key = $1 FOR UPDATE',
            [params.idempotencyKey]
          );
          if (idempRes.rows.length > 0) {
            const existing = idempRes.rows[0].data ?? {};
            const prevResp = existing.response ?? {};
            const envelope = 'reservation' in prevResp ? 'reservation' : 'recharge';
            existing.response = { ...prevResp, success: params.transaction.status !== 'FAILED', [envelope]: params.transaction };
            await client.query('UPDATE hot_ledger.idempotency SET data = $2::jsonb WHERE key = $1', [
              params.idempotencyKey,
              JSON.stringify(existing)
            ]);
          }
        }
      }

      return { settled, refunded, alreadyFinalized: false };
    });
  }

  async read<T>(project: (state: LedgerState) => T): Promise<T> {
    await this.ensureReady();
    return this.transaction('BEGIN', async client => project(await this.load(client, false)));
  }

  async mutate<T>(change: (state: LedgerState) => T): Promise<T> {
    await this.ensureReady();
    return this.transaction('BEGIN ISOLATION LEVEL SERIALIZABLE', async client => {
      const before = await this.load(client, true);
      const next = structuredClone(before);
      const result = change(next);
      await this.writeChanges(client, before, next);
      return result;
    });
  }

  private async load(client: SqlClient, lock: boolean): Promise<LedgerState> {
    this.fullLoadCount++;
    const suffix = lock ? ' FOR UPDATE' : '';
    const control = await client.query('SELECT meta FROM hot_ledger.ledger_control LIMIT 1' + suffix);
    const meta = control.rows[0]?.meta ?? DEFAULT_META();
    const users = (
      await client.query('SELECT data, pin_hash, pin_salt, pin_iterations FROM hot_ledger.users' + suffix)
    ).rows.map(r => ({
      ...(r.data as DbUser),
      pinHash: r.pin_hash ?? r.data?.pinHash,
      salt: r.pin_salt ?? r.data?.salt,
      pinIterations: r.pin_iterations != null ? Number(r.pin_iterations) : r.data?.pinIterations
    }));
    const transactions = (
      await client.query('SELECT data FROM hot_ledger.transactions ORDER BY timestamp DESC' + suffix)
    ).rows.map(r => r.data);
    const reservations = (await client.query('SELECT data FROM hot_ledger.reservations' + suffix)).rows.map(r => r.data);
    const auditLogs = (
      await client.query('SELECT data FROM hot_ledger.audit_logs ORDER BY timestamp DESC' + suffix)
    ).rows.map(r => r.data);
    const attempts = Object.fromEntries(
      (await client.query('SELECT attempt_key, failed_attempts, expires_at FROM hot_ledger.login_attempts' + suffix)).rows.map(r => [
        r.attempt_key,
        { count: Number(r.failed_attempts), expiresAt: Number(r.expires_at) }
      ])
    );
    const idempotency = Object.fromEntries(
      (await client.query('SELECT key, data FROM hot_ledger.idempotency' + suffix)).rows.map(r => [r.key, r.data])
    );
    const fiscalInvoices = Object.fromEntries(
      (await client.query('SELECT receipt_number, data FROM hot_ledger.fiscal_invoices' + suffix)).rows.map(r => [
        r.receipt_number,
        r.data
      ])
    );
    return { users, transactions, reservations, auditLogs, attempts, idempotency, fiscalInvoices, meta };
  }

  private async writeChanges(client: SqlClient, before: LedgerState, next: LedgerState): Promise<void> {
    next.meta.lastUpdated = new Date().toISOString();
    if (JSON.stringify(before.meta) !== JSON.stringify(next.meta)) {
      await client.query('UPDATE hot_ledger.ledger_control SET meta = $1::jsonb', [JSON.stringify(next.meta)]);
    }
    const beforeUsers = new Map(before.users.map(u => [u.id, u]));
    for (const user of next.users) {
      if (!beforeUsers.has(user.id)) await this.insertUserSql(client, user);
    }
    const beforeTx = new Map(before.transactions.map(t => [t.agentReference, t]));
    for (const tx of next.transactions) {
      if (JSON.stringify(beforeTx.get(tx.agentReference)) !== JSON.stringify(tx)) await this.upsertTxSql(client, tx);
    }
    const beforeRes = new Map(before.reservations.map(r => [r.reference, r]));
    for (const r of next.reservations) {
      if (JSON.stringify(beforeRes.get(r.reference)) !== JSON.stringify(r)) await this.upsertReservationSql(client, r);
    }
    const seenAudit = new Set(before.auditLogs.map(a => a.id));
    for (const log of next.auditLogs) {
      if (!seenAudit.has(log.id)) await this.insertAuditSql(client, log);
    }
  }

  async getSystemControls(): Promise<SystemControls> {
    if (!this.checkouts) return this.readControls();
    if (this.controls.backlog >= 512) throw new LedgerCheckoutError();
    return this.controls.enqueue();
  }

  private async readControls(): Promise<SystemControls> {
    await this.ensureReady();
    return this.withClient(async client => {
      const { rows } = await this.hotQuery(client, 'controls',
        `SELECT purchases_paused, pause_reason, updated_at, updated_by,
          (SELECT meta->>'pilotRelease' FROM hot_ledger.ledger_control WHERE singleton) AS release_id
         FROM hot_ledger.system_controls WHERE singleton_id = 1`, []
      );
      if (rows.length === 0) {
        return { purchasesPaused: false, pauseReason: null, updatedAt: new Date().toISOString(), updatedBy: 'system' };
      }
      const row = rows[0];
      return {
        pilotRelease: row.release_id ?? undefined,
        purchasesPaused: Boolean(row.purchases_paused),
        pauseReason: row.pause_reason ? String(row.pause_reason) : null,
        updatedAt: new Date(row.updated_at).toISOString(),
        updatedBy: row.updated_by ? String(row.updated_by) : null
      };
    });
  }

  async setSystemControls(input: {
    pilotRelease?: string;
    purchasesPaused: boolean;
    pauseReason?: string | null;
    updatedBy?: string | null;
  }): Promise<SystemControls> {
    await this.ensureReady();
    return this.transaction('BEGIN', async client => {
      await client.query('SELECT singleton_id FROM hot_ledger.system_controls WHERE singleton_id = 1 FOR UPDATE');
      const now = new Date().toISOString();
      const release = input.purchasesPaused ? null : input.pilotRelease ?? null;
      await client.query(
        `UPDATE hot_ledger.ledger_control SET meta =
           CASE WHEN $1::text IS NULL THEN meta - 'pilotRelease'
                ELSE jsonb_set(meta, '{pilotRelease}', to_jsonb($1::text)) END
         WHERE singleton`, [release]
      );
      const { rows } = await client.query(
        `INSERT INTO hot_ledger.system_controls (singleton_id, purchases_paused, pause_reason, updated_at, updated_by)
         VALUES (1, $1, $2, $3::timestamptz, $4)
         ON CONFLICT (singleton_id) DO UPDATE SET
           purchases_paused = EXCLUDED.purchases_paused,
           pause_reason = EXCLUDED.pause_reason,
           updated_at = EXCLUDED.updated_at,
           updated_by = EXCLUDED.updated_by
         RETURNING purchases_paused, pause_reason, updated_at, updated_by`,
        [input.purchasesPaused, input.pauseReason ?? null, now, input.updatedBy ?? null]
      );
      await this.insertAuditSql(client, {
        id: 'AUD-CTRL-' + randomUUID(),
        timestamp: now,
        endpoint: '/api/v3/admin/controls/purchases',
        method: input.purchasesPaused ? 'PAUSE' : 'RESUME',
        statusCode: 200,
        durationMs: 0
      });
      const row = rows[0];
      return {
        pilotRelease: release ?? undefined,
        purchasesPaused: Boolean(row.purchases_paused),
        pauseReason: row.pause_reason ? String(row.pause_reason) : null,
        updatedAt: new Date(row.updated_at).toISOString(),
        updatedBy: row.updated_by ? String(row.updated_by) : null
      };
    });
  }

  async getOperationalMetrics(nowIso = new Date().toISOString()): Promise<OperationalMetrics> {
    await this.ensureReady();
    const staleCutoff = new Date(Date.parse(nowIso) - 5 * 60_000).toISOString();
    return this.withClient(async client => {
      const ctrlRes = await client.query(
        'SELECT purchases_paused, pause_reason FROM hot_ledger.system_controls WHERE singleton_id = 1'
      );
      const txRes = await client.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending_cnt,
           COUNT(*) FILTER (WHERE status = 'PENDING' AND timestamp <= $1::timestamptz)::int AS stale_cnt
         FROM hot_ledger.transactions WHERE status = 'PENDING'`,
        [staleCutoff]
      );
      const resRes = await client.query(
        `SELECT COUNT(*)::int AS active_res_cnt FROM hot_ledger.reservations WHERE status = 'RESERVED'`
      );
      const excRes = await client.query(
        `SELECT COUNT(*)::int AS unresolved_exc_cnt FROM hot_ledger.recovery_exceptions WHERE resolved = false`
      );
      const evtRes = await client.query(
        `SELECT
           COUNT(*) FILTER (WHERE status IN ('RECEIVED', 'PROCESSING', 'RETRY_PENDING'))::int AS pending_evt_cnt,
           COUNT(*) FILTER (WHERE status = 'MANUAL_REVIEW')::int AS manual_evt_cnt
         FROM hot_ledger.provider_events WHERE status IN ('RECEIVED','PROCESSING','RETRY_PENDING','MANUAL_REVIEW')`
      );

      const purchasesPaused = Boolean(ctrlRes.rows[0]?.purchases_paused ?? false);
      const pauseReason = ctrlRes.rows[0]?.pause_reason ? String(ctrlRes.rows[0].pause_reason) : null;
      const pendingTransactions = Number(txRes.rows[0]?.pending_cnt ?? 0);
      const stalePendingOver5m = Number(txRes.rows[0]?.stale_cnt ?? 0);
      const activeReservations = Number(resRes.rows[0]?.active_res_cnt ?? 0);
      const unresolvedRecoveryExceptions = Number(excRes.rows[0]?.unresolved_exc_cnt ?? 0);
      const pendingProviderEvents = Number(evtRes.rows[0]?.pending_evt_cnt ?? 0);
      const manualReviewProviderEvents = Number(evtRes.rows[0]?.manual_evt_cnt ?? 0);

      const alerts: OperationalAlert[] = [];
      if (this.auditFailures) {
        alerts.push({ code: 'AUDIT_WRITE_FAILURE', severity: 'CRITICAL',
          message: `${this.auditFailures} audit write(s) failed on this instance since startup. Reconcile request logs.` });
      }
      if (this.rejectedReads || this.audits.backlog >= 512) {
        alerts.push({ code: 'LEDGER_READ_PRESSURE', severity: 'WARN',
          message: `${this.rejectedReads} signed-in read(s) shed on this instance since startup. Review database latency.` });
      }
      if (purchasesPaused) {
        alerts.push({
          code: 'PURCHASES_PAUSED',
          severity: 'WARN',
          message: pauseReason || 'New purchases are paused while reconciliation continues.'
        });
      }
      if (manualReviewProviderEvents > 0) {
        alerts.push({
          code: 'MANUAL_REVIEW_PROVIDER_EVENTS',
          severity: 'CRITICAL',
          message: `${manualReviewProviderEvents} provider callback event(s) require manual review.`
        });
      }
      if (pendingProviderEvents > 0) {
        alerts.push({
          code: 'UNRESOLVED_PROVIDER_EVENTS',
          severity: 'WARN',
          message: `${pendingProviderEvents} provider callback event(s) are pending recovery completion.`
        });
      }
      if (unresolvedRecoveryExceptions > 0) {
        alerts.push({
          code: 'UNRESOLVED_RECOVERY_EXCEPTIONS',
          severity: 'CRITICAL',
          message: `${unresolvedRecoveryExceptions} unresolved payment recovery exception(s) require inspection.`
        });
      }
      if (stalePendingOver5m > 0) {
        alerts.push({
          code: 'STALE_PENDING_TRANSACTIONS',
          severity: 'WARN',
          message: `${stalePendingOver5m} transaction(s) have remained PENDING for over 5 minutes.`
        });
      }

      return {
        purchasesPaused,
        pauseReason,
        pendingTransactions,
        stalePendingOver5m,
        activeReservations,
        unresolvedRecoveryExceptions,
        pendingProviderEvents,
        manualReviewProviderEvents,
        instanceQueues: {
          waitingReads: this.admissions.backlog, waitingAudits: this.audits.backlog,
          rejectedReads: this.rejectedReads, auditRetries: this.auditRetries, auditFailures: this.auditFailures
        },
        alerts
      };
    });
  }

  async getLedgerEntries(userId: string, limit = 100): Promise<DbLedgerEntry[]> {
    await this.ensureReady();
    const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 1_000));
    return this.withClient(async client => {
      const { rows } = await client.query(
        'SELECT data FROM hot_ledger.ledger_entries WHERE user_id = $1 ORDER BY created_at DESC, entry_id DESC LIMIT $2',
        [userId, safeLimit]
      );
      return rows.map(row => row.data as DbLedgerEntry);
    });
  }

  async verifyLedgerJournal(): Promise<LedgerJournalAudit> {
    await this.ensureReady();
    return this.withClient(async client => {
      const summary = await client.query(
        `WITH journal AS (
           SELECT user_id, account_type_id, currency, SUM(delta_cents)::bigint AS sum_cents, COUNT(*)::bigint AS cnt
           FROM hot_ledger.ledger_entries
           GROUP BY user_id, account_type_id, currency
         ),
         paired AS (
           SELECT
             COALESCE(sa.user_id, j.user_id) AS user_id,
             COALESCE(sa.account_type_id, j.account_type_id) AS account_type_id,
             COALESCE(sa.currency, j.currency) AS currency,
             COALESCE(sa.balance_cents, -1)::bigint AS stock_cents,
             COALESCE(j.sum_cents, 0)::bigint AS journal_cents
           FROM hot_ledger.stock_accounts sa
           FULL OUTER JOIN journal j
             ON sa.user_id = j.user_id AND sa.account_type_id = j.account_type_id AND sa.currency = j.currency
         )
         SELECT
           (SELECT COUNT(*)::int FROM paired) AS accounts_checked,
           (SELECT COUNT(*)::int FROM hot_ledger.ledger_entries) AS journal_entries,
           (SELECT COALESCE(json_agg(p ORDER BY user_id, account_type_id), '[]'::json)
            FROM (SELECT * FROM paired WHERE stock_cents <> journal_cents LIMIT 100) p) AS discrepancies,
           (SELECT COUNT(*)::int FROM paired WHERE stock_cents <> journal_cents) AS discrepancy_count`
      );
      const row = summary.rows[0];
      const raw: Array<Record<string, unknown>> = row?.discrepancies ?? [];
      const discrepancies: LedgerJournalDiscrepancy[] = raw.map(item => ({
        userId: String(item.user_id),
        accountTypeId: Number(item.account_type_id) as 1 | 2 | 3 | 4,
        currency: item.currency as 'USD' | 'ZiG',
        stockBalanceCents: Number(item.stock_cents),
        journalSumCents: Number(item.journal_cents)
      }));
      return {
        accountsChecked: Number(row?.accounts_checked ?? 0),
        journalEntries: Number(row?.journal_entries ?? 0),
        discrepancyCount: Number(row?.discrepancy_count ?? 0),
        discrepancies
      };
    });
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    await Promise.allSettled([...this.ipCharges.values()].map(group => group.result));
    await Promise.all([this.admissions.close(), this.userCharges.close(), this.audits.close(),
      this.users.close(), this.claims.close(), this.controls.close()]);
    await this.checkouts?.close();
    await this.pool.end();
  }
}
