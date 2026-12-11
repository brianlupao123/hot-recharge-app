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

## 2. Batch gate verification log

Gate command for each batch `powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1`.

The current batch is identified by its commit subject. The next batch appends the resolved SHA because a commit cannot contain its own SHA.

- BATCH-0 passed. Server 17/17, 0 failures. Server and mobile TypeScript reported 0 errors. Mobile guards skipped because the package has no test script. `dist/download.html` and `dist/apk-qr.png` present. The legacy test's ledger path was redirected to a temporary directory using a test-process preload, with HOT and database credentials removed from the test environment.
- BATCH-0 commit `93125e1145563c825516519eb827c98597d3d096`.
- BATCH-1 passed. Server 17/17, 0 failures. Server and mobile TypeScript reported 0 errors. Mobile guards skipped. Both Judge QR Hub assets present. The original tests ran with the same isolated ledger preload used in BATCH-0.
- BATCH-1 commit `0e5db29cd2c23b50969490391e458806bd03b414`.
- BATCH-2 passed. Server 17/17, 0 failures. Server and mobile TypeScript reported 0 errors. Mobile guards skipped. Both Judge QR Hub assets present. The npm registry was reachable over verified HTTPS outside the DNS-restricted sandbox and installed `pg`. The gate used isolated JSON storage. A real PostgreSQL service and HOT V3 float were outside the gate.
