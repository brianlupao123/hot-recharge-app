# Antigravity Production Readiness, Financial Integrity & National Scalability Ledger
## Checkpoint 4 Implementation Record (`BATCH-8` through `BATCH-12`)

- **Workspace:** `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app`
- **Handover Source:** `ANTIGRAVITY-CHECKPOINT-4.md`
- **Pre-Checkpoint-4 Baseline (`main`):** `a645cd9f4f92801a2154da66533e0f769a1568d7`
- **Execution Branch:** `feat/antigravity-production-readiness`
- **Protected Documents (`00`..`12`, `docs/ROUND_1_EXECUTION_REGISTER.md`) Mutated?** `NO — 100% untouched`
- **Secrets (`server/.env`) Touched, Read, or Loaded?** `NO`

---

## 1. Baseline Verification (`Pre-BATCH-8`)

- **Branch created:** `feat/antigravity-production-readiness` from `a645cd9f4f92801a2154da66533e0f769a1568d7`
- **Baseline Gate (`.\scripts\verify-codex-gate.ps1`):** `PASS`
  - Server TypeScript: `0` errors
  - Server Automated Tests: `67/67` passed (`0` failures, `0` skipped; includes `suite.test.ts` `17/17`, `architectureBoundaries.test.ts`, `routeWiring.test.ts`)
  - Mobile TypeScript: `0` errors
  - Mobile Guards: `9/9` passed (`mvvmArchitectureGuard.test.mjs`, `wcagContrastAndSafeAreaGuard.test.mjs`)
  - Web Judge QR Hub (`dist/download.html`, `dist/apk-qr.png`): `VERIFIED`

---

## 2. Batch Execution & Evidence Log (`BATCH-8` – `BATCH-12`)

### `BATCH-8` — Financial Integrity, Customer Protection & Purchase Review (`DONE`)
- **Commit SHA:** `e8aac2ea2b74c5fe1a5d9be880cb0263202d2e0d`
- **Commit Subject:** `feat(batch-8): enforce payment truth, customer verification binding, and resumable batch safety`
- **Reproducible Pre-Fix Failures Verified:** Confirmed live `HotRechargeV3Adapter.verifyCustomer` fell back to fabricated valid meters (`actual: true !== false`), fresh agent sales/commissions lacked dated zero counts, and mobile behavioral scenarios failed before implementation.
- **Key Engineering Changes:**
  - **Server (`hotRechargeV3Adapter.ts`, `modules/recharges/routes.ts`):** Blocked live customer verification fallback to fabricated directory records (`400/404/422` $\rightarrow$ `isValid: false`; upstream outage $\rightarrow$ `503` service unavailable). Added Harare-dated `todaySalesCount`, `pendingCount`, `tillNumber`, and settled-only `commissionsEarnedUsd` / `commissionsEarnedZig` (`0` for fresh/pending/failed orders).
  - **Mobile Domain (`purchaseOutcome.ts`, `verificationTracker.ts`, `batchPlan.ts`, `rechargeFormModel.ts`, `entities/recharge.ts`):** Canonicalized `DRAFT`, `QUEUED_OR_UNCERTAIN`, `RESERVED`, `DELIVERED`, `FULFILLMENT_PENDING`, and `DECLINED` outcomes; preserved `0 kWh` vs `Unavailable`; bound recipient verification monotonically (`requestId` + `{productId, target, currency}`) discarding late responses; required explicit `paymentMethod` in `DebitReview`; added minor-unit batch validation (`$5` + blank rejected cleanly) and idempotent resumable batch execution.
  - **Mobile Data & Presentation (`rechargeRepository.ts`, `PreDebitConfirmModal.tsx`, `TokenSuccessModal.tsx`, `VaultTokenCard.tsx`, `FiscalInvoiceCard.tsx`, `MeterVerificationCard.tsx`, `MeterFleetItem.tsx`, `ExecutiveSpeedBar.tsx`, ViewModels & Screens):** Decoupled Vault write failures (`storageSaved: false`, `storageWarning`) from confirmed server debits; distinguished `SERVER_VERIFIED`, `LOCAL_CACHE`, and `NOT_FOUND_ON_SERVER` in Vault audits; removed all fabricated fallback tokens (`4921-...`), fake `114.5 kWh`, fake `19` sales / `$540.25` float, and prefilled sample phone/meter charges.
- **Gate Result (`.\scripts\verify-codex-gate.ps1`):** `PASS` (`69/69` server tests, `16/16` mobile guard & behavioral tests, `0` TypeScript errors, QR hub intact).


---

### `BATCH-9` — PostgreSQL & National Scalability (`DONE`)
- **Commit SHA:** `7b83404820060745bd6245b7c36f502c72195011`
- **Commit Subject:** `feat(batch-9): add scoped PostgreSQL persistence, bounded caches, and adaptive polling`
- **Migration Added (Additive & Reversible):**
  - `server/migrations/002_scoped_concurrency_and_orders.sql` & `.down.sql`: creates `hot_ledger.fiscal_invoice_seq`, `idempotency.expires_at` + index, functional case-insensitive `users` indexes (`lower(email)`, `lower(phone)`), composite transaction indexes (`(user_id, status, timestamp DESC, id DESC)`, `(account_type_id, status, currency)`, `(user_id, product_id, timestamp DESC)`), `reservations_status_expires_idx`, `audit_logs_ts_idx`, and `hot_ledger.rate_limit_buckets`.
- **Key Engineering Changes:**
  - **Scoped Persistence & Concurrency (`ledgerStore.ts`, `postgresLedgerStore.ts`, `atomicJsonLedgerStore.ts`, `database.ts`, `idempotency.ts`):** Eliminated full-ledger `load()` snapshot reads/writes from all runtime routes (`store.getFullLoadCount() === 0`). Added indexed lookups (`UNION ALL` index scans), SQL pagination (`limit`/`offset`/`from`/`to`), SQL aggregations (`getUserAgentMetrics`, `getReconciliationSummary`, `getStats`, `getUserFleetMeters`), row-level `FOR UPDATE` locking on `stock_accounts (user_id, account_type_id)`, and advisory-locked ordered migration bootstrapping (`pg_advisory_xact_lock(948201)`). Fixed Windows multi-handle `AtomicJsonLedgerStore` path queueing and rename retry safety.
  - **Bounded Memory & Async PIN Workers (`pinCrypto.ts`, `hotRechargeV3Adapter.ts`):** Added `hashPinAsync` / `verifyPinAsync` with a bounded worker pool (`16` concurrent slots, `500` queued cap, executed outside DB transaction locks) and bounded `HotRechargeV3Adapter` caches (`2,000` transactions / `64` stock balances).
  - **Readiness, Carrier-IP Fairness & Adaptive Backoff (`admin/routes.ts`, `rateLimiter.ts`, `app.ts`, `router.ts`, `apiClient.ts`, `connectivityPolicy.ts`, `useConnectivity.ts`, `ConnectivityBanner.tsx`):** Separated synchronous liveness (`/api/health`) from DB-checked readiness (`/api/ready`, returning `200 READY` or `503 DEGRADED`). Scoped `/api/v3` rate limiting per verified JWT subject (`user:<subId>`) with PostgreSQL-backed `rate_limit_buckets` shared across gateway instances while keeping unauthenticated auth routes IP-scoped. Replaced fixed `20s` mobile health polling with `60s–300s` jittered exponential backoff probing `/api/ready`, honoring `429 Retry-After` as `throttled` (never misreported as `offline`).
- **Verification Evidence (`.\scripts\verify-codex-gate.ps1`):** `PASS`
  - **Server TypeScript (`npx tsc --noEmit`):** `0` errors
  - **Server Tests (`npm test`):** **`71/71` passed** (`0` failures, `0` skipped; includes `tempPostgres.ts` bootstrapping real disposable PostgreSQL 16.15 multi-instance idempotency, balance row locking, `EXPLAIN` index scan verification, 108-row SQL analytics/pagination, `002.down.sql` rollback/re-apply, and `fullLoadCount === 0`)
  - **Mobile TypeScript (`npx tsc --noEmit`):** `0` errors
  - **Mobile Tests (`npm test`):** **`19/19` passed** (`0` failures, `0` skipped; includes `batch9Connectivity.test.ts` + MVVM + WCAG guards)
  - **QR Hub Assets:** Intact


---

### `BATCH-10` — Durable Payment Orders, Wallet/Float Separation & Recovery (`DONE`)
- **Commit SHA:** `764cbd91dfb5e5d68f8ba8ddf1f58c74ced76164`
- **Commit Subject:** `feat(batch-10): implement durable payment orders, wallet-float separation, and recovery worker`
- **Migration Added (Additive & Reversible):**
  - `server/migrations/003_payment_orders_and_recovery.sql` & `.down.sql`: creates `hot_ledger.payment_orders`, `hot_ledger.provider_events`, and `hot_ledger.recovery_exceptions` with foreign keys, status check constraints, and indexed lookups (`user_id`, `status`, `provider_reference`, `recharge_reference`, `resolved`).
- **Key Engineering Changes:**
  - **Wallet vs. Operator Float Separation & Zero Live Free Credit (`services/database.ts`, `modules/accounts/routes.ts`, `modules/serviceContext.ts`):** New live/production registrations initialize `$0.00 / 0.00 ZiG` spendable balances (`seedDemoRegistrationFloat` active only in uncredentialed non-production sandbox). Authenticated non-operator customers calling `/api/v3/account/balance` receive `balanceSource: 'CUSTOMER_WALLET'` from their own 4 wallet balances rather than operator HOT V3 float or sandbox utility balances.
  - **Payment Order Lifecycle & Auto-Refund Accounting (`modules/recharges/service.ts`, `schema.ts`, `postgresLedgerStore.ts`, `atomicJsonLedgerStore.ts`):** Authenticated `/recharge` atomically debits exact currency wallet (`USD` vs `ZiG` strictly independent) and persists `WALLET_DEBITED` `DbPaymentOrder` prior to upstream submission; upstream `FAILED` triggers immediate single-use `refundOrderToWallet` (`wallet_refunded = true`, `REFUND_ISSUED` audit), while `PENDING` holds funds until confirmed.
  - **Payment Provider Registry, Callback Deduplication & Late-Expiry Protection (`paymentProviderRegistry.ts`, `recharges/routes.ts`, `fiscal/webhooks.ts`):** Added `/api/v3/payments/methods`; unconfigured live providers (`InnBucks`, `Card`, uncredentialed `EcoCash`/`OneMoney`) honestly return `503` instead of simulating live settlement. Webhook handlers deduplicate callbacks (`provider_events`), fulfill active reservations without leaving duplicate spendable deposits, audit `CONFLICTING_PROVIDER_CALLBACK`, and convert `LATE_PAYMENT_AFTER_EXPIRY` callbacks into audited customer wallet refunds instead of fulfilling expired recharges.
  - **Background Recovery & Mobile Pre-Send Stability (`recoveryWorker.ts`, `server.ts`, `rechargeRepository.ts`, `hotV3RemoteDataSource.ts`):** Added `RechargeRecoveryWorker` expiring stale 15-minute reservations, resolving `PENDING`/`WALLET_DEBITED` crash-interrupted orders, and refunding confirmed upstream failures. Mapped `'ZimSwitch Card'` $\rightarrow$ `'Card'`, persisted pre-send `agentReference` prior to submit, and ensured HTTP `409` outbox entries reconcile cleanly without blocking later items.
- **Verification Evidence (`.\scripts\verify-codex-gate.ps1`):** `PASS`
  - **Server TypeScript (`npx tsc --noEmit`):** `0` errors
  - **Server Tests (`npm test`):** **`72/72` passed** (`0` failures, `0` skipped; includes `batch10PaymentLifecycleAndRecovery.test.ts` and `postgresConcurrencyAndScale.test.ts` against real PostgreSQL 16.15 + `003.down.sql` rollback)
  - **Mobile TypeScript (`npx tsc --noEmit`):** `0` errors
  - **Mobile Tests (`npm test`):** **`21/21` passed** (`0` failures, `0` skipped; includes `batch10OrderRecovery.test.ts`)
  - **QR Hub Assets:** Intact

---

### `BATCH-11` — Offline Privacy, Encrypted Vault Storage, Shared-Device Safety & Full-History Analytics (`DONE`)
- **Commit SHA:** `39b1774aea411f49e7cc37dca45d78cfb951c273`
- **Commit Subject:** `feat(batch-11): enforce per-account encrypted vault isolation and server-backed historical analytics`
- **Key Engineering Changes:**
  - **Session & Shared-Device Identity Isolation (`session.ts`, `secureSessionStore.ts`, `authRepository.ts`, `WalletContext.tsx`, `meterFleetStorage.ts`, `rechargeRepository.ts`):** Added explicit `SessionMode` (`authenticated` | `preview` | `offline_local`) and `tokenExpired` state; fixed `401` `expireSession` so expired JWTs keep `acct:<user.id>` scope (never falling back to `'preview'`) while halting outbox replay until re-authenticated; fixed `PREVIEW_USER.id` collision (`mode: 'preview'`); enforced `'signed_out'` empty reads/blocked writes; cleared wallet balances and StockAccounts immediately on logout; linked offline PIN login to the synced server account scope and re-verified session ownership before each queued outbox item.
  - **Encrypted Per-Account Vault & Crash-Safe Storage (`protectedVaultCipher.ts`, `vaultStorage.ts`, `localStorage.ts`, `ts-loader.mjs`):** Implemented Hermes/Android-API-24-compatible SHA-256 CTR + HMAC-SHA256 authenticated encryption (`enc:v1:`) keyed per account in `expo-secure-store`, ensuring raw `AsyncStorage` entries and `:bak` shadow backups never store plaintext 20-digit ZESA tokens or PINs on native platforms, denying cross-account decryption, supporting `vaultStorage(scope).purge()`, and omitting persistent plaintext tokens/PINs when `SecureStore` is unavailable (e.g., Web) without claiming hardware encryption. Added `:bak` shadow backup recovery on primary JSON corruption or interrupted low-storage writes.
  - **Authoritative Server Analytics (>100 Transactions) & Honest Fiscal Metadata (`ledgerStore.ts`, `postgresLedgerStore.ts`, `atomicJsonLedgerStore.ts`, `recharges/routes.ts`, `hotV3RemoteDataSource.ts`, `rechargeRepository.ts`, `fiscal.ts`, `zimraFiscal.ts`):** Replaced capped client-side `100`-row fallback math with full-history SQL/store aggregates across all settled rows (`zesaTotalUsd`, `airtimeTotalUsd`, `bundlesTotalUsd`, `teloneTotal`, `nyaradzoTotal`, `monthlySavingsLifeline`, `topMeter`) with optional date-range filtering and `TransportError`-only offline fallback (`isPartialOffline: true`). Added explicit `fdmsConfigured`, `complianceStatus`, `gatewayVerificationPath`, and `regulatoryNotice` to fiscal invoice outputs while preserving existing `qrCodeUrl` format.
- **Verification Evidence (`.\scripts\verify-codex-gate.ps1`):** `PASS`
  - **Server TypeScript (`npx tsc --noEmit`):** `0` errors
  - **Server Tests (`npm test`):** **`74/74` passed** (`0` failures, `0` skipped; includes `batch11AnalyticsAndFiscalHonesty.test.ts` validating `115` settled transactions + failed/pending/user-B isolation + date-range filters on both JSON store and PostgreSQL 16.15, plus honest FDMS status)
  - **Mobile TypeScript (`npx tsc --noEmit`):** `0` errors
  - **Mobile Tests (`npm test`):** **`26/26` passed** (`0` failures, `0` skipped; includes `batch11PrivacyAndIsolation.test.ts` verifying SHA-256/HMAC vectors, native ciphertext/cross-account MAC rejection, Web non-plaintext omission, shared-device User A/logout/User B/Preview/`401` isolation, `:bak` recovery, `QuotaExceededError` preservation, and `115`-tx server analytics)
  - **QR Hub Assets:** Intact

---

### `BATCH-12` — Production Operations, DR Rehearsal, Kill-Switch & 10M-Row Scale Benchmarks (`DONE`)
- **Commit SHA:** `d73f8daad3f8e9e0bce1afa4bdf17dda6c73cebd`
- **Commit Subject:** `feat(batch-12): add operational kill-switch, DR backup rehearsal, CI Postgres, and 10M-row scale benchmarks`
- **Migration Added (Additive & Reversible):**
  - `server/migrations/004_operational_controls_and_metrics.sql` & `.down.sql`: creates singleton `hot_ledger.system_controls` (`purchases_paused`, `pause_reason`, `updated_at`, `updated_by`) seeded to `purchases_paused = false`.
- **Key Engineering Changes:**
  - **Emergency Purchase Pause Kill-Switch & Operational Metrics (`ledgerStore.ts`, `postgresLedgerStore.ts`, `atomicJsonLedgerStore.ts`, `database.ts`, `recharges/service.ts`, `recharges/routes.ts`, `admin/routes.ts`):** Reconcilers can toggle `POST /api/v3/admin/controls/purchases` (guarded by `requireSession` + `isReconciler`, emitting an immutable audit log entry) to pause new purchases (`503` across `/recharge`, `/recharge/reserve`, `/recharge/batch`, and `/payments/initiate`) while keeping `/transactions/*`, `/webhooks/*`, `RechargeRecoveryWorker` auto-refunds/reconciliation, and `/admin/reconciliation` operational. `GET /api/v3/admin/metrics` exposes `pendingTransactions`, `stalePendingOver5m`, `activeReservations`, `unresolvedRecoveryExceptions`, database readiness, and actionable alerts (`DATABASE_DEGRADED`, `PURCHASES_PAUSED`, `UNRESOLVED_RECOVERY_EXCEPTIONS`, `STALE_PENDING_TRANSACTIONS`).
  - **TLS CA Root Pinning & CI Postgres 16 (`server/src/config/index.ts`, `.github/workflows/server-ci.yml`):** Added validated PEM loading for `PGSSLROOTCERT` / `DATABASE_SSL_CA_FILE` and configured GitHub Actions `server-ci.yml` with a live `postgres:16-alpine` service container (`TEST_POSTGRES_URL`).
  - **DR Backup/Restore Suite & Operations Runbook (`batch12DisasterRecoveryAndControls.test.ts`, `scaleBenchmark.ts`, `tempPostgres.ts`, `docs/PRODUCTION_OPERATIONS_AND_DR_RUNBOOK.md`):** Verified real `pg_dump` $\rightarrow$ `createdb` $\rightarrow$ `psql -v ON_ERROR_STOP=1` restoration preserving exact USD/ZiG balances, transactions, payment orders, fiscal signatures, and immutable `audit_logs` triggers; verified multi-instance gateway timeout recovery (`PENDING` $\rightarrow$ single wallet refund), migration `004` `.down.sql` rollback/re-apply, and `render.yaml` Free-plan audit.
- **Final Gate (`powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild`):** `PASS`
  - **Secret / Hygiene / Protected Baseline Checks:** `PASS`
  - **Server TypeScript (`npx tsc --noEmit`):** `0` errors
  - **Server Tests (`npm test`):** **`76/76` passed** (`0` failures, `0` skipped; includes PG16 `BATCH-9`, `BATCH-10`, `BATCH-11`, `BATCH-12` integration/DR/rollback suites + `suite.test.ts` `17/17` + `routeWiring.test.ts` + `architectureBoundaries.test.ts`)
  - **Mobile TypeScript (`npx tsc --noEmit`):** `0` errors
  - **Mobile Tests (`npm test`):** **`26/26` passed** (`0` failures, `0` skipped; includes `batch8`–`batch11` behavioral suites + MVVM & WCAG guards)
  - **Expo Web Export (`npm run build:web`) & Judge QR Hub (`dist/download.html`, `dist/apk-qr.png`):** `PASS`

---

## 3. Exact Commit History (`feat/antigravity-production-readiness`)

| Stage | Commit SHA | Subject |
| :--- | :--- | :--- |
| Baseline (`main`) | `a645cd9f4f92801a2154da66533e0f769a1568d7` | `chore(release): point download hub to versionCode 4 Render-backed APK build` |
| `BATCH-8` | `e8aac2ea2b74c5fe1a5d9be880cb0263202d2e0d` | `feat(batch-8): enforce payment truth, customer verification binding, and resumable batch safety` |
| `BATCH-9` | `7b83404820060745bd6245b7c36f502c72195011` | `feat(batch-9): add scoped PostgreSQL persistence, bounded caches, and adaptive polling` |
| `BATCH-10` | `764cbd91dfb5e5d68f8ba8ddf1f58c74ced76164` | `feat(batch-10): implement durable payment orders, wallet-float separation, and recovery worker` |
| `BATCH-11` | `39b1774aea411f49e7cc37dca45d78cfb951c273` | `feat(batch-11): enforce per-account encrypted vault isolation and server-backed historical analytics` |
| `BATCH-12` | `d73f8daad3f8e9e0bce1afa4bdf17dda6c73cebd` | `feat(batch-12): add operational kill-switch, DR backup rehearsal, CI Postgres, and 10M-row scale benchmarks` |

---

## 4. Empirical PostgreSQL 16.15 Progressive Scale Benchmark Results

Measured directly via `server/tests/perf/scaleBenchmark.ts` against isolated disposable PostgreSQL `16.15` on Windows local storage (all temporary PG data cleaned up cleanly afterward; `56.36 GB` free on `D:`):

| Metric | Tier 1 (`10k` / `100k`) | Tier 2 (`100k` / `1M`) | Tier 3 (`1M` / `10M`) |
| :--- | :---: | :---: | :---: |
| Accounts (`users`) | `10,000` (+1 seed) | `100,000` (+1 seed) | **`1,000,001`** |
| Transactions | `100,000` (+2 seed) | `1,000,000` (+2 seed) | **`10,000,002`** |
| Database Size | `97.92 MB` | `870.19 MB` | **`7,925.08 MB` (`7.74 GB`)** |
| Login by `lower(phone)` (`EXPLAIN ANALYZE`) | `0.04 ms` | `0.97 ms` | **`2.24 ms`** (`Index Scan`) |
| Transaction by `agent_reference` (`EXPLAIN ANALYZE`) | `0.04 ms` | `1.35 ms` | **`1.83 ms`** (`Index Scan`) |
| Paginated user history `LIMIT 50` (`EXPLAIN ANALYZE`) | `0.14 ms` | `1.54 ms` | **`14.08 ms`** (`Limit`) |
| Scoped balance lookup (`EXPLAIN ANALYZE`) | `0.04 ms` | `2.57 ms` | **`1.70 ms`** (`Index Scan`) |
| `getUserAgentMetrics` full-history aggregation | `187.54 ms` | `726.04 ms` | **`410.03 ms`** |

**Tier 3 (`1,000,001` users / `10,000,002` tx) Concurrent Load, Fault Isolation & Idempotency Measurements:**
- **24-Worker Month-End ZESA + Paginated Read Surge (`240` ops):** **`52.06 TPS`**, `p50 = 239.94 ms`, `p95 = 1,760.59 ms`, `p99 = 1,926.77 ms`, **`0%` errors**, `115.51 MB` Node RSS, `1,953 ms` user / `578 ms` sys CPU, `balanceInvariantsVerified = true`.
- **Degraded Upstream Fault Isolation (`350 ms` latency + `25%` 503s):** `/api/ready` read probe `p95 = 78.93 ms` (isolated from degraded writes `p95 = 850.15 ms`).
- **Reconnection Storm Idempotency (`40` concurrent burst calls across `10` unique keys):** `$20.00` expected debit = **`$20.00` actual debit** (`0` double charges).

---

## 5. Readiness Assessment Across Deployment Stages

| Stage | Verdict | Rationale |
| :--- | :--- | :--- |
| **1. Competition Demonstration** | **READY** | Passes `76/76` server tests, `26/26` mobile tests, Expo web build, Judge QR Hub, and Android API 24 compatibility cleanly. |
| **2. Controlled Sandbox Testing** | **READY** | Verified multi-instance PG16 concurrency, wallet/float isolation, `RechargeRecoveryWorker` auto-refunds, encrypted mobile Vault storage, and real `pg_dump`/`psql` DR recovery. |
| **3. Limited Real-Money Pilot** | **CONDITIONAL (Upgrade Hosting & Credentials)** | Requires upgrading `render.yaml` from `plan: free` to always-on paid tiers + PITR DB backups + `DATABASE_SSL_REJECT_UNAUTHORIZED=true` with CA cert (`PGSSLROOTCERT`), supplying live `HOT_RECHARGE_*` + webhook secrets (`ECOCASH_*`, `ONEMONEY_*`), and keeping unconfigured `InnBucks`/`Card` disabled (`503`). |
| **4. Public Production Launch** | **BLOCKED ON EXTERNAL INTEGRATIONS & DEVICE QA** | Requires approved live merchant contracts/webhooks for `InnBucks` and `ZimSwitch / Card`, live ZIMRA FDMS device key/endpoint (`ZIMRA_FDMS_ENDPOINT`), physical <2GB Android API 24 APK v5 rebuild & biometric/network QA, and external worker/alerting infrastructure. |
| **5. National-Scale Deployment** | **NOT READY ON SINGLE INSTANCE** | Single PostgreSQL/gateway node achieved `52 TPS` (`p95 = 1.76s`) on `10M` rows; national Zimbabwe carrier/month-end scale requires multi-region HA managed PostgreSQL (read replicas + PgBouncer + monthly table partitioning), stateless Redis/PgBouncer shared rate limiting/cache, horizontal autoscaled stateless gateway cluster, and independent queue workers. |
