# Antigravity → Codex Master SDLC Handover & Implementation Specification
## Logical End-to-End Task Blueprint for Enterprise Refactor & National Pilot Hardening

**Date Issued:** 10 December 2026 (Africa/Harare, CAT)  
**Issuing Architect:** Antigravity (Architecture, V3 Live Discovery & Piloting Lead)  
**Receiving Engineering Agent:** **Codex** (Full-SDLC Implementation Lead — High-Reasoning Model)  
**System Owner:** **Brian Lupao** (Africa University — Solo Entrant, CSZ × HOT Recharge App Hackathon)  
**Authoritative Repository Root:** `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app` (`branch: main`)  
**Competition Deadline:** Round 1 App Build ends **18 January 2027** (Target Early Freeze: **14–16 January 2027**)  

---

## 1. Executive Handover Charter & Division of Responsibilities

1. **Where We Came From (Completed by Antigravity & Verified):**
   * Registered official Master `SuperAdmin` (`lupaob@africau.edu`) and active `APIuser` teller (`lupaobrian98@gmail.com`) on `https://www.hot.co.zw`.
   * Live-verified `https://ssl.hot.co.zw/api/v3/` authentication (`POST /identity/login`, exact 30-min JWT `exp`), all **4 Regulatory StockAccounts** (`GET /account/balance/0`), **27 live V3 products** (`GET /products/0`), and **55 live Econet bundles** (`GET /query/stock/111`).
   * Built all 9 baseline Round 1 features, **11/11 MVVM ViewModels**, `DynamicCatalogScreen.tsx`, signed Expo EAS Android `.apk` (tested on physical Samsung phone), Android safe-area + `KeyboardSafeScroll` fixes, and the permanent `/download.html` Judge QR Hub on `https://hot-recharge-zimbabwe.vercel.app`.
   * Authored the complete `Competition-Tracking-Hub/` (`00` through `11`), including the **National Pilot Quality & Scalability Study (`#09`)** and the **Enterprise Fintech Code Structure & `ORAC-IOS` Auditor Blueprint (`#10`)**.

2. **What Codex Owns Now (Full-SDLC Implementation — `BATCH-0` through `BATCH-7`):**
   * Codex takes full ownership of implementing **every remaining software architecture, security, performance, scalability, UX, DevOps, and automated test requirement** (`CDX-001` through `CDX-027`) so the codebase reaches **100% corporate auditor & national Zimbabwean pilot grade**.

3. **What Happens After Codex Finishes (Handback to Antigravity for Piloting):**
   * Once Codex completes `BATCH-7` with `0` TypeScript errors, `100%` passing unit/integration/guard tests, clean web bundle export, and a clean Git working tree, **Antigravity** resumes control to audit `12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md` against the frozen baseline register (`03`), deploy the stateful cloud container + Managed PostgreSQL (`PEND-02`), build the new signed Android `.apk` on EAS, benchmark Android 7.0 (`API 24`, `<2GB RAM`) hardware (`PEND-04`), and execute the live `\$1` `ProductID 100` reconciliation proof.

---

## 2. MANDATORY NON-NEGOTIABLE GUARDRAILS FOR CODEX (Read Before Any Action)

> [!CAUTION]
> **Violating any rule below invalidates the handover.** Read and enforce all 6 rules throughout every batch.

### Rule G1 — IMMUTABLE BASELINE DOCUMENTS (DO NOT EDIT EXISTING REGISTERS)
* **DO NOT edit, overwrite, rename, or delete** [`03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/Competition-Tracking-Hub/03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md), [`docs/ROUND_1_EXECUTION_REGISTER.md`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/docs/ROUND_1_EXECUTION_REGISTER.md), or any existing `00_*.md` .. `11_*.md` file in `Competition-Tracking-Hub/`.
* Those documents are **frozen baseline truth** so Brian Lupao and Antigravity can audit Codex's work against the pre-handover state without drift.

### Rule G2 — CREATE ONE NEW DEDICATED MARKING LEDGER (`12_...`)
* At the start of `BATCH-0`, Codex **MUST create a new file**:
  **`C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app\Competition-Tracking-Hub\12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md`**
* Use this new document as your **official append-only SDLC Marking List of Work Done**. After every completed task (`CDX-001` .. `CDX-027`) and batch (`BATCH-0` .. `BATCH-7`), record:
  1. `Task ID` & `Batch`
  2. `Status` (`DONE` / `PARTIAL` / `BLOCKED`)
  3. `Git Commit SHA`
  4. `Exact Files Created / Modified / Deleted`
  5. `Verification Commands Run & Exact Pass/Fail Counts`
  6. `Auditor Notes / Open Piloting Items for Antigravity`

### Rule G3 — ZERO SECRET EXPOSURE & ZERO LIVE FLOAT DEBITS
* `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app\server\.env` holds real live HOT Recharge `APIuser` credentials (`lupaobrian98@gmail.com`).
* **NEVER** read, `cat`, `Get-Content`, print, log, modify, delete, or stage `server/.env` in Git.
* **NEVER** make live balance-debiting calls (`POST /products/recharge`) to `https://ssl.hot.co.zw/api/v3/` from tests or scripts. All automated tests must run deterministically offline against mock/stub V3 transports and isolated test stores (`STORE_DRIVER=json` in temp dirs).
* Reference benchmark `D:\Projects\orac-ios` is **strictly READ-ONLY** — never modify any file outside `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app`.

### Rule G4 — PRESERVE THE 5 VERIFIED LIVE HOT V3 API FACTS
1. **Live Catalog Route Quirk:** `GET https://ssl.hot.co.zw/api/v3/products` returns **`404 Not Found`** on HOT's live ASP.NET server! Always call **`GET /products/${productId ?? 0}`** (`GET /products/0` returns all 27 live products) and filter client-side if a specific `productId` was requested.
2. **Exact OpenAPI Recharge Routes:** Recharge is **`POST /products/recharge`** and reservation completion is **`POST /products/recharge/complete`** (`{ AgentReference, OriginalReference, Confirmed, ConfirmationData }`).
3. **Exact Live Product IDs:**
   * `100`: Universal USD Pinless Airtime (`Account #3 USD`) — **Recommended First Integration**
   * `200`: Universal ZWG/ZiG Pinless Airtime (`Account #1 ZiG`) *(keep `110` accepted as legacy alias mapping cleanly in fallback)*
   * `41` (USD, `Account #4 USD Utility`) & `24` (ZiG, `Account #2 ZiG Utility`): ZETDC Prepaid Electricity (`0% VAT`)
   * `15` (ZiG, `Account #2 ZiG Utility`) & `42` (USD, `Account #4 USD Utility`): Nyaradzo Funeral Policy (`0% VAT`)
   * `40` (USD, `Account #3`) & `30/31/32/33` (ZiG, `Account #1`): TelOne Voice, Broadband, Blaze LTE, VoIP (`15% VAT`)
   * `101/7/111/16/47`: Econet USD/ZiG Airtime, Bundles & SmartBiz; `102/8/35`: NetOne USD/ZiG Airtime, Bundles & 16-Digit PINs; `103/6`: Telecel USD/ZiG Airtime (`15% VAT`).
4. **Network Metadata Normalization Order:** In `ProductId: 100`, live `metaData.Network` is `"AllNetworks,Econet,NetOne,Telecel"` — always check `allnetworks` **before** `econet` so `#100` is categorized as `Universal`, not `Econet`!
5. **Candidate Identity:** Use **`Brian Lupao`**, **`0784529134`**, **`lupaob@africau.edu`**, and **`lupaobrian98@gmail.com`** (keep `brianlupao98@gmail.com` accepted in auth login fallback; **never** re-introduce non-existent `brianlupao123@gmail.com`).

### Rule G5 — CAMPUS NETWORK / OFFLINE NPM RESILIENCE
* On Africa University campus Wi-Fi, outbound SSL to `github.com` or `registry.npmjs.org` may intermittently fail (`SEC_E_UNTRUSTED_ROOT` or timeout).
* **Never** disable TLS/SSL verification (`http.sslVerify=false` or `NODE_TLS_REJECT_UNAUTHORIZED=0` is strictly forbidden).
* Before adding any new `npm` dependency, check if `npm install` reaches the registry cleanly. **If offline/blocked, implement clean, zero-dependency TypeScript solutions using existing installed packages and Node 20+ built-ins (`crypto`, `node:test`, `fs/promises`)** — and **NEVER** add an uninstalled Expo config plugin (such as `expo-build-properties`) into `mobile/app.json` unless it is actually installed in `mobile/node_modules`, because an uninstalled plugin breaks `eas build`!

### Rule G6 — ATOMIC COMMITS & GREEN VERIFICATION GATES PER BATCH
* Commit locally at the end of each batch (`git commit -m "feat(batch-X): ..."` — do not fail if `git push` is offline).
* Every single batch **must pass the single-command verification gate**:
  `powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1` (add `-WithWebBuild` at `BATCH-7`) before moving to the next batch. If any gate fails, fix immediately or roll back the unfinished batch before continuing.

### Rule G7 — SAFE BRANCH ISOLATION & ZERO-BREAKAGE STRANGLER PROCEDURE
* **Work on an isolated implementation branch:** Start `BATCH-0` by verifying Git tag `pre-codex-baseline` exists and running `git checkout -b feat/codex-sdlc-hardening`. Never force-push or rewrite `main` history directly; **`main` remains a clean working safety net** until Antigravity pilots and merges `feat/codex-sdlc-hardening`.
* **Strangler-Fig Refactoring (Never Rip Before Replacing):** Keep `server/src/__tests__/suite.test.ts` passing (`17/17`) throughout every batch alongside new `tests/` suites, keep existing `/api/*` route paths & JSON payloads 100% backward compatible, keep thin re-export shims in `mobile/src/services/api.ts` & `auth.ts` until all consumers migrate, and inspect existing root `docker-compose.yml` before upgrading it in `CDX-023`.
* **Secondary Benchmark Reference:** Read `D:\Projects\orac job tracking\orac-job-tracking` strictly read-only for `tests/wiring.test.ts` (API-to-UI contract check), `src/db/pool.ts` (`Africa/Harare` pool + `pool.on('error')`), `migrations/001_init.sql` (`audit_log_immutable` PG trigger), and `web/src/api.ts` (WAF-safe `res.text()` JSON fallback + `401` session reset).

---

## 3. Complete Shared Document Inventory (Mandatory `BATCH-0` Reading List for Codex)

Read these documents inside `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app` in this exact order before editing code:

1. [`Competition-Tracking-Hub/00_MASTER_INDEX_AND_TRACKING_DASHBOARD.md`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/Competition-Tracking-Hub/00_MASTER_INDEX_AND_TRACKING_DASHBOARD.md) — System overview, live deployments, account roles.
2. [`Competition-Tracking-Hub/01_OFFICIAL_EMAILS_AND_SENTENCE_BY_SENTENCE_BRIEF_DECODE.md`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/Competition-Tracking-Hub/01_OFFICIAL_EMAILS_AND_SENTENCE_BY_SENTENCE_BRIEF_DECODE.md) — Verbatim Takudzwa Gatsi Round 1 email & regulatory decode.
3. [`Competition-Tracking-Hub/03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/Competition-Tracking-Hub/03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md) — Frozen baseline register *(Read-only — do not edit!)*.
4. [`Competition-Tracking-Hub/09_NATIONAL_PILOT_QUALITY_AND_SCALABILITY_BLUEPRINT.md`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/Competition-Tracking-Hub/09_NATIONAL_PILOT_QUALITY_AND_SCALABILITY_BLUEPRINT.md) — ISO/IEC 25010, OWASP MASVS, RBZ/POTRAZ/ZIMRA specs & the 7 surgical production gaps (`PILOT-01`..`PILOT-07`).
5. [`Competition-Tracking-Hub/10_ENTERPRISE_CODE_STRUCTURE_AND_AUDITOR_BLUEPRINT.md`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/Competition-Tracking-Hub/10_ENTERPRISE_CODE_STRUCTURE_AND_AUDITOR_BLUEPRINT.md) — Corporate auditor standards, `ORAC-IOS` benchmark patterns, and the locked target Clean-MVVM × ORAC folder structure (`PILOT-08`).
5b. [`Competition-Tracking-Hub/10B_FRONTEND_UX_STYLING_HELPERS_AND_API_LINKING_AUDIT.md`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/Competition-Tracking-Hub/10B_FRONTEND_UX_STYLING_HELPERS_AND_API_LINKING_AUDIT.md) — Deep Frontend UX, Colors/WCAG Contrast, Landing/Dashboard, Guided Helpers, `ORAC_UI_MOCKUP_v7` Patterns & the **4 Critical API-Linking Bugs** Codex must fix in `BATCH-4..7`.
6. [`Competition-Tracking-Hub/Official-HOT-V3-API-Specs/`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/Competition-Tracking-Hub/Official-HOT-V3-API-Specs) — All 11 official HOT V3 OpenAPI specs (`login.md`, `refreshing_token.md`, `balances.md`, `available_products.md`, `check_stock.md`, `check_customer.md`, `recharge_product.md`, `complete_reserved_recharge.md`, `check_transaction.md`).
7. [`render.yaml`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/render.yaml) — Stateful Node container + Managed PostgreSQL production blueprint.
8. ***(Read-Only Pattern Reference Library — `D:\Projects\orac-ios`, DO NOT MODIFY):*** Adapt these verified commercial ORAC patterns directly into TypeScript + Clean-MVVM:
   * `D:\Projects\orac-ios\orac-backend\src\router.js` $\rightarrow$ Clean Public-Before-Auth-Wall ingress `router.ts` (`CDX-012`)
   * `D:\Projects\orac-ios\orac-backend\src\middleware\publicRateLimit.js` $\rightarrow$ Pre-DB / pre-V3 rate limiter + `trust proxy` + `Retry-After` (`CDX-010`)
   * `D:\Projects\orac-ios\orac-backend\src\idempotency.js` $\rightarrow$ Canonical request SHA-256 payload check + 24h deterministic replay on `POST /api/v3/recharge` (`CDX-010`)
   * `D:\Projects\orac-ios\orac-backend\src\postgresStore.js` $\rightarrow$ Dual-driver `postgres` (with SSL & row locking) vs atomic JSON test store (`CDX-008`)
   * `D:\Projects\orac-ios\orac-ios-frontend\src\offlineOutboxSync.js` $\rightarrow$ Single-flight `inflight` Map deduplicating offline outbox retries (`CDX-014`)
   * `D:\Projects\orac-ios\orac-ios-frontend\tests\uxPrimitiveContrast.test.js` $\rightarrow$ Mathematical WCAG contrast guard across Dark + Sunlight themes (`CDX-022`)

---

## 4. Logical Dependency-Ordered SDLC Implementation Plan (`BATCH-0` → `BATCH-7`)

```mermaid
flowchart TD
    B0["BATCH-0: Read-Only Baseline Check & Create 12_CODEX_MARKING_LEDGER.md (CDX-001..002)"]
    B1["BATCH-1: Server Config, Pure Domain Layer, ZiG/USD Money & Statutory 0%/15% VAT Rules (CDX-003..006)"]
    B2["BATCH-2: Server Infrastructure — Single-Flight Refresh Mutex, Dual-Driver Postgres/JSON & POTRAZ Crypto/PII (CDX-007..009)"]
    B3["BATCH-3: Server ORAC Modules, <60-Line Router Auth Wall, Reconciliation API & 35+ Server/Guard Tests (CDX-010..013)"]
    B4["BATCH-4: Mobile Clean-MVVM Split (core/domain/data) & Persistent Encrypted Android Auth/Biometrics (CDX-014..016)"]
    B5["BATCH-5: Mobile Android API 24 (<2GB RAM) FlatList Virtualization & Manifest Hardening (CDX-017..018)"]
    B6["BATCH-6: Zimbabwe Field Pilot UX — Sunlight High-Contrast Mode, *180# USSD Fallback & Pre-Debit Sheet (CDX-019..021)"]
    B7["BATCH-7: Mobile MVVM/Contrast Guard Tests, Dockerfile, docker-compose, GitHub CI & Final Gate (CDX-022..025)"]

    B0 --> B1 --> B2 --> B3 --> B4 --> B5 --> B6 --> B7
```

---

### `BATCH-0` — Baseline Verification & Marking Ledger Initialization
* **`CDX-001` (Baseline Health Gate):** Run read-only checks confirming current baseline passes (`cd server && npx tsc --noEmit && npm test` $\rightarrow$ `17/17` pass; `cd mobile && npx tsc --noEmit`). Inspect `git rev-parse HEAD` and `git status -sb` (without reading `server/.env`).
* **`CDX-002` (Initialize New Marking Ledger):** Create **`Competition-Tracking-Hub/12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md`** using the required schema in Section 5 below, recording the pre-change baseline SHA and test counts.

---

### `BATCH-1` — Server Domain Core, Typed Config, Dual-Currency `Money` & Statutory Tax Engine (`PILOT-02`, `PILOT-08a`)
*Goal: Establish pure, zero-framework domain logic and retire the `mockData.ts` auditor red flag.*

* **`CDX-003` (`server/src/config/`):**
  * Create `server/src/config/constants.ts` (`TIMEZONE = 'Africa/Harare'`, StockAccount IDs `1..4`, currency ceilings `USD_MIN = 0.10`, `USD_MAX = 10000`, `ZIG_MIN = 5`, `ZIG_MAX = 10000000`, rate-limit thresholds) and `server/src/config/index.ts` (validates env vars at startup, resolves `STORE_DRIVER = process.env.DATABASE_URL ? 'postgres' : 'json'`, and exposes `getRedactedConfigSummary()` that **never** exposes secret values).
* **`CDX-004` (`server/src/domain/value-objects/Money.ts` & `tariffs/statutoryTaxPolicy.ts` — Fixes `PILOT-02`):**
  * Implement immutable `Money` value object using integer minor units (`cents`) to eliminate floating-point drift, validating currency-specific bounds (`USD <= 10,000`, `ZiG <= 10,000,000`) plus optional per-product V3 `minimumRecharge` / `maxRecharge` metadata bounds (fixing the old `amount > 5000` bug in `routes/api.ts` that blocked `>5,000 ZiG` utility payments!).
  * Implement `statutoryTaxPolicy.ts`:
    * StockAccounts **`#2` (`ZiG Utility`)** and **`#4` (`USD Utility`)** — covering ZETDC (`41`, `24`) and Nyaradzo (`15`, `42`) — enforce **`0% VAT` (`vatRate = 0`, `vatAmount = 0`, `taxCategory = 'STATUTORY_UTILITY_ZERO_RATED'`)** per Zimbabwean IMTT/VAT segregation rules!
    * StockAccounts **`#1` (`ZiG`)** and **`#3` (`USD`)** — covering Universal Pinless (`100`, `200`), Econet/NetOne/Telecel airtime/bundles/PINs, and TelOne (`30..33`, `40`) — enforce **`15% VAT`** extracted cleanly in minor units.
* **`CDX-005` (`server/src/domain/tariffs/zetdcTariffEngine.ts`, `telecom/carrierPrefixResolver.ts`, `entities/*`, `repositories/*`):**
  * Move ZETDC stepped Lifeline tariff calculation and Zimbabwean MNO prefix detection (`077/078` Econet, `071` NetOne, `073` Telecel, `024` TelOne) into pure domain modules with zero HTTP/DB imports.
  * Define clean interfaces `ILedgerRepository.ts` and `IHotV3Gateway.ts`.
* **`CDX-006` (Eliminate `server/src/services/mockData.ts`):**
  * Move the fallback V3 product/stock seed data into `server/src/infrastructure/hot-v3/hotV3FallbackCatalog.ts` (including full parity for `ProductID 100`, `200` ZWG Pinless, `42` Nyaradzo USD, `15` Nyaradzo ZiG, `41/24` ZETDC, `40/30..33` TelOne, `47` SmartBiz, `35` PINs, `111/16` Bundles).
  * Delete `server/src/services/mockData.ts` once all imports point to `domain/` and `infrastructure/hot-v3/hotV3FallbackCatalog.ts`.

---

### `BATCH-2` — Server Infrastructure: Single-Flight V3 Refresh Mutex, Dual-Driver ACID PostgreSQL/JSON & POTRAZ Security (`PILOT-03`, `PILOT-04`)
*Goal: Survive month-end ZESA concurrency spikes, horizontally scale storage, and meet POTRAZ/SOC-2 security controls.*

* **`CDX-007` (`server/src/infrastructure/hot-v3/hotRechargeV3Adapter.ts` — Fixes `PILOT-03`):**
  * Implement **Single-Flight 30-Minute JWT Refresh Mutex (`private refreshInFlight: Promise<string> | null = null`)**: if 50 concurrent requests hit token expiry or receive `HTTP 401` simultaneously, **exactly 1** `POST /identity/refresh` call executes while the other 49 await the same Promise!
  * Add **`TTL` in-memory cache** for `GET /products/0` (`5 min` TTL) and `GET /query/stock/{ProductId}` (`2 min` TTL) with `forceRefresh?: boolean` bypass.
  * Add **Upstream Timeout Auto-Reconciliation**: if `POST /products/recharge` times out (`ECONNABORTED` / `504`), automatically query `GET /query/transaction/{AgentReference}` up to 2 times with short backoff before returning `PENDING` or `FAILED`, preventing lost ZESA tokens or double-charges!
  * Track operational telemetry: `loginCount`, `refreshCount`, `lastRefreshAt`, `cacheHits`, and a bounded 200-sample ring buffer of upstream V3 latencies (`p50Ms`, `p95Ms`).
* **`CDX-008` (`server/migrations/001_initial_fintech_ledger.sql` & `server/src/infrastructure/persistence/` — Fixes `PILOT-04a` & `10B` 4-Wallet DB Gap):**
  * Write complete SQL schema `001_initial_fintech_ledger.sql` upgrading old 2-wallet `schema.sql` (`users` incl. `account_type`/`national_id`/`failed_attempts`/`locked_until`, `stock_accounts` for all **4 regulatory StockAccounts `account_type_id 1..4`** with `(user_id, account_type_id)` uniqueness, `transactions` with `UNIQUE(agent_reference)` + `pin` + `pin_serial` + `account_type_id` + `vat_rate` + `INDEX(user_id, timestamp DESC)`, `reservations`, `audit_logs` append-only with **`BEFORE UPDATE OR DELETE` `audit_log_immutable` PG trigger** raising `restrict_violation`).
  * Implement `postgresLedgerStore.ts` (using `pg` if installed/installable, configuring `-c timezone=Africa/Harare`, attaching **`pool.on('error', ...)`** so idle connection drops never crash Node, auto-running idempotent `CREATE TABLE IF NOT EXISTS` migration on connect, and wrapping mutations with ORAC's `BEGIN; SET LOCAL lock_timeout = '5s'; SET LOCAL statement_timeout = '10s'; SELECT ... FOR UPDATE;` + `try/catch` guarded `ROLLBACK`), `atomicJsonLedgerStore.ts` (serialized async write queue + temp-file-and-rename durability), and `configuredLedgerStore.ts` (routing transparently by `STORE_DRIVER` so production uses PostgreSQL and CI/offline tests use isolated JSON files).
* **`CDX-009` (`server/src/infrastructure/security/` — Fixes `PILOT-04b`):**
  * Upgrade PIN hashing in `pinCrypto.ts` to **100,000-iteration PBKDF2-SHA256** (supporting backward-compatible verification of existing 10,000-iteration seeded records) and constant-time **`crypto.timingSafeEqual`** digest comparison.
  * Add **5-attempt failed-login brute-force lockout** (`lockedUntil` cooldown per identifier/IP).
  * Create `piiMasker.ts` per **POTRAZ Cyber and Data Protection Act [Chapter 12:07]**: mask phone numbers (`078****134`), emails (`l***@africau.edu`), National IDs (`63-*****-F-42`), and strip `pin`, `password`, `token`, `refreshToken`, and `authorization` fields from all audit & error logs.

---

### `BATCH-3` — ORAC-Style Modular Server (`app.ts`, `<60-Line` `router.ts`, `modules/*`, Reconciliation API & 35+ Server/Guard Tests) (`PILOT-07`, `PILOT-08b`)
*Goal: Transform `server/src/` into an auditor-grade modular monorepo backend matching Brian's `ORAC-IOS` standard, with zero loose root files.*

* **`CDX-010` (`server/src/middleware/`):**
  * Extract clean single-purpose middlewares: `correlationId.ts` (reads/generates `X-Correlation-Id` and attaches to response + audit logs), `securityHeaders.ts`, `rateLimiter.ts` (sliding-window per scope), `botWafGuard.ts`, `authenticate.ts` (HMAC/JWT session verifier + optional public/guest preview mode compatibility so existing mobile preview flows never break!), `validate.ts` (declarative schema validation middleware), `idempotency.ts`, `piiAuditLogger.ts`, and `errorHandler.ts`.
* **`CDX-011` (`server/src/modules/*` & `GET /api/v3/admin/reconciliation` — Fixes `PILOT-07`):**
  * Organize endpoints into 7 clean autonomous domain modules (`routes.ts`, controller, service, schema):
    1. `modules/auth/` (`POST /api/auth/register` enforcing `hot.co.zw/register` fields, Terms, & server-side anti-bot/CAPTCHA verification alongside `botWafGuard` + `rateLimiter`, `POST /api/auth/login`, `GET /api/auth/me`)
    2. `modules/accounts/` (`GET /api/v3/account/balance/:accountTypeId?`)
    3. `modules/catalog/` (`GET /api/v3/products`, `GET /api/v3/stock/:productId`, `GET /api/v3/bundles`)
    4. `modules/customers/` (`GET /api/v3/customer/:productId/:accountNumber`, `GET /api/v3/zesa/estimate`)
    5. `modules/recharges/` (`POST /api/v3/recharge`, `POST /api/v3/recharge/reserve`, `POST /api/v3/recharge/complete`, `POST /api/v3/recharge/batch`, `GET /api/v3/transactions/:reference`, `GET /api/v3/fleet/meters`, `GET /api/v3/analytics`, `GET /api/v3/agent/metrics`) — **preserving 100% route path & JSON response backward compatibility with `mobile/`!**
    6. `modules/fiscal/` (`GET /api/v3/fiscal/verify/:receiptNumber`, `/api/webhooks/*`)
    7. `modules/admin/` (`GET /api/health` + **`GET /api/v3/admin/reconciliation`** returning: live/cached 4 StockAccount balances, gateway ledger totals grouped by StockAccount `#1..#4` and currency `USD`/`ZiG`, `SUCCESS`/`FAILED`/`RESERVED` transaction counts, `0%` vs `15%` VAT summary, V3 JWT refresh telemetry, and upstream `p50`/`p95` latency!).
* **`CDX-012` (`app.ts`, `router.ts`, `server.ts`):**
  * Separate `app.ts` (Express factory for clean supertest/HTTP testing without port binding), `router.ts` (`<60 lines` mounting public health/auth/webhooks, auth context middleware, and module routers), and `server.ts` (HTTP + `ws` WebSocket server + graceful `SIGTERM`/`SIGINT` drain). Ensure **zero loose domain files** remain in `server/src/`.
* **`CDX-013` (`server/tests/{unit,integration,guards}/*`):**
  * Expand automated server test suite from 17 tests to **35+ comprehensive tests** organized into:
    * `tests/unit/`: `moneyAndTaxPolicy.test.ts` (`>5,000 ZiG` allowed up to `10M`, `0% VAT` on `#2/#4` ZETDC/Nyaradzo vs `15% VAT` on `#1/#3`, minor-unit precision), `zetdcTariffAndCarrier.test.ts`, `pinCryptoAndPiiMasker.test.ts` (`timingSafeEqual`, 5-attempt lockout, PII scrubbing), `zimraFiscal.test.ts`.
    * `tests/integration/`: `singleFlightRefreshMutex.test.ts` (fires **20 concurrent requests** against an expired JWT mock V3 transport and asserts `/identity/refresh` is called **exactly ONCE**!), `timeoutAutoReconciliation.test.ts`, `rechargeIdempotencyAndReservation.test.ts`, `reconciliationEndpoint.test.ts`, `httpRoutesAndRateLimit.test.ts`.
    * `tests/guards/`: `architectureBoundaries.test.ts` (asserts `mockData.ts` does not exist anywhere in `server/src`, zero `domain/` files import `express` or `axios`, `server/src` root has only `app.ts`/`server.ts`/`router.ts`, and `.gitignore` protects `server/.env`!) and **`routeWiring.test.ts`** (modeled on `orac-job-tracking/tests/wiring.test.ts`: asserts every endpoint called in `mobile/src/` matches a real registered route in `server/src/modules/*/routes.ts` so refactoring never introduces silent 404 drift!).
  * Update `server/package.json` `"test"` script so `npm test` runs both original `src/__tests__/suite.test.ts` AND all `tests/**/*.test.ts` suites cleanly (`0` regressions).

---

### `BATCH-4` — Mobile Clean-MVVM Layer Split (`core/` + `domain/` + `data/`), API-Linking Bug Fixes & Encrypted Native Auth (`PILOT-01`, `PILOT-08c`)
*Goal: Break up the 670-line `mobile/src/services/api.ts` God-file, fix the 4 Frontend-to-Backend linking flaws documented in `10B`, fix native Android session loss on app restart, and enforce strict MVVM purity.*

* **`CDX-014` (Mobile Clean-MVVM Restructuring + Critical API-Linking Fixes from `10B`):**
  * Delete the empty dead folder `mobile/src/store/`.
  * Create clean layered architecture under `mobile/src/`:
    * `core/config/endpoints.ts` (**FIXES `10B` Bug #1 — Double `/api/v3/api/auth` 404!**): Normalize `SERVER_ROOT_URL = rawUrl.replace(/\/api\/v3\/?$/, '').replace(/\/+$/, '')`, deriving `API_V3_BASE_URL` and `AUTH_BASE_URL` cleanly from one source of truth!
    * `core/http/apiClient.ts` (Axios/Fetch client attaching `Authorization: Bearer` and `X-Correlation-Id` UUID header, **reading raw response text before safe `JSON.parse` fallback** so Cloudflare WAF HTML blocks or bodyless posts never throw raw JSON syntax errors, and omitting `Content-Type` on bodyless calls per `orac-job-tracking`)
    * `core/storage/secureSessionStore.ts` (Cross-platform encrypted/persistent session & hashed user registry)
    * `core/storage/vaultStorage.ts` & `core/storage/meterFleetStorage.ts`
    * `core/sync/singleFlightOutbox.ts` (ORAC-style `inflight` Map single-flight store-and-forward offline outbox sync)
    * `domain/entities/*`, `domain/repositories/IRechargeRepository.ts` & `IAuthRepository.ts`, `domain/services/carrierDetector.ts` & `lifelineEstimator.ts`
    * `data/datasources/hotV3RemoteDataSource.ts`, `data/datasources/v3CatalogSeed.ts` (all 20+ V3 products including `#100`, `#200`, `#41`, `#24`, `#40`, `#30..33`, `#15`, `#42`, `#47`, `#111`, `#16`, `#35`), `data/repositories/rechargeRepository.ts` & `authRepository.ts`.
  * **FIXES `10B` Bugs #3 & #4:**
    * Replace the hardcoded `setTimeout` + `Math.random()` token generator inside `PaymentStateMachineModal.tsx` so `ZesaScreen` and `DashboardScreen` Quick Actions execute **real `IRechargeRepository` calls** (`/payments/initiate` + `/recharge/reserve` + `/recharge/complete` or `executeRecharge`), preserving authentic error states on failure!
    * Wire `useWalletViewModel` deposits through real `/payments/initiate` + `refreshStockAccounts()`, and make `getAnalytics()` compute real multi-currency USD/ZiG/TelOne/Nyaradzo totals dynamically from vault/server transactions.
  * Refactor all **11 MVVM ViewModels** (`mobile/src/viewmodels/use*ViewModel.ts`) and **11 Screens** (`mobile/src/screens/*.tsx`) so Screens bind **only** to ViewModels (zero direct `ApiService`/`axios`/`AsyncStorage` calls inside `screens/`!), and keep thin re-export shims in `mobile/src/services/api.ts` & `auth.ts` only if any subcomponent types reference them.
* **`CDX-015` (Persistent Native Android Auth & OWASP `MASVS-STORAGE` — Fixes `PILOT-01a` & `10B` Bug #2):**
  * **FIXES `10B` Bug #2:** When `login()` or `register()` receives HTTP `4xx` (`400`/`401`/`403`/`429`) from `server/`, parse and throw the server's exact security/validation error message immediately — NEVER swallow `4xx` server rejections into local fallback! Use local encrypted fallback ONLY on unreachable network exceptions.
  * Fix the native persistence bug in `auth.ts`: persist sessions and registered accounts cleanly on **both Native (`expo-secure-store` if installed, falling back seamlessly to `AsyncStorage`) and Web (`localStorage`)**.
    * Store **salted SHA-256 PIN digests** (never store raw plaintext `pin` strings in `AsyncStorage`/`localStorage`!).
    * Enforce enumeration-safe login errors (identical `401 Invalid credentials` wording) + 5-attempt local/server PIN brute-force cooldown (`429` lockout).
    * On **Sign-Out** or `401` `'auth-expired'`, perform a complete secure session wipe AND **reset active navigation route back to `Landing`/`Login`** (preventing stale privileged screen leak across user switches per `orac-job-tracking` Bug #2).
* **`CDX-016` (Biometric Enrollment & Verification Gate — Fixes `PILOT-01b`):**
  * Upgrade `handleBiometricUnlock` in `useAuthViewModel.ts` / `authRepository.ts`: dynamically invoke `expo-local-authentication` hardware biometric prompt when available on native hardware, and strictly require a previously verified & non-logged-out PIN session on the device before unlocking (never bypassing login after an explicit Sign-Out!).

---

### `BATCH-5` — Mobile Android API 24 (`<2GB RAM`) Memory Virtualization & Manifest Hardening (`PILOT-05`)
*Goal: Guarantee 60 FPS smoothness and zero Out-Of-Memory crashes on `<2GB RAM` Android 7.0 handsets.*

* **`CDX-017` (`FlatList` Virtualization for Low-RAM Devices):**
  * Refactor transaction and package lists in `VaultScreen.tsx` (using `ListHeaderComponent` for filters/search so keyboard & scroll behavior remain seamless!) and `BundlePackageList.tsx` to use virtualized `FlatList` (`initialNumToRender={8}`, `maxToRenderPerBatch={8}`, `windowSize={5}`, `removeClippedSubviews={Platform.OS === 'android'}`) instead of mounting unbounded `.map()` arrays in memory.
* **`CDX-018` (`mobile/app.json` Android API 24 & `MASVS-STORAGE` Hardening):**
  * In `mobile/app.json` under `expo.android`: set `"allowBackup": false` (OWASP `MASVS-STORAGE` requirement preventing ADB backup extraction of financial data) and bump `"versionCode": 4` (keeping `"softwareKeyboardLayoutMode": "resize"` and lean permissions `["INTERNET", "ACCESS_NETWORK_STATE", "VIBRATE"]`). *(Remember Rule G5: do NOT add uninstalled plugins to `plugins` array if offline; Expo SDK 55 already enforces `minSdkVersion: 24` natively!)*

---

### `BATCH-6` — Contextual Zimbabwean Field Pilot UX: Outdoor Sunlight Mode, `*180#` GSM Continuity & Pre-Debit Confirmation Sheet (`PILOT-06`)
*Goal: Deliver real-world usability for Zimbabwean citizens and street airtime/ZESA vendors.*

* **`CDX-019` (Outdoor Sunlight High-Contrast Vendor Mode & WCAG Dark Fix):**
  * Fix Dark-mode `textMuted` from `#64748B` (`~3.85:1` WCAG contrast fail on `#0F1420`) to **`#94A3B8`** (`~6.2:1`) and `textSecondary` to **`#CBD5E1`** (`~11.0:1`).
  * Create `ThemeContext.tsx` (`'dark' | 'sunlight'`, persisted via `AsyncStorage`) + `sunlightVendorTheme.ts` (`>= 7:1` WCAG AAA contrast ratio: `#FFFFFF` cards, `#F1F5F9` canvas, `#090D16` primary ink, `#334155` secondary ink, `#475569` muted labels, `#C8102E` HOT Red, `#047857` high-contrast green) for street vendors standing in bright midday sunlight on `250-nit` budget Android 7.0 LCD screens!
  * Add a crisp 1-tap **`☀️ Sunlight / 🌙 Dark`** toggle pill in `LandingNavbar.tsx`, `DashboardHeader.tsx` (and `AccountProfileCard.tsx`) and wire dynamic theme tokens into `Container`, `Card`, `PageHeader`, `Input`, `DataRow`, and `AppNavigator`. Also update `LandingServiceGrid.tsx` to showcase all **6 services** (ZETDC, Airtime/`#100`, TelOne, Nyaradzo, 4 StockAccounts, Offline Vault) + zero-noise visual dimming for empty/zero rows (`is-zero` pattern from `ORAC_UI_MOCKUP_v7`).
* **`CDX-020` (Live Offline Network Banner & 1-Tap HOT `*180#` USSD / `SMS 180` GSM Continuity):**
  * Create `mobile/src/core/network/ussdFallback.ts` and `mobile/src/components/ConnectivityBanner.tsx`:
    * Tracks live gateway reachability / offline queue count (`singleFlightOutbox`).
    * Whenever offline (or via a dedicated **"No Data? `*180#` GSM"** quick-action pill on Home), provides 1-tap **`📞 Dial HOT *180# USSD`** (`Linking.openURL('tel:*180%23')`), **`💬 SMS 180`** (`Linking.openURL('sms:180')`), and **`🔄 Sync Queued Outbox`** alongside instant access to the Offline Token & PIN Vault!
* **`CDX-021` (Pre-Debit Trust Confirmation Modal, Friendly User Helpers & Accessibility Pass):**
  * Add plain-English contextual `helperText`, format examples, and a reusable `<HelperBanner>` across all forms (per `10B` Section 3.2: replace raw technical labels like `"NotifyNumber (Required Option SMS)"` $\rightarrow$ `"SMS Receipt Phone Number"`, explain `Account Type` roles on Sign-Up, show 1-tap sample meter/account chips on ZESA/Utilities, and keep V3 technical badges subtle for judges).
  * Create `mobile/src/components/PreDebitConfirmModal.tsx` and wire it before executing mutations on `AirtimeScreen`, `ZesaScreen`, `UtilitiesScreen` (TelOne/Nyaradzo), and `DynamicCatalogScreen`:
    * Displays: **Service & Product ID** (e.g. `#41 ZETDC USD`), **Verified Recipient / Meter Holder**, **Target Account/Phone/Meter**, **Exact Regulatory StockAccount Debited** (`#1 ZiG`, `#2 ZiG Utility`, `#3 USD`, or `#4 USD Utility`), **Statutory Tax Rule** (`0% VAT / IMTT Segregated Utility` vs `15% VAT Standard Telecom`), and **Total Debit Amount** with explicit `Cancel` and `Confirm & Debit` (`>= 48dp` minHeight, `accessibilityRole="button"`, `accessibilityLabel`).
* **`CDX-026` (Pure Per-Field Form Validation + Atmospheric Auth Backdrop — ORAC `Field.jsx` & `AuthShell.jsx` Patterns):**
  * Create pure `mobile/src/domain/validation/authFormModel.ts` & `rechargeFormModel.ts` (`validateSignIn`, `validateSignUp`, `problemFor`, `withoutProblems`) modeled on `D:\Projects\orac-ios\orac-ios-frontend\src\authFormModel.js`. Upgrade `<Input>` to display `(required)`, inline format hints, and specific per-field errors with alert indicator directly below each offending field (`Sign-Up` shows field-level errors on `Account Name`, `National ID`, `Mobile`, `Email`, `PIN`, `Confirm PIN`, and `Anti-Bot` instead of one bottom banner!).
  * Upgrade `LoginScreen` with a crisp, zero-heavy-image layered **Atmospheric Energy Backdrop** (`AuthBackdrop` using lightweight obsidian-to-crimson vector horizon/pylon arcs so `<2GB RAM` Android 7.0 boots in `<5ms` with focused elevated auth card contrast, modeled on `AuthShell.jsx` & `BrandPanel.jsx`).
* **`CDX-027` (Role-Tailored Client Flows & 100% Providerless Deterministic HOT Copilot — ORAC `aiController.js` Pattern):**
  * Adapt Dashboard highlights cleanly to the user's `accountType` (`Individuals`, `Retail` street vendors, `Corporates`, `API Users`) so each customer/business persona immediately surfaces its highest-value workflow (`POS/Sunlight` for `Retail`, `Fleet/ZIMRA` for `Corporates`, `Dynamic V3/Reconciliation` for `API Users`).
  * Implement a lightweight, **100% providerless deterministic read-only Assistant (`modules/assistant/` on server + `💡 Copilot` drawer modal in mobile)** inspired by `D:\Projects\orac-ios\orac-backend\src\controllers\aiController.js`: runs at `\$0` API cost, never mutates state, and answers real questions (*"Which StockAccount pays ZESA?"*, *"Why did my last transaction fail?"*, *"Calculate ZESA units for \$10"*, *"NetOne PIN vs Product #100?"*) grounded strictly in live Vault, Tariff & V3 Catalog state with deep-link buttons!

---

### `BATCH-7` — Mobile Guard Tests, Enterprise DevOps (`Dockerfile`, `docker-compose.yml`, CI) & Final Handback Gate (`PILOT-08d`)
*Goal: Lock every architectural & UX invariant behind automated guard tests and deliver corporate DevOps reproducibility.*

* **`CDX-022` (`mobile/tests/guards/*` & `mobile/package.json` `"test"` script):**
  * Create zero-dependency Node test suites (`node --test tests/guards/*.test.mjs`) in `mobile/tests/guards/`:
    1. `mvvmArchitectureGuard.test.mjs`: scans all files in `mobile/src/screens/` and asserts every screen imports its ViewModel/components with **zero** direct `axios` imports, asserts `mobile/src/store` does not exist, and asserts `mobile/src/services/api.ts` is no longer a monolithic >250-line God-file.
    2. `wcagContrastAndSafeAreaGuard.test.mjs`: mathematically computes relative luminance contrast ratio for both Dark and Sunlight Vendor theme text/surface pairs (asserting Sunlight primary contrast `>= 7.0:1` WCAG AAA and Dark primary contrast `>= 10.0:1`), and verifies `KeyboardSafeScroll` & `useSafeAreaInsets` remain wired in `AppNavigator`, `LandingNavbar`, and `LoginScreen`.
* **`CDX-023` (Enterprise DevOps — `server/Dockerfile`, Root `docker-compose.yml`, `.github/workflows/*`):**
  * Create `server/Dockerfile` (multi-stage Node 20 Alpine build, non-root `USER node`, `EXPOSE 5000`, `HEALTHCHECK` probing `/api/health`).
  * Create root `docker-compose.yml` (`postgres:16-alpine` with `pg_isready` healthcheck + `001_initial_fintech_ledger.sql` init volume, `server` with `STORE_DRIVER=postgres`, and `mobile-web`).
  * Create `.github/workflows/server-ci.yml` and `.github/workflows/mobile-ci.yml` (modeled on `ORAC-IOS` path-filtered GitHub Actions running `tsc --noEmit`, `npm test`, and `npm run build:web`).
* **`CDX-024` (Full End-to-End Verification Gate):**
  * Run the unified gate script with full web export verification:
    `powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild`
  * Confirm **all 4 mandatory green gates** pass (`0` TS errors in `server/` and `mobile/`, `35+` server tests incl. original `suite.test.ts` + `routeWiring.test.ts` passing, all mobile MVVM & WCAG guard tests passing, `mobile/dist/{index.html,download.html,apk-qr.png}` intact, `03_...` untouched, and `server/.env` untracked/invisible).
* **`CDX-025` (Finalize `12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md` & Update `README.md` Tree for Antigravity Handback):**
  * Update `README.md`'s Directory Layout & Quickstart verification counts so `README.md` accurately mirrors the final refactored Clean-MVVM / ORAC modules (never editing `Competition-Tracking-Hub/00..11`).
  * Complete the final summary section of `12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md` listing every batch commit SHA, total test counts (`server` + `mobile`), confirmed preservation of all 5 live HOT V3 quirks, and exact handback readiness for **Antigravity Phase 3 Piloting (`PEND-02` Cloud Deploy + EAS APK `v4` + `PEND-04` Android 7.0 `<2GB RAM` Benchmark)**.

---

## 5. Required Schema for Codex's New Marking Document (`12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md`)

Codex must create `Competition-Tracking-Hub/12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md` with this structure:

```markdown
# Codex Full-SDLC Implementation Marking Ledger (Post-Handover Execution Record)

- **Workspace:** `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app`
- **Handover Source:** `11_ANTIGRAVITY_TO_CODEX_MASTER_SDLC_HANDOVER.md`
- **Immutable Pre-Codex Baseline Commit SHA:** `<record git rev-parse HEAD at BATCH-0>`
- **Baseline Register Mutated?** `NO — 03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md left 100% untouched`
- **Secrets (`server/.env`) Touched or Read?** `NO`

## 1. Task-by-Task SDLC Marking Checklist (`CDX-001` – `CDX-027`)

| Task ID | Batch | Summary | Status | Commit SHA | Key Files | Verification Evidence |
| :--- | :---: | :--- | :---: | :--- | :--- | :--- |
| `CDX-001` | `BATCH-0` | Baseline check | ✅ DONE | `...` | — | `17/17` server tests, `0` TS errors |
...

## 2. Batch Gate Verification Log (`BATCH-0` – `BATCH-7`)
*(Record exact command outputs: TS checks, server unit/integration/guard pass counts, mobile guard pass counts, and `dist/download.html` + `dist/apk-qr.png` verification.)*

## 3. Antigravity Piloting Handback Readiness Certificate
- Final `HEAD` Commit SHA: `...`
- Total Automated Tests Passing: `Server: XX/XX | Mobile Guards: YY/YY`
- Ready for Antigravity `PEND-02` (Render + Postgres HTTPS + EAS APK v4) & `PEND-04` (Android 7.0 `<2GB RAM` Pilot): `YES`
```

---

## 6. Copy-Paste Kickoff Prompt for Brian to Give Codex

Once you top up your Codex credits and select its top reasoning/coding model on workspace **`C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app`**, paste this exact prompt to start Codex safely:

```text
You are taking over Full-SDLC implementation on C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app for the CSZ x HOT Recharge National App Competition.

FIRST: Read Competition-Tracking-Hub/11_ANTIGRAVITY_TO_CODEX_MASTER_SDLC_HANDOVER.md in full, along with all documents listed in its Section 3 reading list (00, 01, 03, 09, 10, 10B, Official-HOT-V3-API-Specs, and render.yaml), plus Competition-Tracking-Hub/11B_CODEX_SAFE_EXECUTION_PLAYBOOK.md.

STRICT NON-NEGOTIABLE RULES:
1. ZERO-BREAKAGE BRANCH ISOLATION: Start BATCH-0 by running `git checkout -b feat/codex-sdlc-hardening` from `main` (never mutate `main` directly or move tag `pre-codex-baseline`). Keep existing `server/src/__tests__/suite.test.ts` and backward-compatible API routes/JSON shapes intact at every commit.
2. DO NOT edit or overwrite Competition-Tracking-Hub/03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md, docs/ROUND_1_EXECUTION_REGISTER.md, or any existing 00..11B document in Competition-Tracking-Hub/. Instead, create and maintain Competition-Tracking-Hub/12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md as your dedicated marking ledger of work done.
3. NEVER read, print, modify, or commit server/.env, and NEVER disable TLS/SSL verification.
4. Preserve all 5 verified live HOT V3 API rules documented in Rule G4 of 11_ANTIGRAVITY_TO_CODEX_MASTER_SDLC_HANDOVER.md (especially GET /products/${productId ?? 0}, POST /products/recharge, ProductIDs 100/200/41/24/15/42/40/30..33/35/47/111, AllNetworks check order, and Brian Lupao's verified emails).
5. Execute BATCH-0 through BATCH-7 (Tasks CDX-001 through CDX-027) systematically in dependency order with zero shortcuts. Run `powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1` after EVERY batch (`-WithWebBuild` on BATCH-7), commit atomically per batch, and update 12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md until all 27 tasks are 100% DONE and verified green for Antigravity piloting handback.
```
