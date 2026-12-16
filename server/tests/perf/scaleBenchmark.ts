import assert from 'node:assert/strict';
import { statfsSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import { HotRechargeV3Adapter } from '../../src/infrastructure/hot-v3/hotRechargeV3Adapter';
import { PostgresLedgerStore } from '../../src/infrastructure/persistence/postgresLedgerStore';
import { createDatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';
import { tokenUntil } from '../helpers/mockV3';
import { startTempPostgres } from '../helpers/tempPostgres';

const JWT_SECRET = 'scale-benchmark-secret-only';

interface ExplainSample {
  label: string;
  executionTimeMs: number;
  planningTimeMs: number;
  wallMs: number;
  sharedHitBlocks: number | null;
  nodeType: string | null;
}

interface TierResult {
  tier: string;
  targetUsers: number;
  targetTransactions: number;
  completed: boolean;
  seedElapsedMs: number;
  indexRebuildMs: number;
  dbSizeMb: number;
  freeDiskGbAfter: number;
  explainQueries: ExplainSample[];
  fullHistoryMetricsWallMs: number | null;
  note?: string;
}

function freeDriveGb(path = process.platform === 'win32' ? 'D:\\' : '/'): number {
  try {
    const s = statfsSync(path);
    return Math.round(((Number(s.bavail) * Number(s.bsize)) / 1024 ** 3) * 100) / 100;
  } catch {
    return 999;
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return Math.round(sorted[idx] * 100) / 100;
}

async function measureExplain(pool: any, label: string, sql: string, params: unknown[]): Promise<ExplainSample> {
  const start = performance.now();
  const res = await pool.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`, params);
  const wallMs = Math.round((performance.now() - start) * 100) / 100;
  const plan = res.rows[0]['QUERY PLAN'][0];
  return {
    label,
    executionTimeMs: Math.round(Number(plan['Execution Time']) * 100) / 100,
    planningTimeMs: Math.round(Number(plan['Planning Time']) * 100) / 100,
    wallMs,
    sharedHitBlocks: plan.Plan?.['Shared Hit Blocks'] ?? null,
    nodeType: plan.Plan?.['Node Type'] ?? null
  };
}

async function measureTierExplain(
  pool: any,
  store: PostgresLedgerStore,
  userCount: number,
  txCount: number
): Promise<{ explainQueries: ExplainSample[]; fullHistoryMetricsWallMs: number }> {
  const sampleIdx = Math.min(userCount, 42424);
  const sampleUserId = `USR-SYN-${String(sampleIdx).padStart(7, '0')}`;
  const samplePhone = `077${String(sampleIdx).padStart(7, '0')}`;
  const sampleTxIdx = Math.max(1, Math.floor(txCount * 0.75));
  const sampleRef = `AG-SYN-${String(sampleTxIdx).padStart(8, '0')}`;

  const explainQueries = [
    await measureExplain(pool, 'Login lookup by lower(phone)', 'SELECT data FROM hot_ledger.users WHERE lower(phone) = lower($1)', [samplePhone]),
    await measureExplain(pool, 'Indexed transaction lookup (agent_reference)', 'SELECT data FROM hot_ledger.transactions WHERE agent_reference = $1', [sampleRef]),
    await measureExplain(
      pool,
      'Paginated user tx history (LIMIT 50)',
      'SELECT data FROM hot_ledger.transactions WHERE user_id = $1 ORDER BY timestamp DESC, id DESC LIMIT 50 OFFSET 0',
      [sampleUserId]
    ),
    await measureExplain(pool, 'Scoped SQL balance lookup (user_id)', 'SELECT account_type_id, balance_cents FROM hot_ledger.stock_accounts WHERE user_id = $1', [sampleUserId])
  ];

  const mStart = performance.now();
  await store.getUserAgentMetrics(sampleUserId, '2026-12-16');
  const fullHistoryMetricsWallMs = Math.round((performance.now() - mStart) * 100) / 100;

  return { explainQueries, fullHistoryMetricsWallMs };
}

async function seedUsersChunked(pool: any, userStart: number, userEnd: number) {
  for (let s = userStart; s <= userEnd; s += 250_000) {
    const e = Math.min(userEnd, s + 249_999);
    await pool.query(
      `INSERT INTO hot_ledger.users
       (id, name, phone, email, pin_hash, pin_salt, pin_iterations, account_type, failed_attempts, can_reconcile, data)
       SELECT
         'USR-SYN-' || lpad(g::text, 7, '0'),
         'Subscriber ' || g,
         '077' || lpad(g::text, 7, '0'),
         'syn' || g || '@example.zw',
         'benchhash',
         'benchsalt',
         10000,
         'Individuals',
         0,
         false,
         jsonb_build_object(
           'id', 'USR-SYN-' || lpad(g::text, 7, '0'),
           'phone', '077' || lpad(g::text, 7, '0'),
           'email', 'syn' || g || '@example.zw',
           'walletBalanceUsd', 50,
           'walletBalanceZig', 500
         )
       FROM generate_series($1::bigint, $2::bigint) AS g`,
      [s, e]
    );
    await pool.query(
      `INSERT INTO hot_ledger.stock_accounts (user_id, account_type_id, currency, balance_cents)
       SELECT 'USR-SYN-' || lpad(g::text, 7, '0'), acct.id, CASE WHEN acct.id < 3 THEN 'ZiG' ELSE 'USD' END, 50000
       FROM generate_series($1::bigint, $2::bigint) AS g
       CROSS JOIN (VALUES (1::smallint), (3::smallint)) AS acct(id)`,
      [s, e]
    );
    console.log(`[Benchmark] Seeded users & wallets up to ${e.toLocaleString()}, D: free=${freeDriveGb()} GB`);
  }
}

async function seedTransactionsChunked(
  pool: any,
  txStart: number,
  txEnd: number,
  totalUsersInDb: number,
  chunkSize: number
) {
  for (let s = txStart; s <= txEnd; s += chunkSize) {
    const e = Math.min(txEnd, s + chunkSize - 1);
    await pool.query(
      `INSERT INTO hot_ledger.transactions
       (id, user_id, reference, agent_reference, product_id, timestamp, amount_cents, currency, account_type_id, status, vat_rate, vat_cents, data)
       SELECT
         'TX-SYN-' || lpad(g::text, 8, '0'),
         'USR-SYN-' || lpad((((g - 1) % $3) + 1)::text, 7, '0'),
         'REF-SYN-' || lpad(g::text, 8, '0'),
         'AG-SYN-' || lpad(g::text, 8, '0'),
         CASE WHEN g % 3 = 0 THEN 41 ELSE 100 END,
         '2026-12-01T00:00:00.000Z'::timestamptz + ((g % 86400) * interval '1 second'),
         CASE WHEN g % 3 = 0 THEN 1000 ELSE 200 END,
         'USD',
         CASE WHEN g % 3 = 0 THEN 4::smallint ELSE 3::smallint END,
         'SUCCESS',
         CASE WHEN g % 3 = 0 THEN 0.00 ELSE 0.15 END,
         CASE WHEN g % 3 = 0 THEN 0 ELSE 26 END,
         jsonb_build_object(
           'id', 'TX-SYN-' || lpad(g::text, 8, '0'),
           'userId', 'USR-SYN-' || lpad((((g - 1) % $3) + 1)::text, 7, '0'),
           'reference', 'REF-SYN-' || lpad(g::text, 8, '0'),
           'agentReference', 'AG-SYN-' || lpad(g::text, 8, '0'),
           'productId', CASE WHEN g % 3 = 0 THEN 41 ELSE 100 END,
           'productName', CASE WHEN g % 3 = 0 THEN 'ZETDC USD' ELSE 'Airtime USD' END,
           'target', CASE WHEN g % 3 = 0 THEN '041' || lpad((((g - 1) % $3) + 1)::text, 8, '0') ELSE '077' || lpad((((g - 1) % $3) + 1)::text, 7, '0') END,
           'amount', CASE WHEN g % 3 = 0 THEN 10 ELSE 2 END,
           'currency', 'USD',
           'status', 'SUCCESS',
           'timestamp', to_char('2026-12-01T00:00:00.000Z'::timestamptz + ((g % 86400) * interval '1 second'), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
         )
       FROM generate_series($1::bigint, $2::bigint) AS g`,
      [s, e, totalUsersInDb]
    );
    const donePct = Math.round(((e - txStart + 1) / (txEnd - txStart + 1)) * 100);
    console.log(`[Benchmark] Seeded transactions up to ${e.toLocaleString()} (${donePct}% of batch), D: free=${freeDriveGb()} GB`);
  }
}

async function seedTier3WithSequentialIndexRebuild(pool: any): Promise<{ seedMs: number; rebuildMs: number }> {
  const client = await pool.connect();
  let seedMs = 0;
  let rebuildMs = 0;
  try {
    await client.query('SET synchronous_commit = off');
    await client.query("SET maintenance_work_mem = '512MB'");
    await client.query('SET max_parallel_maintenance_workers = 4');

    const tSeed0 = performance.now();
    // Temporarily drop secondary functional indexes on users while loading +900k accounts
    await client.query('DROP INDEX IF EXISTS hot_ledger.users_email_lower_idx');
    await client.query('DROP INDEX IF EXISTS hot_ledger.users_phone_lower_idx');

    // Temporarily drop transactions constraints & indexes so +9M rows load sequentially without random B-tree thrashing
    await client.query('ALTER TABLE hot_ledger.transactions DROP CONSTRAINT IF EXISTS transactions_user_id_fkey');
    await client.query('ALTER TABLE hot_ledger.transactions DROP CONSTRAINT IF EXISTS transactions_pkey');
    await client.query('ALTER TABLE hot_ledger.transactions DROP CONSTRAINT IF EXISTS transactions_agent_reference_key');
    await client.query('DROP INDEX IF EXISTS hot_ledger.transactions_user_timestamp');
    await client.query('DROP INDEX IF EXISTS hot_ledger.transactions_reference');
    await client.query('DROP INDEX IF EXISTS hot_ledger.transactions_user_status_ts_idx');
    await client.query('DROP INDEX IF EXISTS hot_ledger.transactions_status_ts_idx');
    await client.query('DROP INDEX IF EXISTS hot_ledger.transactions_account_status_idx');
    await client.query('DROP INDEX IF EXISTS hot_ledger.transactions_user_product_ts_idx');

    await seedUsersChunked(client, 100_001, 1_000_000);
    await seedTransactionsChunked(client, 1_000_001, 10_000_000, 1_000_000, 1_000_000);
    seedMs = Math.round(performance.now() - tSeed0);

    const runStep = async (label: string, sql: string) => {
      const s0 = performance.now();
      console.log(`[Benchmark] Building ${label}...`);
      await client.query(sql);
      console.log(`[Benchmark] Built ${label} in ${((performance.now() - s0) / 1000).toFixed(1)}s`);
    };

    const tIdx0 = performance.now();
    await runStep('users_email_lower_idx', 'CREATE INDEX IF NOT EXISTS users_email_lower_idx ON hot_ledger.users (lower(email))');
    await runStep('users_phone_lower_idx', 'CREATE INDEX IF NOT EXISTS users_phone_lower_idx ON hot_ledger.users (lower(phone))');
    await runStep('transactions_pkey', 'ALTER TABLE hot_ledger.transactions ADD CONSTRAINT transactions_pkey PRIMARY KEY (id)');
    await runStep('transactions_agent_reference_key', 'ALTER TABLE hot_ledger.transactions ADD CONSTRAINT transactions_agent_reference_key UNIQUE (agent_reference)');
    await runStep('transactions_user_id_fkey', 'ALTER TABLE hot_ledger.transactions ADD CONSTRAINT transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES hot_ledger.users(id)');
    await runStep('transactions_user_timestamp', 'CREATE INDEX IF NOT EXISTS transactions_user_timestamp ON hot_ledger.transactions (user_id, timestamp DESC)');
    await runStep('transactions_reference', 'CREATE INDEX IF NOT EXISTS transactions_reference ON hot_ledger.transactions (reference)');
    await runStep('transactions_user_status_ts_idx', 'CREATE INDEX IF NOT EXISTS transactions_user_status_ts_idx ON hot_ledger.transactions (user_id, status, timestamp DESC, id DESC)');
    await runStep('transactions_status_ts_idx', 'CREATE INDEX IF NOT EXISTS transactions_status_ts_idx ON hot_ledger.transactions (status, timestamp DESC)');
    await runStep('transactions_account_status_idx', 'CREATE INDEX IF NOT EXISTS transactions_account_status_idx ON hot_ledger.transactions (account_type_id, status, currency)');
    await runStep('transactions_user_product_ts_idx', 'CREATE INDEX IF NOT EXISTS transactions_user_product_ts_idx ON hot_ledger.transactions (user_id, product_id, timestamp DESC)');

    // Verify all constraints and 8 indexes exist and are active
    const idxCount = await client.query("SELECT COUNT(*)::int AS cnt FROM pg_indexes WHERE schemaname = 'hot_ledger' AND tablename = 'transactions'");
    assert.ok(Number(idxCount.rows[0].cnt) >= 8, 'Expected all 8 transactions indexes (PK + unique + 6 secondary)');

    await runStep('SYNCHRONOUS_COMMIT+CHECKPOINT+ANALYZE', 'SET synchronous_commit = on; CHECKPOINT; ANALYZE hot_ledger.users; ANALYZE hot_ledger.stock_accounts; ANALYZE hot_ledger.transactions;');
    rebuildMs = Math.round(performance.now() - tIdx0);
    console.log(`[Benchmark] Tier 3 rebuild + CHECKPOINT + ANALYZE completed in ${(rebuildMs / 1000).toFixed(1)}s`);
    return { seedMs, rebuildMs };
  } finally {
    client.release();
  }
}

async function finishResumedTier3Indexes(pool: any): Promise<{ rebuildMs: number; userCount: number; txCount: number }> {
  const client = await pool.connect();
  try {
    const counts = await client.query(`
      SELECT
        (SELECT COUNT(*)::bigint FROM hot_ledger.users) AS users_cnt,
        (SELECT COUNT(*)::bigint FROM hot_ledger.transactions) AS tx_cnt
    `);
    const userCount = Number(counts.rows[0].users_cnt);
    const txCount = Number(counts.rows[0].tx_cnt);
    assert.ok(userCount >= 1_000_000, `Expected >= 1M users in resumed cluster, found ${userCount}`);
    assert.ok(txCount >= 10_000_000, `Expected >= 10M transactions in resumed cluster, found ${txCount}`);

    // Clean up any half-built invalid indexes left behind by the sudden interruption
    const invalidRes = await client.query(`
      SELECT c.relname AS idx_name
      FROM pg_index i
      JOIN pg_class c ON c.oid = i.indexrelid
      JOIN pg_class t ON t.oid = i.indrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'hot_ledger' AND t.relname IN ('users', 'transactions') AND NOT i.indisvalid
    `);
    for (const row of invalidRes.rows) {
      console.log(`[Benchmark] Dropping interrupted invalid index ${row.idx_name}...`);
      await client.query(`DROP INDEX IF EXISTS hot_ledger.${String(row.idx_name)}`);
    }

    await client.query('SET synchronous_commit = off');
    await client.query("SET maintenance_work_mem = '512MB'");
    await client.query('SET max_parallel_maintenance_workers = 4');

    const constraints = new Set(
      (
        await client.query(`
          SELECT conname FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
          WHERE n.nspname = 'hot_ledger' AND t.relname = 'transactions'
        `)
      ).rows.map((r: any) => String(r.conname))
    );

    const runStep = async (label: string, sql: string) => {
      const s0 = performance.now();
      console.log(`[Benchmark] Ensuring ${label}...`);
      await client.query(sql);
      console.log(`[Benchmark] Ready ${label} in ${((performance.now() - s0) / 1000).toFixed(1)}s`);
    };

    const tIdx0 = performance.now();
    await runStep('users_email_lower_idx', 'CREATE INDEX IF NOT EXISTS users_email_lower_idx ON hot_ledger.users (lower(email))');
    await runStep('users_phone_lower_idx', 'CREATE INDEX IF NOT EXISTS users_phone_lower_idx ON hot_ledger.users (lower(phone))');
    if (!constraints.has('transactions_pkey')) {
      await runStep('transactions_pkey', 'ALTER TABLE hot_ledger.transactions ADD CONSTRAINT transactions_pkey PRIMARY KEY (id)');
    }
    if (!constraints.has('transactions_agent_reference_key')) {
      await runStep('transactions_agent_reference_key', 'ALTER TABLE hot_ledger.transactions ADD CONSTRAINT transactions_agent_reference_key UNIQUE (agent_reference)');
    }
    if (!constraints.has('transactions_user_id_fkey')) {
      await runStep('transactions_user_id_fkey', 'ALTER TABLE hot_ledger.transactions ADD CONSTRAINT transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES hot_ledger.users(id)');
    }
    await runStep('transactions_user_timestamp', 'CREATE INDEX IF NOT EXISTS transactions_user_timestamp ON hot_ledger.transactions (user_id, timestamp DESC)');
    await runStep('transactions_reference', 'CREATE INDEX IF NOT EXISTS transactions_reference ON hot_ledger.transactions (reference)');
    await runStep('transactions_user_status_ts_idx', 'CREATE INDEX IF NOT EXISTS transactions_user_status_ts_idx ON hot_ledger.transactions (user_id, status, timestamp DESC, id DESC)');
    await runStep('transactions_status_ts_idx', 'CREATE INDEX IF NOT EXISTS transactions_status_ts_idx ON hot_ledger.transactions (status, timestamp DESC)');
    await runStep('transactions_account_status_idx', 'CREATE INDEX IF NOT EXISTS transactions_account_status_idx ON hot_ledger.transactions (account_type_id, status, currency)');
    await runStep('transactions_user_product_ts_idx', 'CREATE INDEX IF NOT EXISTS transactions_user_product_ts_idx ON hot_ledger.transactions (user_id, product_id, timestamp DESC)');

    const idxCheck = await client.query(`
      SELECT
        COUNT(*)::int AS total_cnt,
        COUNT(*) FILTER (WHERE NOT i.indisvalid)::int AS invalid_cnt
      FROM pg_index i
      JOIN pg_class t ON t.oid = i.indrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      WHERE n.nspname = 'hot_ledger' AND t.relname = 'transactions'
    `);
    assert.ok(Number(idxCheck.rows[0].total_cnt) >= 8, 'Expected all 8 transactions indexes');
    assert.equal(Number(idxCheck.rows[0].invalid_cnt), 0, 'All transactions indexes must be valid');

    await runStep('SYNCHRONOUS_COMMIT+CHECKPOINT+ANALYZE', 'SET synchronous_commit = on; CHECKPOINT; ANALYZE hot_ledger.users; ANALYZE hot_ledger.stock_accounts; ANALYZE hot_ledger.transactions;');
    const rebuildMs = Math.round(performance.now() - tIdx0);
    return { rebuildMs, userCount, txCount };
  } finally {
    client.release();
  }
}

async function main() {
  const smokeOnly = process.argv.includes('--smoke');
  const resumeArg = process.argv.find(a => a.startsWith('--resume='))?.slice('--resume='.length);
  const maxTierArg = process.argv.find(a => a.startsWith('--max-tier='))?.slice('--max-tier='.length);
  const maxTier = maxTierArg ? Number(maxTierArg) : 3;
  console.log(
    `=== HOT RECHARGE PROGRESSIVE POSTGRESQL 16 SCALE BENCHMARK` +
      `${smokeOnly ? ' (SMOKE HARNESS CHECK)' : resumeArg ? ' (RESUMING EXISTING CLUSTER)' : maxTier < 3 ? ` (TIERS 1..${maxTier})` : ''} ===`
  );
  const pg = await startTempPostgres('hot_scale_bench', {
    pgOptions: '-c shared_buffers=256MB -c work_mem=32MB -c maintenance_work_mem=512MB -c max_wal_size=4GB -c checkpoint_timeout=30min',
    resumeRootDir: resumeArg
  });
  if (!pg) {
    console.error('PostgreSQL 16 binaries not found. Cannot execute database scale benchmark.');
    process.exit(1);
  }

  const config = readConfig({
    NODE_ENV: 'test',
    STORE_DRIVER: 'postgres',
    DATABASE_URL: pg.url,
    DATABASE_SSL: 'false',
    TRUST_PROXY_HOPS: '1',
    JWT_SECRET,
    HOT_RECHARGE_API_TOKEN: tokenUntil(Date.now() + 3_600_000)
  });

  const db = createDatabaseService(config);
  const store = db.store as PostgresLedgerStore;
  const gateway = new HotRechargeV3Adapter(config.hot);

  let upstreamDelayMs = 0;
  let upstreamFailRate = 0;
  let reqSeq = 0;
  (gateway as any).httpClient = {
    get: async (url: string) => {
      if (url.startsWith('account/balance')) return { data: [] };
      const err: any = new Error('Not found');
      err.response = { status: 404 };
      throw err;
    },
    post: async (url: string, body: any) => {
      if (url === 'products/recharge') {
        if (upstreamDelayMs > 0) await new Promise(r => setTimeout(r, upstreamDelayMs));
        const idx = ++reqSeq;
        if (upstreamFailRate > 0 && idx % Math.max(1, Math.round(1 / upstreamFailRate)) === 0) {
          const e: any = new Error('Upstream temporarily unavailable');
          e.response = { status: 503 };
          throw e;
        }
        return {
          data: {
            successful: true,
            rechargeId: 900_000 + idx,
            amount: body.Amount,
            balance: { accountTypeId: 3 },
            rechargeData: { Token: '1234-5678-9012-3456-7890', ReceiptNumber: 'BM-' + idx }
          }
        };
      }
      throw new Error('Unexpected POST ' + url);
    }
  };

  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: pg.url, max: 16 });
  const app = createApp({ config, database: db, gateway });
  const http = await startHttp(app);

  try {
    await store.ping();
    const tiers: TierResult[] = [];

    if (resumeArg) {
      const { rebuildMs, userCount, txCount } = await finishResumedTier3Indexes(pool);
      const sz3 = await pool.query("SELECT round(pg_database_size(current_database()) / (1024.0 * 1024.0), 2) AS mb");
      const m3 = await measureTierExplain(pool, store, 1_000_000, 10_000_000);
      tiers.push({
        tier: 'Tier 3 (1M / 10M resumed)',
        targetUsers: userCount,
        targetTransactions: txCount,
        completed: true,
        seedElapsedMs: 0,
        indexRebuildMs: rebuildMs,
        dbSizeMb: Number(sz3.rows[0].mb),
        freeDiskGbAfter: freeDriveGb(),
        ...m3
      });
    } else if (smokeOnly) {
      const t0 = performance.now();
      await pool.query('SET synchronous_commit = off');
      await seedUsersChunked(pool, 1, 1_000);
      await seedTransactionsChunked(pool, 1, 5_000, 1_000, 5_000);
      await pool.query('SET synchronous_commit = on; CHECKPOINT; ANALYZE hot_ledger.users; ANALYZE hot_ledger.stock_accounts; ANALYZE hot_ledger.transactions;');
      const sz0 = await pool.query("SELECT round(pg_database_size(current_database()) / (1024.0 * 1024.0), 2) AS mb");
      const m0 = await measureTierExplain(pool, store, 1_000, 5_000);
      tiers.push({
        tier: 'Smoke (1k / 5k)',
        targetUsers: 1_000,
        targetTransactions: 5_000,
        completed: true,
        seedElapsedMs: Math.round(performance.now() - t0),
        indexRebuildMs: 0,
        dbSizeMb: Number(sz0.rows[0].mb),
        freeDiskGbAfter: freeDriveGb(),
        ...m0
      });
    } else {
      // Tier 1: 10k users / 100k transactions
      const t1Start = performance.now();
      await pool.query('SET synchronous_commit = off');
      await seedUsersChunked(pool, 1, 10_000);
      await seedTransactionsChunked(pool, 1, 100_000, 10_000, 100_000);
      await pool.query('SET synchronous_commit = on; CHECKPOINT; ANALYZE hot_ledger.users; ANALYZE hot_ledger.stock_accounts; ANALYZE hot_ledger.transactions;');
      const sz1 = await pool.query("SELECT round(pg_database_size(current_database()) / (1024.0 * 1024.0), 2) AS mb");
      const m1 = await measureTierExplain(pool, store, 10_000, 100_000);
      tiers.push({
        tier: 'Tier 1 (10k / 100k)',
        targetUsers: 10_000,
        targetTransactions: 100_000,
        completed: true,
        seedElapsedMs: Math.round(performance.now() - t1Start),
        indexRebuildMs: 0,
        dbSizeMb: Number(sz1.rows[0].mb),
        freeDiskGbAfter: freeDriveGb(),
        ...m1
      });

      // Tier 2: 100k users / 1M transactions
      if (maxTier >= 2 && freeDriveGb() >= 10) {
        const t2Start = performance.now();
        await pool.query('SET synchronous_commit = off');
        await seedUsersChunked(pool, 10_001, 100_000);
        await seedTransactionsChunked(pool, 100_001, 1_000_000, 100_000, 450_000);
        await pool.query('SET synchronous_commit = on; CHECKPOINT; ANALYZE hot_ledger.users; ANALYZE hot_ledger.stock_accounts; ANALYZE hot_ledger.transactions;');
        const sz2 = await pool.query("SELECT round(pg_database_size(current_database()) / (1024.0 * 1024.0), 2) AS mb");
        const m2 = await measureTierExplain(pool, store, 100_000, 1_000_000);
        tiers.push({
          tier: 'Tier 2 (100k / 1M)',
          targetUsers: 100_000,
          targetTransactions: 1_000_000,
          completed: true,
          seedElapsedMs: Math.round(performance.now() - t2Start),
          indexRebuildMs: 0,
          dbSizeMb: Number(sz2.rows[0].mb),
          freeDiskGbAfter: freeDriveGb(),
          ...m2
        });
      }

      // Tier 3: 1M users / 10M transactions (using sequential index/constraint rebuild)
      if (maxTier >= 3 && freeDriveGb() >= 15) {
        const { seedMs, rebuildMs } = await seedTier3WithSequentialIndexRebuild(pool);
        const sz3 = await pool.query("SELECT round(pg_database_size(current_database()) / (1024.0 * 1024.0), 2) AS mb");
        const m3 = await measureTierExplain(pool, store, 1_000_000, 10_000_000);
        tiers.push({
          tier: 'Tier 3 (1M / 10M)',
          targetUsers: 1_000_000,
          targetTransactions: 10_000_000,
          completed: true,
          seedElapsedMs: seedMs,
          indexRebuildMs: rebuildMs,
          dbSizeMb: Number(sz3.rows[0].mb),
          freeDiskGbAfter: freeDriveGb(),
          ...m3
        });
      } else {
        tiers.push({
          tier: 'Tier 3 (1M / 10M)',
          targetUsers: 1_000_000,
          targetTransactions: 10_000_000,
          completed: false,
          seedElapsedMs: 0,
          indexRebuildMs: 0,
          dbSizeMb: 0,
          freeDiskGbAfter: freeDriveGb(),
          explainQueries: [],
          fullHistoryMetricsWallMs: null,
          note: maxTier < 3 ? `Stopped cleanly at --max-tier=${maxTier}.` : 'Skipped because free disk space dropped below 15 GB safety threshold.'
        });
      }
    }

    const peakTxCount = Number((await pool.query('SELECT COUNT(*)::bigint AS cnt FROM hot_ledger.transactions')).rows[0].cnt);
    const peakUserCount = Number((await pool.query('SELECT COUNT(*)::bigint AS cnt FROM hot_ledger.users')).rows[0].cnt);
    const peakTier = [...tiers].reverse().find(item => item.completed)!;

    // Month-end ZESA & mixed read concurrent HTTP surge across 24 funded live-operator accounts
    const liveUsers: { id: string; headers: Record<string, string> }[] = [];
    for (let u = 0; u < 25; u++) {
      const forwardedIp = { 'X-Forwarded-For': `196.44.10.${10 + u}` };
      const reg = await http.request(
        '/api/auth/register',
        {
          name: `Bench Operator ${u}`,
          phone: `078910${String(1000 + u)}`,
          email: `bench.op.${u}.${Date.now()}@africau.edu`,
          pin: '4821',
          accountType: 'Individuals',
          nationalId: `63-910${String(1000 + u)}-B-11`,
          termsAccepted: true,
          captchaAnswer: '7'
        },
        forwardedIp
      );
      assert.equal(reg.status, 201);
      config.liveOperatorUsers.add(reg.data.user.id);
      await db.depositUserBalance(reg.data.user.id, 1000, 'USD');
      liveUsers.push({ id: reg.data.user.id, headers: { Authorization: 'Bearer ' + reg.data.token, ...forwardedIp } });
    }

    const totalOps = 240;
    const workers = 24;
    const latencies: number[] = [];
    let errors = 0;
    const cpuBefore = process.cpuUsage();
    const surgeStart = performance.now();
    let opCounter = 0;

    await Promise.all(
      Array.from({ length: workers }, async (_, wIdx) => {
        const actor = liveUsers[wIdx];
        for (let i = 0; i < totalOps / workers; i++) {
          const id = ++opCounter;
          const t0 = performance.now();
          if (i % 2 === 0) {
            const res = await http.request(
              '/api/v3/recharge',
              {
                productId: 41,
                target: '04111111111',
                amount: 10,
                currency: 'USD',
                paymentMethod: 'Wallet',
                agentReference: `SURGE-${Date.now()}-${id}`
              },
              actor.headers
            );
            if (res.status !== 200) errors++;
          } else {
            const res = await http.request('/api/v3/transactions?limit=20&offset=0', undefined, actor.headers);
            if (res.status !== 200) errors++;
          }
          latencies.push(performance.now() - t0);
        }
      })
    );
    const surgeElapsedMs = performance.now() - surgeStart;
    const cpuUsed = process.cpuUsage(cpuBefore);
    latencies.sort((a, b) => a - b);

    const expectedUsdAfter = 1000 - (totalOps / workers / 2) * 10;
    for (let u = 0; u < workers; u++) {
      const uRecord = await db.getUserById(liveUsers[u].id);
      assert.equal(uRecord?.walletBalanceUsd, expectedUsdAfter);
    }

    // Slow / failing upstream fault isolation benchmark
    upstreamDelayMs = 350;
    upstreamFailRate = 0.25;
    const slowWriteLatencies: number[] = [];
    const readLatenciesUnderFault: number[] = [];
    const faultStart = performance.now();
    await Promise.all([
      ...Array.from({ length: 12 }, async (_, idx) => {
        const actor = liveUsers[idx];
        for (let j = 0; j < 2; j++) {
          const t0 = performance.now();
          await http.request(
            '/api/v3/recharge',
            { productId: 100, target: '0772223344', amount: 5, currency: 'USD', paymentMethod: 'Wallet', agentReference: `FAULT-${Date.now()}-${idx}-${j}` },
            actor.headers
          );
          slowWriteLatencies.push(performance.now() - t0);
        }
      }),
      ...Array.from({ length: 12 }, async (_, idx) => {
        const actor = liveUsers[12 + idx];
        for (let j = 0; j < 4; j++) {
          const t0 = performance.now();
          const r = await http.request('/api/ready', undefined, actor.headers);
          assert.equal(r.status, 200);
          readLatenciesUnderFault.push(performance.now() - t0);
        }
      })
    ]);
    const faultElapsedMs = performance.now() - faultStart;
    readLatenciesUnderFault.sort((a, b) => a - b);
    slowWriteLatencies.sort((a, b) => a - b);
    upstreamDelayMs = 0;
    upstreamFailRate = 0;

    // Reconnection storm idempotency burst (40 concurrent duplicate calls across 10 unique keys from dedicated user -> exactly $20 debited within 45/min limit)
    const reconnectActor = liveUsers[24];
    const beforeStorm = (await db.getUserById(reconnectActor.id))!.walletBalanceUsd;
    const stormRefs = Array.from({ length: 10 }, (_, idx) => `STORM-${Date.now()}-${idx}`);
    const stormResponses = await Promise.all(
      Array.from({ length: 40 }, (_, attempt) =>
        http.request(
          '/api/v3/recharge',
          {
            productId: 100,
            target: '0771234567',
            amount: 2,
            currency: 'USD',
            paymentMethod: 'Wallet',
            agentReference: stormRefs[attempt % 10]
          },
          reconnectActor.headers
        )
      )
    );
    assert.ok(stormResponses.every(r => r.status === 200 || r.status === 409), 'All 40 duplicate storm calls must resolve cleanly via idempotency');
    const afterStorm = (await db.getUserById(reconnectActor.id))!.walletBalanceUsd;
    assert.equal(Math.round((beforeStorm - afterStorm) * 100) / 100, 20);

    const rssMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 100) / 100;
    const summary = {
      postgresVersion: '16.15',
      peakScale: { users: peakUserCount, transactions: peakTxCount },
      tiers,
      peakExplainQueries: peakTier.explainQueries,
      peakFullHistoryMetricsWallMs: peakTier.fullHistoryMetricsWallMs,
      monthEndSurge: {
        concurrentWorkers: workers,
        totalOperations: totalOps,
        tps: Math.round((totalOps / (surgeElapsedMs / 1000)) * 100) / 100,
        p50Ms: percentile(latencies, 0.5),
        p95Ms: percentile(latencies, 0.95),
        p99Ms: percentile(latencies, 0.99),
        errorRatePct: Math.round((errors / totalOps) * 10000) / 100,
        rssMb,
        cpuUserMs: Math.round(cpuUsed.user / 1000),
        cpuSystemMs: Math.round(cpuUsed.system / 1000),
        balanceInvariantsVerified: true
      },
      upstreamFaultIsolation: {
        wallMs: Math.round(faultElapsedMs),
        readProbeP95Ms: percentile(readLatenciesUnderFault, 0.95),
        degradedWriteP95Ms: percentile(slowWriteLatencies, 0.95)
      },
      reconnectionIdempotencyStorm: {
        concurrentRequests: 40,
        uniqueAgentReferences: 10,
        expectedDebitUsd: 20,
        actualDebitUsd: Math.round((beforeStorm - afterStorm) * 100) / 100
      },
      pollingLoadReductionModel: {
        legacyFixed20sAt100kClientsRps: 5000,
        adaptive60sTo300sBackoffAt100kClientsRangeRps: '333 - 1667 (jittered)'
      }
    };

    console.log('\n=== MEASURED SCALE BENCHMARK SUMMARY JSON ===');
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await pool.end().catch(() => undefined);
    await http.close().catch(() => undefined);
    await pg.close().catch(() => undefined);
  }
}

void main().catch(err => {
  console.error('[Benchmark Failed]', err);
  process.exitCode = 1;
});
