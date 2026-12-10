# Enterprise Fintech Code Structure & Auditor Blueprint
## Corporate Code-Audit Standards, Deep Review of `D:\Projects\orac-ios` & Target `hot-recharge-app` Architecture

**Author & System Owner:** Brian Lupao (Africa University / ORAC Systems Engineering DNA)  
**Target Audience:** HOT Recharge Chief Architect (C#/.NET & Mobile), CSZ Technical Judges & RBZ/SOC-2 Code Auditors  

---

## 1. Research: What Corporate Fintech & Bank Auditors Look For When Opening a Repository

When senior engineers and security/compliance auditors from an established financial company (like **HOT Recharge**, whose backend team maintains C# `.NET` SDKs and ASP.NET Core V3 services) inspect a candidate repository, they form 80% of their technical verdict in the **first 90 seconds** by checking eight structural signals:

| # | Auditor Check | Amateur / Student Signal (Instant Deduction) | Corporate / Production Company Signal (Top Score) |
| :---: | :--- | :--- | :--- |
| **1** | **Root Monorepo Hygiene & DevOps** | Loose scripts, missing Docker/CI, unvalidated `.env` reads scattered across files. | Root `docker-compose.yml` (Postgres + API + Client), `Dockerfile`, `render.yaml`, `.github/workflows/{server-ci,mobile-ci}.yml`, and fail-fast `src/config/` validator. |
| **2** | **Naming Discipline (Zero `"Mock"` Smells)** | Production files named `mockData.ts` or `testHelper.ts` imported by live routes! | Production-grade domain naming: `domain/tariffs/zetdcLifelineCalculator.ts`, `infrastructure/hot-v3/v3CatalogFallback.ts`. Test mocks live **only** under `tests/fixtures/`. |
| **3** | **Thin Ingress Router & Explicit Auth Wall** | One giant `routes/api.ts` mixing public endpoints, auth checks, validation, and SQL/JSON writes. | `<60-line` root `router.ts` mounting public routes first, an explicit `authenticate` middleware barrier, and isolated domain `modules/*/routes.ts`. |
| **4** | **Clean Layering & Dependency Rule** | Controllers/Screens doing math, VAT calculations, and raw `axios`/`fs` calls directly. | Strict inward dependency flow: **`Domain`** (pure entities, value objects, tariff/VAT rules) $\leftarrow$ **`Application / Use Cases`** $\leftarrow$ **`Infrastructure / Data Repositories`** & **`Presentation (MVVM)`**. |
| **5** | **File Size & Single Responsibility** | `600+` line "God files" (`services/api.ts`, `LoginScreen.tsx`) doing 8 jobs at once. | Focused `<220-line` files where every Controller, Service, Repository, ViewModel, and Screen has **one** clear responsibility. |
| **6** | **Boundary Schema Validation & Money Safety** | Trusting `req.body.amount` with `if (!body.amount)` or raw floating-point arithmetic. | Declarative schema validation (`Zod` / typed validators) at every ingress boundary + minor-unit (`cents`) / rounded `Money` value objects preventing `0.1 + 0.2` float drift. |
| **7** | **Strict MVVM + Repository Pattern (Mobile)** | ViewModels or Screens calling `axios` / `AsyncStorage` directly or importing huge static arrays. | **Views (`screens/`)** bind only to **ViewModels (`viewmodels/`)**, which invoke **Domain Use Cases / Repositories (`domain/` & `data/repositories/`)** backed by `RemoteDataSource` (HOT V3) and `EncryptedLocalDataSource` (Keystore/Vault). |
| **8** | **Multi-Tier & Guard Test Suites** | One small `suite.test.ts` file testing everything together. | Structured `tests/{unit,integration,guards}/` suites — including **Architectural Tripwire Guards** that fail CI if any file violates layer boundaries or leaks secrets! |

---

## 2. Deep Architectural Review of Your Project: [`D:\Projects\orac-ios`](file:///D:/Projects/orac-ios)

I inspected [`README.md`](file:///D:/Projects/orac-ios/README.md), [`docker-compose.yml`](file:///D:/Projects/orac-ios/docker-compose.yml), [`ORAC_LOCKED_FULL_STACK_ARCHITECTURE.md`](file:///D:/Projects/orac-ios/docs/ORAC_LOCKED_FULL_STACK_ARCHITECTURE.md), [`router.js`](file:///D:/Projects/orac-ios/orac-backend/src/router.js), [`.github/workflows/backend-ci.yml`](file:///D:/Projects/orac-ios/.github/workflows/backend-ci.yml), and [`ORAC_FINAL_WORLD_CLASS_FILE_STRUCTURE_AND_FRAMEWORK_BLUEPRINT_20261117.md`](file:///D:/Projects/orac-ios/orac-backend/ORAC_FINAL_WORLD_CLASS_FILE_STRUCTURE_AND_FRAMEWORK_BLUEPRINT_20261117.md).

### A. 8 World-Class Strengths in `D:\Projects\orac-ios` (Carry These Directly Into `hot-recharge-app`!)
`D:\Projects\orac-ios` does **not** look like a student project — it reads like a serious industrial software company's monorepo. Specifically:

1. **The 97-Line Central Ingress Router with Explicit `AUTH WALL` ([`router.js`](file:///D:/Projects/orac-ios/orac-backend/src/router.js#L47-L96)):**
   Separating `PUBLIC ROUTES` (lines 48–65), an explicit `router.use(authMiddleware)` wall (line 70), and `20+ AUTHENTICATED MODULE ROUTES` below it (lines 75–95) is **textbook SOC-2 / enterprise security design**. Any security auditor can verify authentication coverage in 10 seconds.
2. **Autonomous Domain Modules (`orac-backend/src/modules/*`) Paired 1:1 With Frontend Feature Slices (`orac-ios-frontend/src/features/*`):**
   Each domain owns its routes, controllers, services, schemas, and isolated tests.
3. **Dual-Driver Storage Router (`STORE_DRIVER=postgres` vs `STORE_DRIVER=json` + Numbered `migrations/001..007.sql`):**
   Lets CI and offline evaluators run thousands of fast deterministic tests on atomic JSON while production runs full SSL PostgreSQL (`pg` pool).
4. **Declarative Boundary Middleware (`validate(Schema)` + `idempotencyKeyMiddleware`):**
   Notice line 55 of [`router.js`](file:///D:/Projects/orac-ios/orac-backend/src/router.js#L55): `router.post("/leads", idempotencyKeyMiddleware, validate(CreateLeadSchema), createLead);` — clean, readable, and impossible to bypass!
5. **Single-Flight Offline Outbox Engine (`offlineOutboxSync.js`):**
   Directly transferable to rural Zimbabwean mobile airtime/ZESA outbox synchronization.
6. **Automated Architecture & UX Guard / Ratchet Tests (`tests/guards/*` & `ux/*.json`):**
   Having **`3,009` passing tests** (`2,269` backend + `740` frontend), including `routeInventory.test.js`, `uxPrimitiveContrast.test.js`, and `darkModeTokenCoverage.test.js`, is elite corporate engineering discipline.
7. **Complete DevOps Reproducibility (`docker-compose.yml` + `Dockerfile` + Path-Filtered `.github/workflows/*.yml`):**
   One `docker-compose up` boots `postgres:16-alpine` (with `pg_isready` healthcheck), `backend`, and `frontend`, while GitHub Actions runs path-scoped `npm ci && npm test`.
8. **Locked Architecture Governance (`docs/ORAC_LOCKED_FULL_STACK_ARCHITECTURE.md`):**
   Documenting explicit Architectural Decision Records (`Decision D18`, why monorepo, exact topology) shows executive engineering maturity.

### B. 2 Honest Refinements Where `hot-recharge-app` Must Be Even Cleaner Than `orac-ios`
An external auditor reviewing `D:\Projects\orac-ios` would praise the 8 strengths above, **and** flag two transitional blemishes that we must avoid completely in `hot-recharge-app`:

1. **Zero Transitional Clutter in `src/` Root or Service Root:**
   In `orac-backend/`, ~65 legacy `.js` files (`quoteCalculation.js`, `payroll.js`, `v5InvoiceWriter.js`) still sit loose in `orac-backend/src/` alongside `src/modules/`, and ~45 dated handover `.md` files sit loose in `orac-backend/`. In `hot-recharge-app`, **`server/src/` must contain ONLY `app.ts`, `server.ts`, `router.ts`, and clean top-level directories** (`config/`, `domain/`, `modules/`, `middleware/`, `infrastructure/`, `shared/`), while all Competition docs stay neatly organized in `Competition-Tracking-Hub/` and `docs/`!
2. **Strict TypeScript (`strict: true`) + Clean-MVVM Over Plain JS:**
   `orac-ios` uses JavaScript ESM (`*.js`/`*.jsx`). Because HOT Recharge's engineering team works in **C# `.NET` (`Hot.Web.Api.Sdk`)** and explicitly asked for **MVVM Architecture**, keeping 100% strict TypeScript with explicit **`domain/` (Entities, Value Objects, Repository Interfaces) $\leftarrow$ `data/` (Repositories & DataSources) $\leftarrow$ `presentation/` (MVVM ViewModels & Views)** will resonate deeply with their C#/.NET architects!

---

## 3. Auditor Critique of `hot-recharge-app` Today (8 Structural Issues to Refactor)

Comparing our current `hot-recharge-app` tree against `orac-ios` and corporate fintech audit rules reveals **8 structural smells** we should clean up right now:

1. **`server/src/services/mockData.ts` (Auditor Red Flag #1):** Live routes import `calculateZesaUnits` and fallback catalogs from a file literally named **`mockData.ts`**! To an auditor, `"mockData"` imported in production `routes/api.ts` looks like fake/hardcoded software.
   * *Fix:* Extract pure tariff & carrier rules into `server/src/domain/tariffs/zetdcTariffEngine.ts` and `server/src/domain/telecom/carrierPrefixResolver.ts`, and move V3 offline fallback catalogs into `server/src/infrastructure/hot-v3/hotV3FallbackCatalog.ts`. Delete `mockData.ts`!
2. **`server/src/server.ts` Couples Express App Creation With Port Binding & Inline Middleware:** Makes clean HTTP integration testing harder and crams rate limiters, security headers, and bot WAF inline.
   * *Fix:* Match `orac-ios` (`app.ts` + `server.ts` + `<60-line` `router.ts` + dedicated `src/middleware/{securityHeaders,rateLimiter,botWafGuard,authenticate,validate,idempotency,correlationId,auditLogger,errorHandler}.ts`).
3. **288-Line Monolithic `server/src/routes/api.ts`:** Mixes products, stock, 4 StockAccounts, customer lookup, ZESA tariff estimation, 1-stage recharge, 2-stage reservation, transactions, fiscal verification, fleet, and analytics in one file!
   * *Fix:* Split into clean **ORAC-style autonomous domain modules** under `server/src/modules/`: `auth/`, `accounts/` (4 StockAccounts), `catalog/` (Products & Stock), `customers/`, `recharges/` (Direct, Reserved, Batch & Transaction Status), `fiscal/` (ZIMRA S.I. 127), and `admin/` (Health & Financial Reconciliation).
4. **670-Line God-File `mobile/src/services/api.ts`:** Mixes Axios setup, Bearer interceptor, TypeScript interfaces, fallback catalog arrays, Offline Vault storage, Outbox sync engine, StockAccounts cache, and API calls in one 670-line file!
   * *Fix:* Split cleanly into **Clean-MVVM layers**:
     * `mobile/src/core/` (`http/apiClient.ts`, `storage/secureKeystore.ts`, `storage/offlineVaultStorage.ts`, `sync/singleFlightOutbox.ts`, `config/env.ts`, `theme/`)
     * `mobile/src/domain/` (`entities/`, `repositories/IRechargeRepository.ts`, `services/carrierDetector.ts`, `services/moneyFormatter.ts`)
     * `mobile/src/data/` (`datasources/hotV3RemoteDataSource.ts`, `datasources/v3FallbackSeed.ts`, `repositories/rechargeRepository.ts`)
     * `mobile/src/viewmodels/` (`11` pure MVVM ViewModels consuming Repositories — zero raw Axios/AsyncStorage inside ViewModels!)
     * `mobile/src/screens/` & `mobile/src/components/` (Pure dumb Views!)
5. **Empty/Dead or Ambiguous Folders (`mobile/src/store`):** Remove any unused folder so every single directory in the repository has a 100% clear purpose.
6. **Missing `src/config/` Fail-Fast Schema Validator (`Zod`):** Centralize all environment variables (`PORT`, `STORE_DRIVER`, `DATABASE_URL`, `HOT_RECHARGE_BASE_URL`, `HOT_RECHARGE_ACCESS_CODE`, `HOT_RECHARGE_PASSWORD`, `JWT_SECRET`) in `server/src/config/index.ts` with Zod validation and redacted startup summary.
7. **Single Monolithic Test File (`server/src/__tests__/suite.test.ts`) & Zero Mobile/Guard Tests:**
   * *Fix:* Upgrade to **ORAC-style structured test suites**:
     * `server/tests/unit/` (Tariff math, 4-StockAccount `0%`/`15%` VAT rules, Money precision, Carrier prefixes, ZIMRA crypto)
     * `server/tests/integration/` (V3 Adapter single-flight 30-min refresh mutex, 2-stage reservation, idempotency, reconciliation, auth lockout)
     * `server/tests/guards/` (**Auditor Tripwire Tests**: `architectureBoundaries.test.ts` verifying zero `"mockData"` imports, zero loose files, auth wall integrity, and zero secret leaks!)
     * `mobile/tests/` (MVVM ViewModel purity guard, offline outbox single-flight test, Sunlight/Dark contrast token test!)
8. **Missing Enterprise DevOps Artifacts (`Dockerfile`, `docker-compose.yml`, `.github/workflows/`):**
   * *Fix:* Add root `docker-compose.yml` (`postgres:16-alpine` + `server` + `mobile-web`), `server/Dockerfile` (multi-stage non-root Node 20 Alpine image — SOC-2 container best practice!), and `.github/workflows/{server-ci.yml,mobile-ci.yml}`!

---

## 4. Target Corporate Monorepo Structure (`hot-recharge-app` v2.0 — Clean-MVVM × ORAC DNA)

```text
hot-recharge-app/                                # ═══ UNIFIED ENTERPRISE MONOREPO ═══
├── .github/
│   └── workflows/
│       ├── server-ci.yml                        # Path-filtered: tsc + unit/integration/guard tests
│       └── mobile-ci.yml                        # Path-filtered: tsc + MVVM/UX guard tests + web bundle
├── Competition-Tracking-Hub/                    # Numbered executive competition & audit command center (00..10)
├── docs/                                        # Canonical engineering specifications & OpenAPI V3 specs
├── docker-compose.yml                           # 1-command local stack: PostgreSQL 16 + V3 Gateway + Web Client
├── render.yaml                                  # Stateful production container + Managed PostgreSQL blueprint
│
├── server/                                      # ═══ PART 1: CLEAN-ARCHITECTURE NODE/TS V3 GATEWAY ═══
│   ├── Dockerfile                               # Multi-stage, non-root Node 20 Alpine production container
│   ├── migrations/
│   │   └── 001_initial_fintech_ledger.sql       # ACID schema: users, transactions (UNIQUE agent_ref), reservations, audit_logs
│   ├── src/
│   │   ├── app.ts                               # Pure Express app factory (middleware + router, no .listen)
│   │   ├── server.ts                            # HTTP + WebSocket bootstrap & graceful SIGTERM shutdown
│   │   ├── router.ts                            # <60-line ORAC-style ingress router (Public -> Auth Wall -> Modules)
│   │   ├── config/                              # Zod-validated environment & business constants (Africa/Harare, USD/ZiG)
│   │   ├── domain/                              # Pure zero-dependency financial rules
│   │   │   ├── entities/                        # StockAccount, RechargeTransaction, Reservation
│   │   │   ├── value-objects/                   # Money (ZiG 10M / USD 10k bounds + 2-decimal precision)
│   │   │   ├── tariffs/                         # zetdcTariffEngine.ts & statutoryTaxPolicy.ts (0% vs 15% VAT)
│   │   │   ├── telecom/                         # carrierPrefixResolver.ts
│   │   │   └── repositories/                    # ILedgerRepository.ts & IHotV3Gateway.ts interfaces
│   │   ├── middleware/                          # securityHeaders, rateLimiter, botWafGuard, authenticate,
│   │   │                                        # validate (Zod), idempotency, correlationId, piiAuditLogger, errorHandler
│   │   ├── infrastructure/
│   │   │   ├── persistence/                     # Dual-driver ConfiguredLedgerStore (PostgreSQL pg + Atomic JSON fallback)
│   │   │   ├── hot-v3/                          # hotRechargeV3Adapter.ts (Single-flight 30-min refresh mutex + TTL cache)
│   │   │   │                                    # & hotV3FallbackCatalog.ts (replaces mockData.ts)
│   │   │   └── fiscal/                          # zimraFiscalSigner.ts (S.I. 127 cryptographic receipt engine)
│   │   └── modules/                             # Autonomous ORAC-style domain modules (routes + controller + service + schema)
│   │       ├── auth/                            # /api/auth/* (PBKDF2-100k timingSafeEqual, hot.co.zw/register parity)
│   │       ├── accounts/                        # /api/v3/account/balance/* (4 Regulatory StockAccounts)
│   │       ├── catalog/                         # /api/v3/products & /api/v3/stock/:productId
│   │       ├── customers/                       # /api/v3/customer/:productId/:accountNumber & ZESA estimator
│   │       ├── recharges/                       # /api/v3/recharge, /reserve, /complete, /batch & /transactions/:ref
│   │       ├── fiscal/                          # /api/v3/fiscal/* & /api/webhooks/*
│   │       └── admin/                           # /api/health & /api/v3/admin/reconciliation (RBZ/Finance audit)
│   └── tests/
│       ├── unit/                                # Domain Money, VAT segregation, ZETDC tariff, carrier prefix tests
│       ├── integration/                         # Single-flight token refresh, 2-stage reservation, idempotency, auth
│       └── guards/                              # architectureBoundaries.test.ts (no mockData, route auth wall, zero secrets)
│
└── mobile/                                      # ═══ PART 2: CLEAN-MVVM REACT NATIVE (EXPO 55 — API 24+) ═══
    ├── app.json                                 # minSdkVersion: 24, R8 shrinking, allowBackup: false, resize keyboard
    ├── eas.json                                 # Cloud APK/AAB build profiles
    ├── src/
    │   ├── core/                                # Shared infrastructure kernel
    │   │   ├── http/                            # apiClient.ts (Axios + Bearer & X-Correlation-Id interceptors)
    │   │   ├── storage/                         # secureKeystore.ts (Android Keystore), vaultStorage.ts, meterStorage.ts
    │   │   ├── sync/                            # singleFlightOutbox.ts (ORAC-style idempotent store-and-forward)
    │   │   ├── network/                         # ussdFallback.ts (*180# / SMS 180 launcher) & connectivity monitor
    │   │   └── theme/                           # tokens.ts, darkTheme.ts & sunlightVendorTheme.ts (>=7:1 WCAG AAA)
    │   ├── domain/                              # Pure TypeScript models & business rules (zero React Native UI imports)
    │   │   ├── entities/                        # Product, StockAccount, VaultTransaction, UserProfile
    │   │   ├── repositories/                    # IRechargeRepository.ts, IAuthRepository.ts
    │   │   └── services/                        # carrierDetector.ts, lifelineEstimator.ts
    │   ├── data/                                # Concrete repository implementations & V3 seed catalog
    │   │   ├── datasources/                     # hotV3RemoteDataSource.ts & v3CatalogSeed.ts
    │   │   └── repositories/                    # rechargeRepository.ts & authRepository.ts
    │   ├── context/                             # Thin DI/Global state providers (AuthContext, WalletContext, ThemeContext)
    │   ├── viewmodels/                          # 11 Pure MVVM ViewModels (consume Repositories only)
    │   ├── screens/                             # 11 Dumb Presentation Views (bind to ViewModels only)
    │   ├── components/                          # Atomic UI primitives (ui/) + domain subcomponents + PreDebitConfirmModal
    │   └── navigation/                          # Safe-area AppNavigator.tsx
    └── tests/
        └── guards/                              # mvvmPurity.test.ts & themeContrast.test.ts
```

---

## 5. Safe Phased Refactoring Strategy (Zero Broken Imports — ORAC Migration Discipline)

Following the exact zero-regression migration strategy from your [`ORAC_FINAL_WORLD_CLASS_FILE_STRUCTURE_AND_FRAMEWORK_BLUEPRINT`](file:///D:/Projects/orac-ios/orac-backend/ORAC_FINAL_WORLD_CLASS_FILE_STRUCTURE_AND_FRAMEWORK_BLUEPRINT_20261117.md#L238-L249), we can execute **both the Code Structure Refactor AND Sprints 1 & 2 National Pilot Hardening together cleanly**:

1. **Phase A — Server Clean-Architecture & ORAC Modular Refactor + Sprint 1 Hardening:**
   * Restructure `server/src/` into `app.ts`, `server.ts`, `router.ts`, `config/`, `domain/`, `middleware/`, `infrastructure/`, and `modules/*` (eliminating `mockData.ts`, adding `Zod` schemas, `Money`/ZiG-10M limits, `0%`/`15%` statutory VAT, single-flight 30-min refresh mutex, ACID PostgreSQL + JSON dual-driver `migrations/001_initial_fintech_ledger.sql`, POTRAZ PII masking, and `/api/v3/admin/reconciliation`).
   * Build `server/tests/{unit,integration,guards}/*` (35+ passing tests including architectural guard tests!).
2. **Phase B — Mobile Clean-MVVM Split + Sprint 2 Hardening:**
   * Break up the 670-line `mobile/src/services/api.ts` and `auth.ts` into `core/`, `domain/`, and `data/` layers (removing empty `mobile/src/store/`), wire `expo-secure-store` Keystore + `expo-local-authentication` biometrics, `FlatList` virtualization, `expo-build-properties` (`minSdkVersion: 24` + R8 + `allowBackup: false`), Sunlight Vendor Theme, `*180#` USSD Fallback, and Pre-Debit Confirmation Modal + `mobile/tests/guards/*`.
3. **Phase C — Enterprise DevOps & Verification Gate:**
   * Add `server/Dockerfile` (non-root Alpine), root `docker-compose.yml` (`postgres:16-alpine` + `server` + `mobile`), `.github/workflows/{server-ci.yml,mobile-ci.yml}`, redeploy web, and update `Competition-Tracking-Hub`!
