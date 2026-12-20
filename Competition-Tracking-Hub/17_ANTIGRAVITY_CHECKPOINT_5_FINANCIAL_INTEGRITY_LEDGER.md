# Antigravity Checkpoint 5 — Financial Transaction Integrity, Atomicity & Payment Recovery Ledger

- **Workspace:** `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app`
- **Release `main` Baseline:** `f66e29e56652e4122ce48ee0f6670b0d052836c7`
- **Starting Codex Handback Branch:** `codex/checkpoint-4-handback` (`83a3a7a1a8ea48c153ce0b6c391a1d4065a58d03`)
- **Execution Branch:** `feat/antigravity-checkpoint-5-financial-integrity`
- **Audit Source:** `Checkpoint-4-independent-audit.md` & `Checkpoint-4-wallet-audit.cjs`
- **Protected Historical Docs (`00`–`16`, `docs/ROUND_1_EXECUTION_REGISTER.md`, `render.yaml`) Touched?** `NO`
- **Secrets (`server/.env`) Read, Modified, or Staged?** `NO`
- **Live Transactions / Merges / Pushes / Deploys Executed?** `NO`

---

## 1. Independently Reproduced Pre-Fix Baseline (`83a3a7a`)

Executed `node "...\Checkpoint-4-wallet-audit.cjs"` from `server/` against isolated temporary JSON and local PostgreSQL 16 databases:

```json
{"driver":"temp-json","before":5,"issue":["error","simulated failure before order insert"],"afterFailure":4,"afterRecovery":4,"orderFound":false,"txFound":false,"recovery":{"expiredReservations":0,"settled":0,"refunded":0,"stillPending":0},"retry":[409,"Transaction confirmation is pending."],"paused":[503,"Temporary test pause"],"afterUnpause":[409,"Transaction confirmation is pending."],"mockCarrierCalls":0}
{"driver":"temp-json","first":500,"replay":200,"duplicate":true,"initial":4,"expected":6,"actual":4,"control":200,"controlDelta":2}
{"driver":"local-pg","before":5,"issue":["error","simulated failure before order insert"],"afterFailure":4,"afterRecovery":4,"orderFound":false,"txFound":false,"recovery":{"expiredReservations":0,"settled":0,"refunded":0,"stillPending":0},"retry":[409,"Transaction confirmation is pending."],"paused":[503,"Temporary test pause"],"afterUnpause":[409,"Transaction confirmation is pending."],"mockCarrierCalls":0}
{"driver":"local-pg","first":500,"replay":200,"duplicate":true,"initial":4,"expected":6,"actual":4,"control":200,"controlDelta":2}
```

---

## 2. Batch Status Summary

| Batch | Defect | Summary | Status | Commit SHA |
| :--- | :--- | :--- | :--- | :--- |
| `BATCH-13` | `FIN-001` | Atomic wallet debit, durable order creation, execution phases & crash recovery | `VERIFIED` | `08fab9fa3cb777972bf0fd3a98f9ac0e9ff23647` |
| `BATCH-14` | `FIN-002` | Durable provider-event lifecycle, leasing, atomic completion & callback recovery | `VERIFIED` | `2a51038d5ef1c7934448b2a6ff3623a39d0e8b98` |
| `BATCH-15` | `FIN-003` | Pre-dispatch pause refusal vs post-dispatch idempotency & mobile recovery UX | `VERIFIED` | `f77b1ab4f161ff3a15a43be1543e954a2b6bb411` |
| `BATCH-16` | All | Comprehensive financial integrity suite, >100-item FIFO fairness, mobile tests & PG16 concurrency benchmark | `VERIFIED` | `feat(batch-16): add comprehensive financial invariants, mobile recovery tests, and PG16 concurrency benchmark` |

---

## 3. Defect Records

### `FIN-001` — Non-Atomic Wallet Debit & Payment Order Creation (`CRITICAL`)
- **Status:** `VERIFIED`
- **Original Codex Reproduction:** Opening USD `5.00`; inject failure on `upsertPaymentOrder` immediately after `adjustUserBalance(-1.00)`; run `RechargeRecoveryWorker` 30 minutes ahead; retry same `agentReference`.
- **Independently Reproduced Baseline:** Identical on `temp-json` and `local-pg`: `before: 5`, `afterFailure: 4`, `afterRecovery: 4`, `orderFound: false`, `txFound: false`, `recovery: {expiredReservations:0, settled:0, refunded:0, stillPending:0}`, `retry: [409, "Transaction confirmation is pending."]`, `mockCarrierCalls: 0`.
- **Confirmed Root Cause:** `RechargeService.submit` committed `store.adjustUserBalance` and `database.upsertPaymentOrder` in separate persistence transactions. In addition, `AtomicJsonLedgerStore.mutate` mutated in-memory `this.state` prior to `persist()`, `AtomicJsonLedgerStore.load` dropped `systemControls`, and `RechargeService.submit` blindly attempted refunds on thrown transport errors after possible carrier acceptance.
- **Affected Files:** `server/src/middleware/errorHandler.ts`, `server/src/middleware/idempotency.ts`, `server/src/infrastructure/persistence/{ledgerStore,postgresLedgerStore,atomicJsonLedgerStore}.ts`, `server/src/services/database.ts`, `server/src/modules/recharges/{service,routes,recoveryWorker}.ts`, `server/tests/integration/batch13AtomicWalletOrders.test.ts`.
- **Implementation Approach:** Added explicit `FinancialExecutionPhase` tracking in `idempotency`; implemented atomic `debitWalletAndCreateOrder` (single PG16 `BEGIN..COMMIT` with `system_controls FOR SHARE`, row-locked `stock_accounts FOR UPDATE`, plain `INSERT INTO hot_ledger.payment_orders`; cloned atomic `mutate`/`persist` on JSON); added `transitionOrderToDispatching` (`WALLET_DEBITED` -> `FULFILLMENT_PENDING`), atomic `refundOrder` inside `commitIdempotency`, atomic `finalizeOrderRecovery`, pre-dispatch `INITIATED` persistence in `/payments/initiate`, and FIFO paginated recovery (`sortOrder: 'asc'`). Stopped blind refunds on thrown uncertain transport errors.
- **Schema Changes:** None required for `BATCH-13`.
- **Before / After Balance & Carrier Evidence:**
  - Before (`83a3a7a`): `$5.00` -> `$4.00` after failure -> `$4.00` after recovery -> retry `409` pending (`0` carrier calls).
  - After (`08fab9f`): `$5.00` -> **`$5.00`** after failure (`orderFound: false`, `txFound: false`, `0` carrier calls) -> retry succeeds once (`$4.00`, `1` carrier call, `DELIVERED`); duplicate replay leaves `$4.00` (`1` carrier call).
- **JSON Evidence (`batch13AtomicWalletOrders.test.ts`):** `3/3` passed (disk persistence failure rollback, lost transport response hold + restart settlement, pre-dispatch crash refund, duplicate refund idempotency, concurrent duplicate & overspend protection).
- **PostgreSQL 16 Evidence (`batch13AtomicWalletOrders.test.ts`):** `3/3` passed (injected `INSERT INTO hot_ledger.payment_orders` SQL rollback, same recovery/idempotency/concurrency invariants, `0` skipped).
- **Remaining Limitations:** Live carrier settlement & real-money pilot still require operator float policy alignment and post-Codex approval.
- **Exact Commit SHA:** `08fab9fa3cb777972bf0fd3a98f9ac0e9ff23647`

### `FIN-002` — Provider Event Recorded Before Settlement Treated as Duplicate (`CRITICAL`)
- **Status:** `VERIFIED`
- **Original Codex Reproduction:** Opening USD `4.00`; deliver signed USD `2.00` EcoCash deposit callback; fail `getUserById` transiently after event receipt; replay identical callback; run recovery worker.
- **Independently Reproduced Baseline:** Identical on `temp-json` and `local-pg`: `first: 500`, `replay: 200`, `duplicate: true`, `initial: 4`, `expected: 6`, `actual: 4`, `control: 200`, `controlDelta: 2`.
- **Confirmed Root Cause:** `webhooks.ts` called `recordProviderEvent` unconditionally before lookup/credit, and subsequent replay treated mere event receipt as completed duplicate without verifying financial settlement.
- **Affected Files:** `server/migrations/005_provider_event_lifecycle_and_recovery.{sql,down.sql}`, `server/src/domain/entities/ledger.ts`, `server/src/infrastructure/persistence/{ledgerStore,postgresLedgerStore,atomicJsonLedgerStore}.ts`, `server/src/services/database.ts`, `server/src/modules/fiscal/{providerEventProcessor,webhooks}.ts`, `server/src/modules/recharges/recoveryWorker.ts`, `server/tests/integration/batch14ProviderEventRecovery.test.ts`.
- **Implementation Approach:** Added explicit provider-event lifecycle (`RECEIVED`, `PROCESSING`, `PROCESSED`, `RETRY_PENDING`, `FAILED`, `MANUAL_REVIEW`), multi-instance lease ownership/expiry, atomic `completeProviderEventWithEffects` committing balance credit + order status + recovery exception + `PROCESSED` together, conflict/amount/currency/recipient binding checks, `ProviderEventProcessor` shared between webhooks and `RechargeRecoveryWorker`, version-synced multi-handle `AtomicJsonLedgerStore`, and operational metric alerts (`UNRESOLVED_PROVIDER_EVENTS`, `MANUAL_REVIEW_PROVIDER_EVENTS`).
- **Schema Changes:** `server/migrations/005_provider_event_lifecycle_and_recovery.sql` & `.down.sql` (reversible rollback & re-apply verified on PG16).
- **Before / After Balance Evidence:**
  - Before (`83a3a7a`): `$4.00` opening, `500` first, `200 duplicate: true` replay, `$4.00` actual (`$6.00` expected).
  - After (`2a51038`): `$4.00` opening, `500` first (`RETRY_PENDING` surfaced in metrics), `200 duplicate: false` replay -> **`$6.00` actual**; third delivery returns `200 duplicate: true` and keeps `$6.00`.
- **JSON Evidence (`batch14ProviderEventRecovery.test.ts`):** `2/2` passed (lookup outage replay, credit failure worker recovery, expired `PROCESSING` lease recovery, `RECEIVED`-only recovery, live reservation settlement without wallet double-credit, bad sig `401`, concurrent two-handle duplicates, out-of-order `PENDING -> PAID -> FAILED`, conflicting amount, unknown user, duplicate `PAID` after `REFUNDED`, late callback after expiry).
- **PostgreSQL 16 Evidence (`batch14ProviderEventRecovery.test.ts`):** `3/3` passed (identical callback/recovery/concurrency matrix across 2 PG handles + migration `005` `.down.sql` rollback & re-apply).
- **Remaining Limitations:** Live `EcoCash` / `OneMoney` / `InnBucks` / `Card` merchant acquiring integrations remain unconfigured (`UNCONFIGURED` / `503`).
- **Exact Commit SHA:** `2a51038d5ef1c7934448b2a6ff3623a39d0e8b98`

### `FIN-003` — Purchase-Pause Pre-Dispatch HTTP 503 Leaves Idempotency Claim Stranded (`HIGH`)
- **Status:** `VERIFIED`
- **Original Codex Reproduction:** Pause purchases; submit new `agentReference` (HTTP `503`); resume purchases; retry same `agentReference`.
- **Independently Reproduced Baseline:** Identical on `temp-json` and `local-pg`: `paused: [503, "Temporary test pause"]`, `afterUnpause: [409, "Transaction confirmation is pending."]`, `mockCarrierCalls: 0`.
- **Confirmed Root Cause:** `idempotency` claimed the key prior to the purchase-pause check and only released claims for `HttpError` with `status < 500`, stranding known pre-dispatch `503` refusals.
- **Affected Files:** `server/src/middleware/{errorHandler,idempotency}.ts`, `server/src/modules/recharges/{service,routes}.ts`, `server/src/infrastructure/persistence/{ledgerStore,postgresLedgerStore,atomicJsonLedgerStore}.ts`, `mobile/src/core/http/apiClient.ts`, `mobile/src/domain/entities/recharge.ts`, `mobile/src/domain/services/purchaseOutcome.ts`, `mobile/src/data/repositories/rechargeRepository.ts`, `mobile/src/viewmodels/{usePaymentFlow,useAgentViewModel}.ts`, `server/tests/integration/batch15PauseAndIdempotency.test.ts`, `mobile/tests/behavior/checkpoint5PaymentRecovery.test.ts`.
- **Implementation Approach:** Tagged pre-dispatch pause refusals with `code: 'PURCHASES_PAUSED'`, `retryable: true`, `phase: 'PRE_DISPATCH'` (releasing claim safely without wallet debit or carrier call); kept post-dispatch `503`/timeout claims locked (`phase: 'EXTERNAL_UNCERTAIN'`, zero blanket 500/503 release); serialized pause checks with PostgreSQL `FOR SHARE` / `FOR UPDATE` on `system_controls`; persisted JSON `systemControls` across restarts; updated mobile client `HttpError`, `purchaseOutcome.ts` (all 9 outcome states + `classifyPurchaseError`), `rechargeRepository.ts` (retaining `pendingKey` and non-blocking paused outbox items), and ViewModels.
- **Schema Changes:** None required beyond `BATCH-14` migration `005`.
- **Before / After Evidence:**
  - Before (`83a3a7a`): paused `503`, retry after resume `409 Transaction confirmation is pending.` (`0` carrier calls).
  - After (`f77b1ab`): paused `503 PURCHASES_PAUSED` (`retryable: true`, `0` debit, `0` carrier calls), retry after resume/restart succeeds once (`$20 -> $18`, `1` carrier call); post-dispatch genuine upstream `503` and timeout keep `409` duplicate protection.
- **JSON Evidence (`batch15PauseAndIdempotency.test.ts`):** `1/1` passed (all pause/resume/restart/race/post-dispatch-503/timeout/webhook-while-paused cases).
- **PostgreSQL 16 Evidence (`batch15PauseAndIdempotency.test.ts`):** `1/1` passed (identical matrix on real isolated PG16).
- **Mobile Evidence (`checkpoint5PaymentRecovery.test.ts`):** `2/2` passed (direct pause retry keeps exact `agentReference`, outbox paused item never blocks later items, all 9 customer-facing states classified safely).
- **Remaining Limitations:** None in pause/idempotency handling.
- **Exact Commit SHA:** `f77b1ab4f161ff3a15a43be1543e954a2b6bb411`

---

## 4. `BATCH-16` Verification, Final Gate & Concurrency Benchmark

### Final Quality Gate (`verify-codex-gate.ps1 -WithWebBuild`, Render `EXPO_PUBLIC_*` Overrides)
- **Result:** `[GATE PASS]` (local build verification only; nothing deployed or pushed)
- **Secret, Baseline Immutability & Hygiene:** `PASS`
- **Server TypeScript (`npx tsc --noEmit`):** `0` errors
- **Server Automated Tests (`npm test`):** **`93/93` passed**, `0` failed, `0` cancelled, `0` skipped (`5` suites, `147,339.36 ms`)
  - Includes `suite.test.ts` (`17/17`), `architectureBoundaries.test.ts`, `routeWiring.test.ts`, `copilot.test.ts`, `batch8`–`batch12`, `batch13` (`3` JSON + `3` PG16), `batch14` (`2` JSON + `2` PG16 + migration `005` rollback), `batch15` (`1` JSON + `1` PG16), `batch16` (`2` JSON + `2` PG16 incl. `125`-order FIFO fairness and `fullLoadCount === 0`).
- **Mobile TypeScript (`npx tsc --noEmit`):** `0` errors
- **Mobile Guard & Behavioral Tests (`npm test`):** **`28/28` passed**, `0` failed, `0` cancelled, `0` skipped (`7,359.47 ms`)
  - Includes `mvvmArchitectureGuard.test.mjs`, `wcagContrastAndSafeAreaGuard.test.mjs`, `batch8`–`batch11`, and `checkpoint5PaymentRecovery.test.ts`.
- **Expo Web Export (`npm run build:web`):** `PASS` (`index-9e493fee9b329571829ea9bd06cec2e4.js`, `Contains Render HTTPS: True`, `Contains localhost:5000: False`); Judge QR Hub intact.

### Isolated PostgreSQL 16 Financial Concurrency Benchmark (`financialConcurrencyBenchmark.ts`)
- **Configuration:** `24` concurrent workers, `12` independent synthetic accounts (`USD` + `ZiG`), `264` total HTTP operations.
- **Measured Results:**

| Workload / Metric | Count | Throughput | p50 | p95 | p99 | Errors / Failures |
| :--- | ---: | ---: | ---: | ---: | ---: | :--- |
| Reads (`/transactions` & `/account/balance/0`) | `120` | **`54.39` TPS** | `193.13 ms` | `1,652.20 ms` | `1,865.57 ms` | `0` errors |
| Recharge submissions (`POST /recharge`) | `120` | **`63.10` TPS** | `320.47 ms` | `557.36 ms` | `615.55 ms` | `0` unexpected 5xx, `4` business failures |
| Confirmed settlements (`payment_orders` `DELIVERED`) | `108` | **`56.79` TPS** | — | — | — | `4` held pending timeouts, `8` refunded orders |
| Signed webhook deposits (concurrent duplicates) | `24` | **`115.17` TPS** | `183.47 ms` | `200.39 ms` | `201.16 ms` | `0` errors |

- **Recovery Drain & Accounting Invariants:**
  - `RecoveryWorker` Cycle 1: `refunded: 4`, `settled: 0`, `stillPending: 0`, `eventsRecovered: 0`; Cycle 2: all `0` (strictly idempotent).
  - `outstandingPendingTransactions: 0`, `outstandingPendingProviderEvents: 0`, `unresolvedRecoveryExceptions: 0`.
  - `duplicateDebits: 0`, `missingCredits: 0`, `balanceInvariantViolations: 0`, `fullLoadCount: 0`, `maxObservedLockWaits: 8`, `deadlocksDelta: 0`.

---

## 5. Final Financial Verification Matrix

| Defect | JSON | PostgreSQL | Regression Tests | Status |
| :--- | :--- | :--- | :--- | :--- |
| FIN-001 Atomic Wallet Debit | `PASS` | `PASS` | `batch13AtomicWalletOrders.test.ts` (`6/6`), `batch16FinancialIntegrity.test.ts` (`4/4`) | `VERIFIED` |
| FIN-002 Callback Recovery | `PASS` | `PASS` | `batch14ProviderEventRecovery.test.ts` (`5/5`, incl. mig `005` rollback), `batch16FinancialIntegrity.test.ts` | `VERIFIED` |
| FIN-003 Pause and Retry | `PASS` | `PASS` | `batch15PauseAndIdempotency.test.ts` (`2/2`), `checkpoint5PaymentRecovery.test.ts` (`2/2`) | `VERIFIED` |

---

## 6. Updated 5-Stage Readiness Assessment

| Stage | Verdict | Rationale |
| :--- | :--- | :--- |
| **1. Competition Demonstration** | **READY** *(refresh DB & APK before Jan 2027 expiries)* | `121/121` automated tests green (`93` server + `28` mobile), web export verified with Render endpoints, Judge QR Hub intact. |
| **2. Controlled Sandbox Testing** | **READY** | All 3 Checkpoint 4 audit defects (`FIN-001`, `FIN-002`, `FIN-003`) are fixed and verified on both JSON and real PostgreSQL 16 with `0` invariant violations. |
| **3. Limited Real-Money Pilot** | **PENDING CODEX REVIEW & INFRA/POLICY** | Code fixes await independent Codex review & approval. Still requires upgrading off Render Free (always-on, PITR backups, `DATABASE_SSL_REJECT_UNAUTHORIZED=true` + CA cert), defining wallet vs HOT operator float funding policy, and physical `<2 GB` Android API 24 device QA. |
| **4. Public Production Launch** | **BLOCKED ON EXTERNAL INTEGRATIONS** | Requires live merchant contracts/credentials and real HTTP adapters for `EcoCash`, `OneMoney`, `InnBucks`, and `ZimSwitch/Card`, plus live ZIMRA FDMS accreditation and monitoring/alerting infra. |
| **5. National-Scale Deployment** | **NOT READY ON SINGLE INSTANCE** | Single-node PG16 achieved `56.79` confirmed settlement TPS (`115.17` webhook TPS) in a 24-worker synthetic run; national peak load requires HA managed PostgreSQL (read replicas, PgBouncer, partitioning), shared Redis/cache, autoscaled stateless compute, and external queue workers. |
