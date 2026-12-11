# Codex Full-SDLC Implementation Marking Ledger

- Workspace `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app`
- Handover `11_ANTIGRAVITY_TO_CODEX_MASTER_SDLC_HANDOVER.md`
- Immutable baseline `fd135701b7d8f0f84c382592cf6cfeac3e3054a7` (`pre-codex-baseline`)
- Execution branch `feat/codex-sdlc-hardening`
- The frozen registers remain untouched. Verification uses isolated data and offline HOT V3 behavior.

## 1. Task-by-task marking checklist

| Task | Batch | Summary | Status | Commit | Files and verification |
| --- | --- | --- | --- | --- | --- |
| CDX-001 | BATCH-0 | Verify branch and baseline | DONE | `feat(batch-0): record verified baseline` | No source changes. Baseline and tag resolve to the SHA above. Server 17/17. Server and mobile TypeScript checks passed. |
| CDX-002 | BATCH-0 | Initialize the implementation ledger | DONE | `feat(batch-0): record verified baseline` | Created this ledger. The gate verified the two protected registers and both Judge QR Hub assets. |
| CDX-003 | BATCH-1 | Add typed runtime configuration, Harare time zone, limits and StockAccounts | DONE | `feat(batch-1): harden recharge domain and catalog` | Created `server/src/config/{constants,index}.ts`. Updated server startup and HOT V3 adapter to consume config. |
| CDX-004 | BATCH-1 | Enforce currency and catalog limits, calculate statutory VAT in minor units | DONE | Same as CDX-003 | Created `server/src/domain/value-objects/Money.ts` and `tariffs/statutoryTaxPolicy.ts`. Updated `routes/api.ts` and `services/zimraFiscal.ts`. |
| CDX-005 | BATCH-1 | Extract domain entities, tariff, and carrier logic | DONE | Same as CDX-003 | Created `domain/entities/{hotV3,ledger}.ts`, `domain/repositories/{IHotV3Gateway,ILedgerRepository}.ts`, `domain/tariffs/zetdcTariffEngine.ts` and `domain/telecom/carrierPrefixResolver.ts`. Updated `types/index.ts` and `services/database.ts`. |
| CDX-006 | BATCH-1 | Move and expand HOT V3 fallback catalog | DONE | Same as CDX-003 | Replaced `services/mockData.ts` with `infrastructure/hot-v3/hotV3FallbackCatalog.ts`. Updated the API routes, adapter and original suite imports. |
| CDX-007 | BATCH-2 | Single-flight refresh, catalog and stock caching, timeout reconciliation, telemetry | DONE | `feat(batch-2): add resilient gateway and durable storage` | Moved the adapter to `infrastructure/hot-v3/hotRechargeV3Adapter.ts`. Kept the original adapter import as a shim. |
| CDX-008 | BATCH-2 | Configure PostgreSQL and atomic JSON ledger drivers | DONE | Same as CDX-007 | Created `migrations/001_initial_fintech_ledger.sql` and `infrastructure/persistence/{ledgerStore,ledgerSeed,postgresLedgerStore,atomicJsonLedgerStore,configuredLedgerStore}.ts`. Updated `services/database.ts`, `db/postgres.ts`, `routes/{api,auth,webhooks}.ts`, the ledger entities, and server package manifests. |
| CDX-009 | BATCH-2 | Upgrade PIN verification, lock out repeated failures, and mask audit PII | DONE | Same as CDX-007 | Created `infrastructure/security/{pinCrypto,piiMasker}.ts` and `server/tests/setup.cjs`. Updated the original suite to await durable writes. |
| CDX-010 | BATCH-3 | Extract request security, validation, durable idempotency and audit middleware | DONE | `feat(batch-3): modularize gateway and verify route contracts` | Created `server/src/middleware/{authenticate,botWafGuard,correlationId,errorHandler,idempotency,piiAuditLogger,rateLimiter,securityHeaders,validate}.ts`. Extended the ledger stores and migration for idempotency. |
| CDX-011 | BATCH-3 | Implement seven API modules, settlement reporting and finance access | DONE | Same as CDX-010 | Created `server/src/modules/{accounts,admin,auth,catalog,customers,fiscal,recharges}/` and `modules/serviceContext.ts`. Removed `server/src/routes/{api,auth,webhooks}.ts`. Added fiscal invoice storage and verification. Updated the mobile auth service, context and ViewModel to pass the existing Terms and human-verification values to the server. |
| CDX-012 | BATCH-3 | Separate the Express factory, router and listener | DONE | Same as CDX-010 | Created `server/src/{app,router}.ts`. Updated `server/src/server.ts` for HTTP, WebSockets and shutdown. Updated `server/Dockerfile` to copy ledger migrations. |
| CDX-013 | BATCH-3 | Cover money, security, transport and live route contracts with offline tests | DONE | Same as CDX-010 | Added 47 tests under `server/tests/{unit,integration,guards}/`, including `guards/routeWiring.test.ts`. Added two test helpers, `run.cjs` and `tsconfig.json`. Updated `server/package.json` and isolated the test environment in `tests/setup.cjs`. |

## 2. Batch gate verification log

Gate command for each batch `powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1`.

The current batch is identified by its commit subject. The next batch appends the resolved SHA because a commit cannot contain its own SHA.

- BATCH-0 passed. Server 17/17, 0 failures. Server and mobile TypeScript reported 0 errors. Mobile guards skipped because the package has no test script. `dist/download.html` and `dist/apk-qr.png` present. The legacy test's ledger path was redirected to a temporary directory using a test-process preload, with HOT and database credentials removed from the test environment.
- BATCH-0 commit `93125e1145563c825516519eb827c98597d3d096`.
- BATCH-1 passed. Server 17/17, 0 failures. Server and mobile TypeScript reported 0 errors. Mobile guards skipped. Both Judge QR Hub assets present. The original tests ran with the same isolated ledger preload used in BATCH-0.
- BATCH-1 commit `0e5db29cd2c23b50969490391e458806bd03b414`.
- BATCH-2 passed. Server 17/17, 0 failures. Server and mobile TypeScript reported 0 errors. Mobile guards skipped. Both Judge QR Hub assets present. The npm registry was reachable over verified HTTPS outside the DNS-restricted sandbox and installed `pg`. The gate used isolated JSON storage. A real PostgreSQL service and HOT V3 float were outside the gate.
- BATCH-2 commit `4e87acfefc153a6cf385de39e377cca3812c117b`.
- BATCH-3 passed. Server 64/64, including the original 17/17 and 47 new tests. Server source, server test sources and mobile TypeScript checks reported 0 errors. Mobile guards skipped because the package has no test script. Both Judge QR Hub assets were present.
- PostgreSQL migration smoke test. An in-memory PostgreSQL engine applied the migration twice, found all nine tables and rejected all three audit log mutations (update, delete and truncate).

## 3. Checkpoint 1 handback

- The BATCH-3 commit is identified by `git log -1 --format=%H --fixed-strings --grep="feat(batch-3): modularize gateway and verify route contracts"`. Use `git diff-tree --no-commit-id --name-status -r -M <batch-commit>` for the exact Git file manifest.
- Offline mocks and guards covered the indexed catalog URL and Universal classification, both official recharge routes and completion fields, the verified product IDs and fallback alias, and all three accepted candidate email identifiers.
- Live upstream access uses `HOT_LIVE_OPERATOR_USER_IDS`. Finance access uses `RECONCILIATION_USER_IDS`. Production callbacks require the corresponding provider signing secret. Guest preview transactions use isolated demo storage when live V3 is configured.
- The checkpoint verifies the application with offline HOT transport and JSON ledger tests and verifies the migration separately. Managed PostgreSQL connectivity, live provider callbacks and HOT float reconciliation belong to the pilot.

## 4. Checkpoint 2 execution

| Task | Batch | Status | Evidence |
| --- | --- | --- | --- |
| CDX-014 | BATCH-4 | DONE | Split mobile transport, storage, repositories and domain logic. Kept both service shims. Wired ZESA and Dashboard settlement, wallet deposit, transaction analytics, and scoped outbox replay. |
| CDX-015 | BATCH-4 | DONE | Preserved 4xx gateway responses, limited auth fallback to transport failures, migrated PIN records to salted digests and reset navigation on logout or bearer expiry. |
| CDX-016 | BATCH-4 | DONE | Added Expo biometric verification for a previously PIN-verified session. Android hardware verification requires a native build. |
| CDX-017 | BATCH-5 | DONE | Virtualized the Vault and Airtime bundle lists with keyboard-safe list headers and bounded render windows. |
| CDX-018 | BATCH-5 | DONE | Bumped Android version code to 4 and turned off backups in the Expo manifest. |

- Checkpoint 1 closed at `c4ce567f26e2121664c863c0c2a1c5fac778359c`.
- BATCH-4 passed `powershell -ExecutionPolicy Bypass -File .\\scripts\\verify-codex-gate.ps1`. Server 64/64, both TypeScript checks passed, both Judge QR Hub assets present, mobile guard tests skipped because no mobile test script is configured. The BATCH-4 commit subject is `feat(batch-4): wire mobile gateway and secure sessions`.
- Production payment initiation uses the existing gateway contract and reports pending until provider confirmation. Offline submissions keep their reference and pending state in the Vault. The sandbox gateway can credit signed-in demo accounts and complete reserved recharges.
- BATCH-4 commit `8adb723a1aff0d91ec3e7fb747666624bd18109a`.
- BATCH-5 passed `powershell -ExecutionPolicy Bypass -File .\\scripts\\verify-codex-gate.ps1`. Server 64/64, both TypeScript checks passed, both Judge QR Hub assets present, mobile guard tests skipped. The BATCH-5 commit subject is `feat(batch-5): virtualize lists and harden Android backups`. Android API 24 device performance remains a pilot measurement.
