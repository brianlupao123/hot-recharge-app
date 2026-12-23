import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import type { RechargeRequest } from '../../src/domain/entities/hotV3';
import { LedgerCheckoutError } from '../../src/infrastructure/persistence/ledgerStore';
import { hashPin } from '../../src/infrastructure/security/pinCrypto';
import { generateToken } from '../../src/modules/auth/service';
import { RechargeRecoveryWorker } from '../../src/modules/recharges/recoveryWorker';
import { createDatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';
import { startTempPostgres } from '../helpers/tempPostgres';

const JWT_SECRET = 'cp17-hardening-and-journal-test-secret-32b';
const ECO_SECRET = 'cp17-ecocash-webhook-signing-secret';

function signWebhook(body: unknown, secret: string): string {
  return createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');
}

for (const driver of ['json', 'postgres'] as const) {
  test(`CP17 [${driver}] double-entry journal, pre-debit lookup busy retry, PIN secret scrubbing, and restricted alias blocking`, async t => {
    const pg = driver === 'postgres' ? await startTempPostgres('hot_cp17_journal') : undefined;
    assert.ok(driver === 'json' || pg, 'Disposable PostgreSQL 16 instance is required');
    const root = await mkdtemp(join(tmpdir(), 'hot-cp17-'));
    const ledgerPath = join(root, 'ledger.json');
    const inspector = pg ? new (require('pg').Client)({ connectionString: pg.url }) : undefined;
    await inspector?.connect();

    const config = readConfig({
      NODE_ENV: 'test',
      STORE_DRIVER: driver,
      LEDGER_PATH: ledgerPath,
      DATABASE_URL: pg?.url,
      PG_PREPARED_LEDGER_QUERIES: 'true',
      JWT_SECRET,
      ECOCASH_WEBHOOK_SECRET: ECO_SECRET,
      HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/'
    });

    const db = createDatabaseService(config);
    let dispatches = 0;
    const gateway = {
      getAuthStatus: () => ({ mode: 'LIVE_HOT_V3' as const }),
      getTelemetry: () => ({ requests: dispatches, errors: 0, tokenRefreshes: 0 }),
      getStockAccounts: async () => [1, 2, 3, 4].map(id => ({ accountTypeId: id, balance: 250 })),
      getProducts: async () => [
        { productId: 100, accountTypeId: 3, currency: 'USD' as const, name: 'USD Airtime', minAmount: 0.5, maxAmount: 500 },
        { productId: 200, accountTypeId: 1, currency: 'ZiG' as const, name: 'ZiG Airtime', minAmount: 1, maxAmount: 5000 }
      ],
      recharge: async (req: RechargeRequest) => {
        dispatches++;
        if (req.agentReference.includes('DECLINE')) {
          return {
            reference: 'HOT-' + req.agentReference,
            agentReference: req.agentReference,
            status: 'FAILED' as const,
            message: 'Carrier declined target',
            amount: req.amount,
            currency: req.currency,
            target: req.target,
            timestamp: new Date().toISOString()
          };
        }
        return {
          reference: 'HOT-' + req.agentReference,
          agentReference: req.agentReference,
          status: 'SUCCESS' as const,
          message: 'Delivered',
          amount: req.amount,
          currency: req.currency,
          target: req.target,
          receiptNumber: 'REC-' + req.agentReference,
          timestamp: new Date().toISOString()
        };
      },
      checkTransaction: async () => undefined
    } as any;

    const http = await startHttp(createApp({ config, database: db, gateway }));
    t.after(async () => {
      try {
        await http.close();
        await inspector?.end();
      } finally {
        await pg?.close();
        await rm(root, { recursive: true, force: true });
      }
    });

    const created = await db.registerUser('Journal User', '0779170001', 'journal17@example.invalid', '5824');
    config.liveOperatorUsers.add(created.id);
    config.reconciliationUsers.add(created.id);

    await t.test('PIN hashes and salts are scrubbed from returned users, req.user, and PostgreSQL JSONB', async () => {
      for (const secretField of ['pinHash', 'salt', 'pinIterations'] as const) {
        assert.equal(secretField in created, false, `registerUser leaked ${secretField}`);
      }
      const loaded = await db.getUserById(created.id);
      assert.ok(loaded);
      for (const secretField of ['pinHash', 'salt', 'pinIterations'] as const) {
        assert.equal(secretField in loaded, false, `getUserById leaked ${secretField}`);
      }
      const authenticated = await db.authenticateUser('0779170001', '5824');
      assert.ok(authenticated);
      for (const secretField of ['pinHash', 'salt', 'pinIterations'] as const) {
        assert.equal(secretField in authenticated, false, `authenticateUser leaked ${secretField}`);
      }
      assert.equal(await db.authenticateUser('0779170001', '0000'), null);

      if (inspector) {
        const raw = (await inspector.query('SELECT data FROM hot_ledger.users WHERE id = $1', [created.id])).rows[0].data;
        assert.equal('pinHash' in raw, false);
        assert.equal('salt' in raw, false);
        assert.equal('pinIterations' in raw, false);
      }

      const token = generateToken(created.id, JWT_SECRET, 900);
      const me = await http.request('/api/auth/me', undefined, { Authorization: 'Bearer ' + token });
      assert.equal(me.status, 200);
      assert.equal(me.data.user.pinHash, undefined);
      assert.equal(me.data.user.salt, undefined);
    });

    await t.test('CANDIDATE_IDENTIFIERS alias fallback to USR-AU-001 is disabled in restricted mode', async () => {
      const restrictedDir = await mkdtemp(join(tmpdir(), 'hot-cp17-restricted-'));
      const restrictedCfg = readConfig({
        NODE_ENV: 'development',
        STORE_DRIVER: driver,
        LEDGER_PATH: join(restrictedDir, 'restricted.json'),
        DATABASE_URL: pg?.url,
        JWT_SECRET,
        HOT_RECHARGE_ACCESS_CODE: 'synthetic-operator',
        HOT_RECHARGE_PASSWORD: 'synthetic-password',
        HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/'
      });
      assert.equal(restrictedCfg.restricted, true);
      const restrictedDb = createDatabaseService(restrictedCfg);
      try {
        const existing = await restrictedDb.getUserById('USR-AU-001');
        if (!existing) {
          const digest = hashPin('9182');
          await restrictedDb.store.createUser({
            id: 'USR-AU-001',
            name: 'Synthetic Operator',
            phone: '0779990001',
            email: 'operator@synthetic.invalid',
            ...digest,
            walletBalanceUsd: 0,
            walletBalanceZig: 0,
            stockBalances: [0, 0, 0, 0],
            createdAt: new Date().toISOString(),
            lastLogin: new Date().toISOString()
          });
        }
        const aliasHit = await restrictedDb.store.findUserByIdentifier('brianlupao98@gmail.com');
        assert.equal(aliasHit, undefined, 'Personal candidate email alias must not resolve to USR-AU-001 in restricted mode');
      } finally {
        await restrictedDb.store.close();
        await rm(restrictedDir, { recursive: true, force: true });
      }
    });

    await t.test('lookupIdempotency checkout failure returns 503 LEDGER_BUSY PRE_DISPATCH and succeeds on same-reference retry', async () => {
      const auth = { Authorization: 'Bearer ' + generateToken(created.id, JWT_SECRET, 900) };
      const ref = 'CP17-LOOKUP-BUSY';
      const origLookup = db.store.lookupIdempotency.bind(db.store);
      db.store.lookupIdempotency = async () => {
        throw new LedgerCheckoutError();
      };
      try {
        const res = await http.request(
          '/api/v3/recharge',
          { productId: 100, target: '0779170001', amount: 3, currency: 'USD', paymentMethod: 'Wallet', agentReference: ref },
          auth
        );
        assert.equal(res.status, 503);
        assert.equal(res.data.code, 'LEDGER_BUSY');
        assert.equal(res.data.phase, 'PRE_DISPATCH');
        assert.equal(res.data.retryable, true);
        assert.equal(res.headers.get('retry-after'), '5');
      } finally {
        db.store.lookupIdempotency = origLookup;
      }

      assert.equal(await db.hasIdempotencyKey('recharge:' + ref), false);
      assert.equal(await db.getPaymentOrder(ref), undefined);
      assert.equal(dispatches, 0);

      const retry = await http.request(
        '/api/v3/recharge',
        { productId: 100, target: '0779170001', amount: 3, currency: 'USD', paymentMethod: 'Wallet', agentReference: ref },
        auth
      );
      assert.equal(retry.status, 200);
      assert.equal(retry.data.recharge.status, 'SUCCESS');
      assert.equal(dispatches, 1);
    });

    await t.test('every deposit, debit, decline refund, crash refund, and webhook maintains exact double-entry journal parity', async () => {
      const auth = { Authorization: 'Bearer ' + generateToken(created.id, JWT_SECRET, 900) };

      // 1. Direct deposit + ZiG deposit
      assert.equal(await db.depositUserBalance(created.id, 25, 'USD'), true);
      assert.equal(await db.depositUserBalance(created.id, 150, 'ZiG'), true);

      // 2. Insufficient funds attempt -> 409, zero extra journal entries
      const beforeEntries = (await db.getLedgerEntries(created.id)).length;
      const insuff = await http.request(
        '/api/v3/recharge',
        { productId: 100, target: '0779170001', amount: 400, currency: 'USD', paymentMethod: 'Wallet', agentReference: 'CP17-INSUFF' },
        auth
      );
      assert.equal(insuff.status, 409);
      assert.equal((await db.getLedgerEntries(created.id)).length, beforeEntries);

      // 3. Upstream decline -> atomic debit (-400 cents) + automatic refund (+400 cents)
      const dec = await http.request(
        '/api/v3/recharge',
        { productId: 100, target: '0779170001', amount: 4, currency: 'USD', paymentMethod: 'Wallet', agentReference: 'CP17-DECLINE-1' },
        auth
      );
      assert.equal(dec.status, 200);
      assert.equal(dec.data.recharge.status, 'FAILED');

      // 4. Pre-dispatch crash after debit -> recovery worker refunds once
      const origArm = db.transitionOrderToDispatching.bind(db);
      db.transitionOrderToDispatching = async () => {
        throw new Error('Simulated crash before dispatch arming');
      };
      try {
        const crashed = await http.request(
          '/api/v3/recharge',
          { productId: 100, target: '0779170001', amount: 5, currency: 'USD', paymentMethod: 'Wallet', agentReference: 'CP17-CRASH-1' },
          auth
        );
        assert.equal(crashed.status, 500);
      } finally {
        db.transitionOrderToDispatching = origArm;
      }
      const worker = new RechargeRecoveryWorker(db, gateway, { config, requiredWebhookSignature: true });
      const futureIso = new Date(Date.now() + 180_000).toISOString();
      assert.equal((await worker.runCycle(futureIso)).refunded, 1);

      // 5. Signed EcoCash webhook deposit (+700 cents)
      const whBody = {
        referenceCode: 'CP17-ECO-DEP-1',
        transactionStatus: 'COMPLETED',
        amount: 7,
        currency: 'USD',
        userId: created.id
      };
      const whRes = await http.request('/api/webhooks/ecocash', whBody, {
        'X-EcoCash-Signature': signWebhook(whBody, ECO_SECRET)
      });
      assert.equal(whRes.status, 200);

      const entries = await db.getLedgerEntries(created.id);
      const types = new Set(entries.map(e => e.entryType));
      assert.ok(types.has('OPENING_FLOAT'));
      assert.ok(types.has('DEPOSIT'));
      assert.ok(types.has('RECHARGE_DEBIT'));
      assert.ok(types.has('ORDER_REFUND'));

      const audit = await db.verifyLedgerJournal();
      assert.equal(audit.discrepancyCount, 0, JSON.stringify(audit.discrepancies));
      assert.ok(audit.accountsChecked >= 4);
      assert.ok(audit.journalEntries >= entries.length);

      const recon = await http.request('/api/v3/admin/reconciliation', undefined, auth);
      assert.equal(recon.status, 200);
      assert.equal(recon.data.journal.discrepancyCount, 0);
    });
  });
}

test('CP17 [postgres] UNLOGGED rate_limit_buckets cuts WAL volume, ledger_entries enforces append-only triggers, and migration 007 rolls back cleanly', async t => {
  const pg = await startTempPostgres('hot_cp17_wal_mig', {
    pgOptions: '-c fsync=on -c synchronous_commit=on -c full_page_writes=on -c shared_buffers=64MB'
  });
  assert.ok(pg, 'Disposable PostgreSQL 16 instance is required');
  const client = new (require('pg').Client)({ connectionString: pg.url });
  await client.connect();

  const config = readConfig({
    NODE_ENV: 'test',
    STORE_DRIVER: 'postgres',
    DATABASE_URL: pg.url,
    PG_PREPARED_LEDGER_QUERIES: 'true',
    JWT_SECRET
  });
  const db = createDatabaseService(config);
  t.after(async () => {
    try {
      await db.store.close();
      await client.end();
    } finally {
      await pg.close();
    }
  });

  const user = await db.registerUser('PG16 WAL Probe', '0779170099', 'wal17@example.invalid', '4321');
  await db.depositUserBalance(user.id, 10, 'USD');

  // 1. Verify persistence flags: rate_limit_buckets is UNLOGGED ('u'), ledger_entries & audit_logs are LOGGED ('p')
  const persistence = (
    await client.query(
      `SELECT c.relname, c.relpersistence
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'hot_ledger'
         AND c.relname IN ('rate_limit_buckets', 'ledger_entries', 'audit_logs')`
    )
  ).rows;
  const byRel = Object.fromEntries(persistence.map((r: any) => [r.relname, r.relpersistence]));
  assert.equal(byRel.rate_limit_buckets, 'u');
  assert.equal(byRel.ledger_entries, 'p');
  assert.equal(byRel.audit_logs, 'p');

  // 2. Append-only triggers block UPDATE, DELETE, and TRUNCATE on hot_ledger.ledger_entries
  await assert.rejects(
    client.query("UPDATE hot_ledger.ledger_entries SET delta_cents = 999999 WHERE user_id = $1", [user.id]),
    /Ledger journal entries are append-only/
  );
  await assert.rejects(
    client.query('DELETE FROM hot_ledger.ledger_entries WHERE user_id = $1', [user.id]),
    /Ledger journal entries are append-only/
  );
  await assert.rejects(
    client.query('TRUNCATE hot_ledger.ledger_entries'),
    /foreign key constraint|Ledger journal entries are append-only/
  );
  await assert.rejects(
    client.query('TRUNCATE hot_ledger.ledger_entries, hot_ledger.ledger_offsets'),
    /Ledger journal entries are append-only/
  );

  // 3. Measure exact real-time WAL bytes generated by 200 rate-limit updates when UNLOGGED vs LOGGED (migration 007 down & up)
  // Statement-scoped WAL (EXPLAIN ... WAL) so sibling test databases sharing one cluster in parallel CI cannot
  // inflate the figure the way the cluster-wide pg_current_wal_lsn() delta did.
  const statementWalBytes = async (offset: number) => {
    const { rows } = await client.query(
      `EXPLAIN (ANALYZE, WAL, FORMAT JSON)
       INSERT INTO hot_ledger.rate_limit_buckets AS b (bucket_key, count, window_end)
       SELECT 'wal-probe:' || g, 1, $1::bigint
       FROM generate_series(0, 24) AS g
       ON CONFLICT (bucket_key) DO UPDATE
       SET count = b.count + 1, window_end = EXCLUDED.window_end`,
      [Date.now() + 60_000 + offset]
    );
    return Number(rows[0]?.['QUERY PLAN']?.[0]?.Plan?.['WAL Bytes'] ?? 0);
  };

  // Warm up buckets first
  for (let i = 0; i < 25; i++) {
    await db.consumeRateLimit(`wal-probe:${i}`, 1000, 60_000, Date.now());
  }
  const unloggedWalDelta = await statementWalBytes(1000);

  const down007 = await readFile(resolve(__dirname, '../../migrations/007_unlogged_quotas_and_ledger_journal.down.sql'), 'utf8');
  const up007 = await readFile(resolve(__dirname, '../../migrations/007_unlogged_quotas_and_ledger_journal.sql'), 'utf8');

  const history = await db.getLedgerEntries(user.id);
  await client.query(down007);
  const afterDown = (
    await client.query(
      `SELECT (SELECT relpersistence FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
               WHERE n.nspname = 'hot_ledger' AND c.relname = 'rate_limit_buckets') AS quota_p,
              to_regclass('hot_ledger.ledger_entries') AS journal_tbl`
    )
  ).rows[0];
  assert.equal(afterDown.quota_p, 'p');
  assert.ok(afterDown.journal_tbl, 'rollback must preserve financial records');
  assert.deepEqual(await db.getLedgerEntries(user.id), history);

  // Warm up buckets after rollback to LOGGED so both measurements compare steady-state updates
  for (let i = 0; i < 25; i++) {
    await db.consumeRateLimit(`wal-probe:${i}`, 1000, 60_000, Date.now() + 500);
  }
  const loggedWalDelta = await statementWalBytes(2000);
  t.diagnostic(`rate_limit_buckets 25-row upsert WAL bytes: UNLOGGED=${unloggedWalDelta} B vs LOGGED=${loggedWalDelta} B`);
  assert.ok(
    loggedWalDelta > 0 && unloggedWalDelta <= loggedWalDelta * 0.25,
    `Expected UNLOGGED quota WAL (${unloggedWalDelta} B) <= 25% of LOGGED quota WAL (${loggedWalDelta} B)`
  );

  // Reapply migration 007 and confirm backfill restores exact journal parity on existing non-zero stock_accounts
  await client.query(up007);
  const reapplied = await db.verifyLedgerJournal();
  assert.equal(reapplied.discrepancyCount, 0, JSON.stringify(reapplied.discrepancies));
  assert.ok(reapplied.journalEntries >= 1);
  assert.deepEqual(await db.getLedgerEntries(user.id), history);
});
