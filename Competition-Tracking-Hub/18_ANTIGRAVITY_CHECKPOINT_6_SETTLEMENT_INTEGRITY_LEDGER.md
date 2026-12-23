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

BATCH-20 commit `98aad0743e57b2f1a7698d10f07abbe572f34a27`.

## BATCH-21 · Cross-store verification

Both stores recheck a linked order under the same lock as the wallet adjustment. Competing provider references for one deposit produced exactly one credit and one review. A success reported against an already refunded order left the order intact and opened one reconciliation case across repeated attempts. Recovery waits for a definitive carrier response.

Run `node scripts/verify-payment-roundtrip.cjs` from the project root. This supplemental test uses the mobile repository, recharge service, disposable JSON and PostgreSQL stores, simulated device storage and a mock carrier. The five scenarios cover pause and retry, an eligible queue item passing a paused one, a 120-second retry deadline, a lost response followed by another purchase, and disconnect after commit. Each store passed 5/5 with six distinct carrier calls, two status lookups and USD 4 left from USD 10 after six USD 1 purchases.

The focused settlement suite passed 16/16. Two consecutive full gates passed on the same source, first with `-WithWebBuild` and then with the default switches. Each passed 109/109 server tests, 32/32 mobile tests, both TypeScript checks and both QR assets. Zero skips. The web entry bundle contained the configured HTTPS gateway and no loopback URL. No deployment was performed.

On the initial repeat, BATCH-13 timed out while opening its first PostgreSQL connection, before creating the user or starting the rollback scenario (108/109 server). Only the locally spawned suite cluster now defaults to a 30-second connection timeout. Explicit overrides, application defaults, assertions and CI service settings are unchanged. The consecutive passes above are the clean reruns.

The local PostgreSQL benchmark used 24 workers across 12 accounts and 264 operations. Of 120 submissions, 108 orders were delivered, four were declined and four timed out before recovery. The run included duplicate requests. The first recovery pass refunded the four pending timeouts. The second made no further change. All 24 deposit callbacks passed. No duplicate debits, missing credits, balance violations, deadlocks or outstanding work were reported. Confirmed settlement throughput was 30.52 per second on this machine. This short mocked run cannot establish production capacity.

BATCH-21 commit `d63da80853ae54b9c1266d523f9ceba83d6b0493`.

## Independent acceptance on the committed code

All four independent Checkpoint 5 diagnostics were run without edits on the clean BATCH-21 commit. Both server runs reported unchanged source and the same fingerprint `61ed21062e1ccc55146b134be12b48708467bf8ef6ecd631f8e7bcd890b8444d`. The original and extended scripts count 29 checks in total.

| Independent scenarios | JSON | PostgreSQL 16 | Mobile harness |
| --- | ---: | ---: | ---: |
| Original wallet, deposit and pause scenarios | 5/5 | 5/5 | 2/2 |
| Extended settlement, recovery and mobile scenarios | 7/7 | 7/7 | 3/3 |
| Total | 12/12 | 12/12 | 5/5 |

The additional mobile-to-service runs passed 5/5 against JSON and 5/5 against PostgreSQL. These ten runs are excluded from the 29. PostgreSQL used a real disposable local cluster. JSON testing covered multiple handles within one process. The tests simulated mobile storage and provider responses.

## Handback

**Ready for controlled sandbox testing. Keep real payments blocked.** No live charge, merchant refund, deployment or production data access took place. The remaining release decisions include the following.

- Reconcile ambiguous historical receipts before migration. Approve the funding and compensation policy. Assign every paid failure to an operator until delivery or refund evidence is verified.
- Verify merchant integrations end to end in a provider sandbox. Keep incomplete payment methods unavailable. Confirm fiscal requirements with the responsible team.
- Verify database certificates, continuous service, monitoring, backup restoration and point-in-time recovery in the target environment. The existing deployment configuration was left untouched.
- Test on physical low-memory Android devices, then run production-like failover and peak-volume tests. The local benchmark alone cannot justify a national rollout.
