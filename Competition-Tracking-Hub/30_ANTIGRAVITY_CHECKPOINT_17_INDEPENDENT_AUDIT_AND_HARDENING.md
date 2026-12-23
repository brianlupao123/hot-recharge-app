# Checkpoint 17 — Independent Audit of Checkpoints 14–16, Double-Entry Ledger Journal & Pilot Hardening

**Scope.** Independent verification of Codex Checkpoints 14–16 (`d81fb3a8`, `c72658ea`, `79d1cf1c`), followed by implementation and full verification of Antigravity's designated Checkpoint 17 scope on branch `feat/antigravity-checkpoint-17-ledger-and-hardening`:
1. Migration `007` (`UNLOGGED` `hot_ledger.rate_limit_buckets` + append-only `hot_ledger.ledger_entries` double-entry balance journal + reversible `.down.sql`).
2. Single-statement atomic journal writes and `verifyLedgerJournal()` parity auditing across both `PostgresLedgerStore` and `AtomicJsonLedgerStore`, wired into `/api/v3/admin/reconciliation`, restricted pilot opening, `server/ops/pilot-readiness.sql`, and `financialConcurrencyBenchmark.ts`.
3. Pre-debit `lookupIdempotency` `LedgerCheckoutError` mapping to `503 LEDGER_BUSY` (`phase: 'PRE_DISPATCH'`, `retryable: true`).
4. Cryptographic PIN field scrubbing (`pinHash`, `salt`, `pinIterations`) from `req.user`, returned `DbUser` objects, and PostgreSQL `users.data` JSONB; disabling `CANDIDATE_IDENTIFIERS` and `USR-AU-001` webhook fallbacks when `config.restricted === true`; redacted warning logging on deferred pending-transaction saves; JSON concurrency stress CI gate; and `README.md` metric alignment.

**Boundaries Honored.** `main` (`f66e29e56652e4122ce48ee0f6670b0d052836c7`), `pre-codex-baseline` (`fd135701b7d8f0f84c382592cf6cfeac3e3054a7`), `codex/checkpoint-16-postgres-capacity` (`79d1cf1c00ce2529bf6467a2a141174c09a37bf4`), `Competition-Tracking-Hub` documents `00`–`29`, and `docs/ROUND_1_EXECUTION_REGISTER.md` were left untouched. `server/.env` was never read, printed, loaded, modified, or staged. TLS certificate verification and all five HOT V3 Rule G4 behaviors remain enforced. **Live payments remain disabled.**

---

## 1. Independent Audit & Stress Verification of Codex Checkpoints 14–16 (`79d1cf1c`)

Before creating the Checkpoint 17 branch, Antigravity independently audited Codex commits `d81fb3a8d1c8ffff75657434deaf8164976d19ac` (CP14), `c72658ea4cf6b438a4ca9b3c6e4bc35c7b17bfea` (CP15), and `79d1cf1c00ce2529bf6467a2a141174c09a37bf4` (CP16):

- **Root-Cause Remediation Confirmed:**
  - *CP14 (`d81fb3a8`):* Eliminated the CP13 `1` unmatched order / `TLS handshake` failure by combining idempotency claim, pause check, pilot daily limit check, wallet debit, and durable `WALLET_DEBITED` order creation into one atomic local transaction (`claimWithDebit`), introducing bounded waiter-safe `PostgresCheckout`, and coalescing JSON ledger writes without losing durability.
  - *CP15 (`c72658ea`):* Collapsed multi-round-trip SQL operations into single-statement CTEs (`wallet_guard`, `place_order`, `wallet_delivery`), batched rate-limit bucket updates (`PostgresBatch`), and added `payment-recovery.cjs` across 60 interrupted orders.
  - *CP16 (`79d1cf1c`):* Batched nearby session user lookups, idempotency replay lookups, and system-control reads without cross-request balance caching; eliminated duplicate `stock_accounts` locking; bound opening TLS connections to their original waiter; and separated expired vs fresh JWT probes in the 1M-user restore harness.

- **Independent Gate & 27-Run Stress Reproduction on `79d1cf1c`:**
  - Six-stage `verify-codex-gate.ps1` passed cleanly (`212/212` server tests, `36/36` mobile tests, `0` skipped, `0` TypeScript errors, Judge QR Hub intact).
  - Executed **27 consecutive `financialConcurrencyBenchmark.ts` bursts** (`24` concurrent workers, `12` funded accounts, `120` reads, `120` recharge submissions including duplicates/declines/timeouts, `24` concurrent signed EcoCash webhook callbacks, and `2` recovery cycles = `2,916` unique expected orders across the 27 runs):

| Store & Configuration on `79d1cf1c` | Consecutive Runs | Orders Reconciled (`Delivered` / `Refunded`) | Mismatches / 5xx / Checkout Failures | Submission p95 Median (Range) ms | Webhook p95 Median (Range) ms | Submission Work |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| JSON (`AtomicJsonLedgerStore`) | 2 / 2 | 216 / 216 (`200` / `16`) | 0 / 0 / 0 | 533.32 (`448.80–617.83`) | 513.71 (`359.08–668.34`) | `41` snapshot writes |
| PostgreSQL 16 (`pool=20`, `prepared=false`) | 20 / 20 | 2,160 / 2,160 (`2,000` / `160`) | 0 / 0 / 0 | **901.72** (`600.23–1,990.28`; `17/20 < 1,500`) | 516.38 (`265.55–4,504.65`) | `873–990` SQL stmts |
| PostgreSQL 16 (`pool=8`, `prepared=true`) | 5 / 5 | 540 / 540 (`500` / `40`) | 0 / 0 / 0 | **761.44** (`568.75–1,669.07`; `4/5 < 1,500`) | 492.71 (`305.98–1,270.78`) | `926–982` SQL stmts |

- **Residual Gaps Identified on `79d1cf1c` for Checkpoint 17:**
  1. `hot_ledger.rate_limit_buckets` remained a `LOGGED` table, writing WAL on every throttled read/write request and competing with financial commits for fsync bandwidth under tight connection pools.
  2. Stock balance changes updated `stock_accounts.balance_cents` in place without an immutable double-entry `ledger_entries` journal proving `SUM(delta_cents) == balance_cents`.
  3. In `server/src/middleware/idempotency.ts`, `await database.store.lookupIdempotency(key)` inside `claimWithDebit` executed *outside* the `LedgerCheckoutError` `try/catch`, so a connection-checkout timeout during the initial replay lookup fell through to HTTP `500` instead of `503 LEDGER_BUSY` (`PRE_DISPATCH`).
  4. `DbUser` objects attached to `req.user`, returned by `getUserById`/`registerUser`/`authenticateUser`, and stored inside PostgreSQL `hot_ledger.users.data` JSONB still carried `pinHash`, `salt`, and `pinIterations`.
  5. `CANDIDATE_IDENTIFIERS` personal-email login routing and `providerEventProcessor` webhook fallback to demo account `USR-AU-001` were still reachable if `restricted` mode were enabled.

---

## 2. Checkpoint 17 Engineering Changes

### 2.1 Migration `007`: `UNLOGGED` Quota Buckets & Append-Only Double-Entry Ledger Journal
- **Forward & Rollback Migrations:** Added `server/migrations/007_unlogged_quotas_and_ledger_journal.sql` and `server/migrations/007_unlogged_quotas_and_ledger_journal.down.sql`.
- **`UNLOGGED` Rate-Limit Buckets:** Converted ephemeral `hot_ledger.rate_limit_buckets` to `UNLOGGED` (`relpersistence = 'u'`). Measured via `pg_current_wal_lsn()` / `pg_wal_lsn_diff()` across 200 steady-state bucket updates on PostgreSQL 16 (`fsync=on`, `synchronous_commit=on`, `full_page_writes=on`):
  - **`UNLOGGED`: `2,432` bytes** vs **`LOGGED`: `34,384` bytes** — a **`92.9%` (`14.1×`) reduction in quota WAL bytes**, while keeping `hot_ledger.ledger_entries` and `hot_ledger.audit_logs` strictly `LOGGED` (`relpersistence = 'p'`).
- **Immutable Double-Entry Journal (`hot_ledger.ledger_entries`):**
  - Records every balance movement (`OPENING_FLOAT`, `DEPOSIT`, `RECHARGE_DEBIT`, `ORDER_REFUND`, `ADJUSTMENT`) with `entry_key` (`UNIQUE`), `user_id`, `account_type_id`, `currency`, signed integer `delta_cents`, `balance_after_cents`, `reference_type`, `reference_id`, `created_at`, and `metadata`.
  - Protected by `BEFORE UPDATE OR DELETE` and `BEFORE TRUNCATE` triggers raising `Ledger journal entries are append-only`.
  - Backfills deterministic `OPENING_FLOAT` entries for any pre-existing non-zero `stock_accounts` rows when applying migration `007` (and on legacy JSON ledgers missing `ledgerEntries`), without mutating snapshots that already contain `ledgerEntries`.
- **Zero Extra Round-Trips or Snapshot Writes:**
  - On PostgreSQL, journal inserts execute *inside* the existing single-statement CTEs (`insertUserSql`, `adjustStockAccountSql` `write_stock`, and `debitWalletAndCreateOrder` `place_order`).
  - On JSON, journal appends execute inside the single in-memory transaction/draft mutation (`41` snapshot writes in `financialConcurrencyBenchmark.ts`, unchanged from CP16).
- **Reconciliation & Pilot Release Gating (`verifyLedgerJournal`):**
  - Computes `SUM(delta_cents)` per `(user_id, account_type_id)` and flags any mismatch against `stock_accounts.balance_cents` (or missing accounts / negative balances).
  - Surfaced in `GET /api/v3/admin/reconciliation` (`journal`), enforced in `POST /api/v3/admin/controls/pilot` (blocks unpausing a restricted pilot if `journal.discrepancyCount !== 0`), and embedded into Report #3 (`journal_discrepancies`) and Report #5 (`journal_cents`) of `server/ops/pilot-readiness.sql` (preserving the exact 5-`SELECT` preflight contract). Kept out of periodic `/api/v3/admin/metrics` polling so 1M-user fleets never scan 4M rows on health scrapes.

### 2.2 Pre-Debit `lookupIdempotency` Checkout Resilience
- Wrapped `database.store.lookupIdempotency(key)` inside `claimWithDebit`'s pre-debit `try/catch` in `server/src/middleware/idempotency.ts`.
- Any non-TLS-certificate `LedgerCheckoutError` during initial replay lookup now returns HTTP `503` (`code: 'LEDGER_BUSY'`, `phase: 'PRE_DISPATCH'`, `retryable: true`, `Retry-After: 5`) with zero claim, zero order, and zero debit, allowing safe retry with the exact same `agentReference`.

### 2.3 PIN Secret Scrubbing, Restricted Demo-Alias Blocking & CI Hardening
- **`withoutPinSecrets` Scrubbing:** Stripped `pinHash`, `salt`, and `pinIterations` from `req.user` (`authenticate.ts`), `getUserById`, `registerUser`, `authenticateUser`, and PostgreSQL `hot_ledger.users.data` JSONB while keeping dedicated `pin_hash`, `pin_salt`, and `pin_iterations` columns in `hot_ledger.users` for `findUserByIdentifier` authentication.
- **Restricted-Mode Demo Isolation:** Disabled `CANDIDATE_IDENTIFIERS` personal-email login routing to `USR-AU-001` in both `PostgresLedgerStore` and `AtomicJsonLedgerStore` (`allowDemoAliases: !config.restricted`) and disabled `USR-AU-001` fallback in `providerEventProcessor.ts` whenever `config.restricted === true`.
- **Observability & CI:** Added redacted warning logging in `RechargeService.submit` if `saveTransaction(pendingTx)` defers to durable order recovery; added `financialConcurrencyBenchmark.ts --json` to `.github/workflows/server-ci.yml`; updated stale test/migration/Hub references in `README.md`.

---

## 3. Checkpoint 17 Verification Results

### 3.1 Automated Test & Release Gates
- **Full 6-Stage Release Gate (`verify-codex-gate.ps1 -WithWebBuild`):** **PASSED**
  - Stage 1 (Secret, baseline immutability & hygiene): **OK**
  - Stage 2 (Server TypeScript `tsc --noEmit` + `npm run build`): **0 errors**
  - Stage 3 (Server automated suite): **`223/223` passed** (`0` failed, `0` skipped; includes `17/17` `suite.test.ts` and `11/11` new `checkpoint17JournalAndHardening.test.ts` subtests across JSON & PostgreSQL 16)
  - Stage 4 (Mobile TypeScript `tsc --noEmit`): **0 errors**
  - Stage 5 (Mobile behavioral, MVVM, WCAG & safe-area guards): **`36/36` passed** (`0` failed, `0` skipped)
  - Stage 6 (Expo static web bundle + `verify-web-origin.cjs` + Judge APK QR Hub): **OK** (`Verified web gateway in index-3d38c81ea2512fafa39da7e9476d621f.js`)
- **Pilot TLS & 5-Report Readiness SQL (`node scripts/verify-pilot-tls.cjs --rehearse`):** **PASSED** (`compiled: true`, `lockedBoots: 2`, `readinessReports: 5`, `journal_discrepancies: 0`, `version: 16.15`, `tls: TLSv1.3`, `untrustedRejected: true`, `trustedReady: true`)
- **Stopped-Writer Backup/Restore & 60-Order Replay (`node scripts/locked-capacity/payment-recovery.cjs`):** **PASSED**
  - JSON: byte-identical snapshot restore (`49 ms` restore, `124 ms` replay, `60` replayed, `48` dispatches, `12` undispatched refunds, `24` held -> `12` settled + `12` refunded, `0` outstanding, `USD 8` each)
  - PostgreSQL 16: **`16/16` fingerprinted tables matched** including `hot_ledger.ledger_entries` (`15,509 ms` restore, `288 ms` replay, `60` replayed, `48` dispatches, `0` outstanding, `USD 8` each)
- **Payment Roundtrip, Provider Simulator & Locked-Capacity Unit Suites:**
  - `verify-payment-roundtrip.cjs`: **`5/5`** scenarios passed on JSON and **`5/5`** on PostgreSQL
  - `provider-simulator.cjs`: **`6/6`** TLS 1.3 cases (`accepted`, `declined`, `lost-ack`, `late-decline`, `non-json`, `unavailable`) passed with `1` POST each
  - `traffic.test.cjs`, `resilience.test.cjs`, `compare-trials.test.cjs`: **`18/18` passed** (`0` failed)

### 3.2 Post-Change Concurrency Stress & Double-Entry Journal Parity (`12/12` Runs)

| Post-CP17 Store & Mode | Runs | Orders (`Delivered` / `Refunded`) | Journal Entries / Discrepancies | Mismatches / 5xx / Checkout Failures | Submission p95 Median (Range) ms | Submission p99 Median (Range) ms | Webhook p95 Median (Range) ms | Submission Work |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| JSON (`AtomicJsonLedgerStore`) | 2 / 2 | 216 (`200` / `16`) | `154` / **`0`** | 0 / 0 / 0 | 552.27 (`316.51–788.03`) | 556.80 (`323.18–790.41`) | 610.65 (`116.60–1,104.69`) | `41` snapshot writes |
| PostgreSQL 16 (`pool=20`, `prepared=false`) | 5 / 5 | 540 (`500` / `40`) | `154` / **`0`** | 0 / 0 / 0 | **881.74** (`612.88–1,364.37`; `5/5 < 1,500`) | **967.45** (`681.28–1,522.47`) | **358.19** (`228.00–621.96`) | `884–968` SQL stmts |
| PostgreSQL 16 (`pool=8`, `prepared=true`) | 5 / 5 | 540 (`500` / `40`) | `154` / **`0`** | 0 / 0 / 0 | **442.43** (`233.23–662.01`; `5/5 < 670`) | **530.74** (`268.16–697.67`) | **228.05** (`194.91–593.49`) | `927–1,000` SQL stmts |

---

## 4. Changed-File Manifest (`feat/antigravity-checkpoint-17-ledger-and-hardening`)

- `.github/workflows/server-ci.yml`
- `Competition-Tracking-Hub/30_ANTIGRAVITY_CHECKPOINT_17_INDEPENDENT_AUDIT_AND_HARDENING.md`
- `README.md`
- `server/migrations/007_unlogged_quotas_and_ledger_journal.sql`
- `server/migrations/007_unlogged_quotas_and_ledger_journal.down.sql`
- `server/ops/pilot-readiness.sql`
- `server/src/domain/entities/ledger.ts`
- `server/src/infrastructure/persistence/atomicJsonLedgerStore.ts`
- `server/src/infrastructure/persistence/configuredLedgerStore.ts`
- `server/src/infrastructure/persistence/ledgerStore.ts`
- `server/src/infrastructure/persistence/postgresLedgerStore.ts`
- `server/src/middleware/authenticate.ts`
- `server/src/middleware/idempotency.ts`
- `server/src/modules/admin/controller.ts`
- `server/src/modules/admin/routes.ts`
- `server/src/modules/fiscal/providerEventProcessor.ts`
- `server/src/modules/recharges/service.ts`
- `server/src/services/database.ts`
- `server/tests/integration/checkpoint17JournalAndHardening.test.ts`
- `server/tests/perf/financialConcurrencyBenchmark.ts`

---

## 5. Honest Tiered Readiness Assessment

| Deployment Tier | Status | Basis & Remaining Blockers |
| --- | --- | --- |
| **1. Competition Demonstration** | **READY** | All Round 1 HOT V3 criteria, 5 Rule G4 quirks, 4 regulatory StockAccounts, ProductID 100, ZESA/MNO/TelOne/Nyaradzo/PIN flows, uniform 11-screen MVVM, WCAG Dark/Sunlight themes, and `277` automated tests (`223` server + `36` mobile + `18` capacity) pass cleanly. *(Refresh EAS preview APK before its 30 Dec 2026 URL expiry if needed for judges.)* |
| **2. Local Sandbox Testing** | **READY** | Disposable PostgreSQL 16 (TLS 1.3) and atomic JSON stores pass `39/39` total stress runs (`27` pre-CP17 + `12` post-CP17 = `4,212/4,212` orders reconciled, `0` mismatches, `0` double-entry journal discrepancies), migration `001`–`007` rollback rehearsals, and stopped-writer backup/restore drills. |
| **3. Controlled Real-Money Pilot** | **BLOCKED (External & Operational Gates)** | Software financial integrity, atomic claim+debit+order+journal, TLS 1.3 enforcement, secret scrubbing, and locked-by-default pilot controls are verified locally. Remains **BLOCKED** until: (a) paid managed PostgreSQL 16 with automated backups/PITR replaces the expiring Render Free DB, (b) separated-host staging passes the 2-hour endurance & before/after restore capacity confirmation, (c) physical Android API 24+/low-RAM device testing is completed over authorized USB ADB with a fresh signed APK (`> v4`), and (d) HOT Recharge operator float + Hub 19 sign-offs are recorded. |
| **4. Public Production Launch** | **NOT READY** | External payment collection rails (EcoCash, OneMoney, InnBucks, ZimSwitch Card) and live ZIMRA FDMS fiscalization intentionally remain fail-closed (`503`) pending formal merchant/regulator API contracts, sandbox credentials, and production settlement SLAs. |
| **5. Nationwide Million-User Deployment** | **NOT READY** | `1,000,000`-user schema, backup/restore (`16/16` tables), and two-gateway `1,000`-session pre-restore read holds are verified locally, but single-laptop resource contention prevented matching `250`-session post-restore read holds (`afterRestore=25` in Hub 29), and multi-node horizontal fleet sizing, PgBouncer pooling, and multi-AZ failover have not yet been benchmarked on separated cloud infrastructure. |

**Live transactions remain disabled (`HOT_PILOT_ENABLED=false`).**
