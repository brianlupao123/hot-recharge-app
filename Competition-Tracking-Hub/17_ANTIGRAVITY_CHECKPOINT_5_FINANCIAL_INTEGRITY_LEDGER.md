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
| `BATCH-15` | `FIN-003` | Pre-dispatch pause refusal vs post-dispatch idempotency & mobile recovery UX | `VERIFIED` | `feat(batch-15): separate pre-dispatch pause refusals from post-dispatch idempotency protection` |
| `BATCH-16` | All | Comprehensive financial integrity suite, >100-item FIFO fairness, mobile tests & PG16 concurrency benchmark | `IN PROGRESS` | pending |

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
- **Verification Evidence (`verify-codex-gate.ps1`):** `PASS` — Server `82/82` (`0` failed, `0` skipped), Mobile `26/26` (`0` failed, `0` skipped), `0` TS errors.
  - `BATCH-13 [json]` (`3/3` passed): order-write disk failure leaves USD `5.00` unchanged, `0` carrier calls, same-reference retry succeeds cleanly (`$4.00`, `DELIVERED`); lost transport response holds USD `3.00`, never refunds while uncertain, settles after restart; `WALLET_DEBITED` pre-dispatch crash refunds once; concurrent duplicate submissions charge once (`$3.00`); concurrent overspend blocks second debit (`$1.00`).
  - `BATCH-13 [postgres]` (`3/3` passed on real isolated PG16): injected `INSERT INTO hot_ledger.payment_orders` SQL failure rolls back balance debit (`$5.00 -> $5.00`, `orderFound: false`, `txFound: false`, `0` carrier calls); same-reference retry succeeds once (`$4.00`, `DELIVERED`); same lost-response, restart, refund idempotency, and concurrent overspend invariants verified.

### `FIN-002` — Provider Event Recorded Before Settlement Treated as Duplicate (`CRITICAL`)
- **Status:** `VERIFIED`
- **Original Codex Reproduction:** Opening USD `4.00`; deliver signed USD `2.00` EcoCash deposit callback; fail `getUserById` transiently after event receipt; replay identical callback; run recovery worker.
- **Independently Reproduced Baseline:** Identical on `temp-json` and `local-pg`: `first: 500`, `replay: 200`, `duplicate: true`, `initial: 4`, `expected: 6`, `actual: 4`, `control: 200`, `controlDelta: 2`.
- **Confirmed Root Cause:** `webhooks.ts` called `recordProviderEvent` unconditionally before lookup/credit, and subsequent replay treated mere event receipt as completed duplicate without verifying financial settlement.
- **Affected Files:** `server/migrations/005_provider_event_lifecycle_and_recovery.{sql,down.sql}`, `server/src/domain/entities/ledger.ts`, `server/src/infrastructure/persistence/{ledgerStore,postgresLedgerStore,atomicJsonLedgerStore}.ts`, `server/src/services/database.ts`, `server/src/modules/fiscal/{providerEventProcessor,webhooks}.ts`, `server/src/modules/recharges/recoveryWorker.ts`, `server/tests/integration/batch14ProviderEventRecovery.test.ts`.
- **Implementation Approach:** Added explicit provider-event lifecycle (`RECEIVED`, `PROCESSING`, `PROCESSED`, `RETRY_PENDING`, `FAILED`, `MANUAL_REVIEW`), multi-instance lease ownership/expiry, atomic `completeProviderEventWithEffects` committing balance credit + order status + recovery exception + `PROCESSED` together, conflict/amount/currency/recipient binding checks, `ProviderEventProcessor` shared between webhooks and `RechargeRecoveryWorker`, version-synced multi-handle `AtomicJsonLedgerStore`, and operational metric alerts (`UNRESOLVED_PROVIDER_EVENTS`, `MANUAL_REVIEW_PROVIDER_EVENTS`).
- **Schema Changes:** `server/migrations/005_provider_event_lifecycle_and_recovery.sql` & `.down.sql` (reversible rollback & re-apply verified on PG16).
- **Verification Evidence (`verify-codex-gate.ps1`):** `PASS` — Server `87/87` (`0` failed, `0` skipped), Mobile `26/26` (`0` failed, `0` skipped), `0` TS errors.
  - `BATCH-14 [json]` & `BATCH-14 [postgres]` (`4/4` passed): transient lookup failure returns `500` (`$4.00`), replay credits USD `2.00` (`$6.00`, `duplicate: false`), true duplicate returns `200` (`duplicate: true`, `$6.00`); credit failure recovered by worker after restart (`$8.00`); expired `PROCESSING` lease recovered (`$9.00`); `RECEIVED`-only recovered (`$10.00`); live reservation settlement avoids double-crediting wallet (`$10.00`); bad signature rejected `401`; concurrent callbacks across 2 instances credit once (`$13.00`); out-of-order `PENDING -> PAID -> FAILED` leaves `$16.00` with `MANUAL_REVIEW` alert; conflicting amount & unknown user return `400` + `MANUAL_REVIEW`; duplicate `PAID` after `REFUNDED` audited cleanly; late callback after reservation expiry credits wallet (`$18.00`) without fulfilling expired order.
  - `BATCH-14 migration 005` rollback & re-apply passed on PG16.

### `FIN-003` — Purchase-Pause Pre-Dispatch HTTP 503 Leaves Idempotency Claim Stranded (`HIGH`)
- **Status:** `VERIFIED`
- **Original Codex Reproduction:** Pause purchases; submit new `agentReference` (HTTP `503`); resume purchases; retry same `agentReference`.
- **Independently Reproduced Baseline:** Identical on `temp-json` and `local-pg`: `paused: [503, "Temporary test pause"]`, `afterUnpause: [409, "Transaction confirmation is pending."]`, `mockCarrierCalls: 0`.
- **Confirmed Root Cause:** `idempotency` claimed the key prior to the purchase-pause check and only released claims for `HttpError` with `status < 500`, stranding known pre-dispatch `503` refusals.
- **Affected Files:** `server/src/middleware/{errorHandler,idempotency}.ts`, `server/src/modules/recharges/{service,routes}.ts`, `server/src/infrastructure/persistence/{ledgerStore,postgresLedgerStore,atomicJsonLedgerStore}.ts`, `mobile/src/core/http/apiClient.ts`, `mobile/src/domain/entities/recharge.ts`, `mobile/src/domain/services/purchaseOutcome.ts`, `mobile/src/data/repositories/rechargeRepository.ts`, `mobile/src/viewmodels/{usePaymentFlow,useAgentViewModel}.ts`, `server/tests/integration/batch15PauseAndIdempotency.test.ts`.
- **Implementation Approach:** Tagged pre-dispatch pause refusals with `code: 'PURCHASES_PAUSED'`, `retryable: true`, `phase: 'PRE_DISPATCH'` (releasing claim safely without wallet debit or carrier call); kept post-dispatch `503`/timeout claims locked (`phase: 'EXTERNAL_UNCERTAIN'`, zero blanket 500/503 release); serialized pause checks with PostgreSQL `FOR SHARE` / `FOR UPDATE` on `system_controls`; persisted JSON `systemControls` across restarts; updated mobile client `HttpError`, `purchaseOutcome.ts` (all 9 outcome states + `classifyPurchaseError`), `rechargeRepository.ts` (retaining `pendingKey` and non-blocking paused outbox items), and ViewModels.
- **Schema Changes:** None required beyond `BATCH-14` migration `005`.
- **Verification Evidence (`verify-codex-gate.ps1`):** `PASS` — Server `89/89` (`0` failed, `0` skipped), Mobile `26/26` (`0` failed, `0` skipped), `0` TS errors.
  - `BATCH-15 [json]` & `BATCH-15 [postgres]` (`2/2` passed): paused request returns `503 PURCHASES_PAUSED` with `0` debit and `0` carrier calls; duplicate while paused stays `503`; resume + gateway restart + same-reference retry succeeds once (`$20 -> $18`); existing confirmed reference replays `200 idempotent` while paused; pause/resume cycles succeed (`$17`); changed payload on same ref returns `409`; post-dispatch genuine upstream `503` and timeout hold funds and keep `409` duplicate protection; status/webhooks/recovery/refunds continue while paused (`$16 + $5 deposit = $21`); simultaneous pause race never strands or double-debits (`$20`).
