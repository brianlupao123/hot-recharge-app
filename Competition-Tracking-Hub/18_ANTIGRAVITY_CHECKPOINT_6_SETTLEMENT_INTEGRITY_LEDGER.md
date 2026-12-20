# Checkpoint 6 — Settlement integrity

**Live payments remain blocked.** Local tests only. Branch `feat/antigravity-checkpoint-6-settlement-integrity` started clean at `27255f77169f320f2660568460c7324f099d6b56`.

## Reproduction

The unchanged independent follow-up scripts reproduced all five server defects on JSON and disposable PostgreSQL 16.15 (4/14 controls and scenarios passed), and all three mobile failures (0/3 passed). The recipient changed, a delayed writer bypassed review, a pending payment was refunded, a failed delivery had no compensation record, and bounded recovery skipped the tail. On mobile a retry changed identity, a 120-second wait lasted 18 ms, and transport loss was described as uncharged.

## BATCH-17 · FIN-004 and FIN-007

A new claim token per attempt and ownership checks under the event lock or JSON mutation fence stale writes. Original identity is retained on retry. Conflicts go to review before duplicate acknowledgment. Already settled events retain their status and log conflicting redelivery. No migration is required for the existing lease columns.

The first two gate attempts exposed demo fixture funding, a below-minimum currency fixture, and local initdb timeouts. The fixture uses synthetic live-mode configuration and an amount valid in both currencies. The runner creates one local cluster per suite and a separate database for each test, retaining the local backup and restore exercise.

Gate passed with 99/99 server tests and 28/28 mobile tests. Both TypeScript checks passed. Zero skipped.

BATCH-17 commit `7ef16b75beafd69dc02bd37e6d46929926c9f67c`.

## BATCH-18 · FIN-005 and FIN-006

Carrier PENDING remains recoverable under the original completion reference. A paid failure creates one unresolved reconciliation case in the same write as the transaction, including delayed failures. External refunds require verification by the reconciliation team. No automatic wallet conversion is assumed. Late credit requires verified pre-dispatch expiry.

Gate passed with 101/101 server tests and 28/28 mobile tests. Both TypeScript checks passed. Zero skipped.

BATCH-18 commit `16cfffa4f098249a539c138bd210b449d71e8c3a`.

## BATCH-19 · FIN-008

Recovery keeps independent timestamp and ID positions for transactions, orders and callbacks in existing ledger metadata. Each scan uses a fixed upper time bound and wraps after the last record. PostgreSQL holds a short selection lock, released before carrier calls. The JSON store persists positions under its file queue. A failed record gets its own exception. Repeated callback failures back off and escalate to review. Tests use three records with a cap of two and a restart, then 501 records in each queue with the default cap of 500. No schema migration required.

Gate passed with 105/105 server tests and 28/28 mobile tests. Both TypeScript checks passed. Zero skipped.

BATCH-19 commit `8ecacd540c28a4984de287ddc0802d1fbc4df4ee`.

## BATCH-20 · MOB-001 through MOB-003

Unresolved intents now retain per-account references across unrelated purchases. A status lookup precedes retries after uncertainty. The queue saves the server retry deadline, keeps other eligible work moving and tracks backoff. Vault and payment messages direct customers to check the original reference when the outcome is unknown.

Gate passed with 105/105 server tests and 32/32 mobile tests. Both TypeScript checks passed. Zero skipped.
