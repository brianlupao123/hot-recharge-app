# HOT Recharge | Full progress handover to Antigravity

**22 December 2026 · Checkpoints 1-13 · BATCH-0 through BATCH-21**

**Review request**  Please assess the candidate and report what is verified, what remains uncertain and what should block a pilot. Keep this review read-only. No publication, real transactions, infrastructure changes or cloud builds are requested.

## 01. Decision and repository snapshot

> **Hold all real-money transactions**
>
> The release gate passed. One financial stress run had an unresolved order mismatch, and both 12-minute load tests missed the latency criteria. No production capacity or funded pilot is approved.

| Original CDX tasks | Server tests | Mobile tests | Independent checks |
| --- | --- | --- | --- |
| 27/27 | 174/174 | 36/36 | 29/29 |

### Start from the reviewed candidate

| Reference | Local repository snapshot |
| --- | --- |
| Branch | `codex/checkpoint-13-latency` |
| Application commit | `236e9fc24275cca261d9b1a89a52aa2ccc65d1f2` |
| Local main | `f66e29e56652e4122ce48ee0f6670b0d052836c7` |
| pre-codex-baseline | `fd135701b7d8f0f84c382592cf6cfeac3e3054a7` |
| Change footprint | 47 commits since the baseline, including 19 ahead of local main. The diff spans 310 files, with 28,661 additions and 5,072 deletions. |

The working tree was clean at the application commit. Local main points to an earlier Android preview. This report records the candidate before the documentation handover. No application changes, deployments or new test runs were required to compile it.

### What Antigravity should decide

| Area | Current position |
| --- | --- |
| Engineering review | Ready for code review and local demonstrations with synthetic data. BATCH-0 through BATCH-21 are represented in Git. |
| Financial integrity | All 11 earlier findings have regression coverage. A separate financial stress failure remains unexplained. |
| Scale and recovery | Both local restores matched 15 tables. Five of twelve minutes failed on the revised run. No dependable production user limit has been measured. |
| Release access | Dedicated infrastructure, physical device acceptance and merchant sandbox verification remain open. Continue with local simulations only. |

> **First review action**
>
> Trace the unmatched order outcome from the first 24-worker run. Preserve the failure alongside all four subsequent passes. See sections 8 and 9.

## 02. Progress across all 13 checkpoints

Counts show each checkpoint's recorded server and mobile passes. Suites grew over time. Adding the rows together would count many of the same checks repeatedly.

| CP | Code | Work delivered | Server | Mobile | Hub |
| --- | --- | --- | --- | --- | --- |
| 01 | c4ce567f | Batches 0-3. Domain, gateway, storage, security and route contracts. | 64/64 | Pending | [12](12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md) |
| 02 | 635eedb3 | Batches 4-6. Mobile service split, payment links, accessibility and Copilot. | 67/67 | Pending | [12](12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md) |
| 03 | de674df3 | Batch 7. Automated mobile guards, containers, CI and web export. | 67/67 | 9/9 | [12](12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md) |
| 04 | d73f8daa | Batches 8-12. Verification, scoped queries, wallet orders, privacy and operations. | 76/76 | 26/26 | [13](13_ANTIGRAVITY_PRODUCTION_READINESS_LEDGER.md) |
| 05 | edccfe3f | Batches 13-16. Three financial defects, recovery tests and benchmark. | 93/93 | 28/28 | [17](17_ANTIGRAVITY_CHECKPOINT_5_FINANCIAL_INTEGRITY_LEDGER.md) |
| 06 | d63da808 | Batches 17-21. Five server and three mobile findings resolved in local tests. | 109/109 | 32/32 | [18](18_ANTIGRAVITY_CHECKPOINT_6_SETTLEMENT_INTEGRITY_LEDGER.md) |
| 07 | 9d7138a1 | Wallet-only pilot policy, financial controls and readiness inventory. | 122/122 | 35/35 | [19](19_CODEX_CHECKPOINT_7_CONTROLLED_PILOT.md) |
| 08 | 21fa00b9 | Locked gateway, TLS, release checks and Android acceptance procedure. | 123/123 | 36/36 | [20](20_CODEX_CHECKPOINT_8_DEPLOYMENT_READINESS.md) |
| 09 | 47c4ca98 | Private staging and read-capacity experiments with payments blocked. | 123/123 | 36/36 | [21](21_CODEX_CHECKPOINT_9_LOCKED_CAPACITY.md) |
| 10 | 31bf72ce | Million-account fixture, outage handling and login identifier index. | 126/126 | 36/36 | [22](22_CODEX_CHECKPOINT_10_RELIABILITY.md) |
| 11 | a88359ca | Batched reads, audit guarantees, bounded queues and pressure alerts. | 138/138 | 36/36 | [23](23_CODEX_CHECKPOINT_11_LOCAL_SCALE.md) |
| 12 | 81126c8e | Fast single reads, prepared queries and private capacity repeats. | 139/139 | 36/36 | [24](24_CODEX_CHECKPOINT_12_PRIVATE_CAPACITY.md) |
| 13 | 236e9fc2 | Slow-queue handling, sign-in changes, atomic simulated deposits and endurance drills. | 174/174 | 36/36 | [25](25_CODEX_CHECKPOINT_13_LOCAL_ENDURANCE.md) |

CP means checkpoint. Code identifies the implementation commit. Hub is the numbered source document in Competition-Tracking-Hub. The automated mobile package test was introduced at Checkpoint 3. Checkpoint 2 separately recorded ten mobile smoke assertions.

### Release and competition work between checkpoints

The intervening commits updated Render and Expo configuration, the APK and QR download hub, PostgreSQL test isolation, web navigation and theme fixes, sign-out behavior, and the submission materials. Hub 14 covers submission and pilot planning, 15 contains the email and pitch pack, and 16 covers deployment configuration. The earlier preview cannot establish current device readiness.

## 03. The original SDLC assignment

All 27 CDX items are recorded as done in Hub 12. The original 17 server tests remained in the suite. Batch 3 added 47 tests and brought the server total to 64.

| Batch | CDX items | Implementation and verification |
| --- | --- | --- |
| 0 | 001-002 | Recorded the baseline, branch and task ledger. Both TypeScript checks passed. The original 17 server checks passed. |
| 1 | 003-006 | Typed configuration, Harare time, four StockAccounts, currency bounds, minor-unit calculations, tariff and carrier logic, plus the expanded fallback catalog. |
| 2 | 007-009 | Shared token refresh, catalog and stock caching, timeout reconciliation and telemetry. Added PostgreSQL and atomic JSON storage, PIN failure controls and audit masking. |
| 3 | 010-013 | Separated the Express factory, router and listener. Added validation, access control, idempotency, finance reporting, module boundaries and route wiring tests. |
| 4 | 014-016 | Split mobile core, domain and data layers. Kept the API and auth compatibility shims. Normalized endpoints, surfaced gateway 4xx and non-JSON errors, wired settlement, deposits and analytics, and reset sessions on logout or 401. Added biometric checks for verified sessions. |
| 5 | 017-018 | Virtualized the Vault and Airtime lists, handled keyboard insets, advanced Android versioning and disabled Android application backups. |
| 6 | 019-021, 026-027 | Added dark and Sunlight modes, contrast improvements, *180# and SMS 180 actions, connectivity and queue status, pre-debit review, field validation, SVG sign-in art, role-specific dashboards and deterministic Copilot responses. |
| 7 | 022-025 | Added mobile MVVM, accessibility, safe-area and input guards. Updated Docker, Compose, PostgreSQL 16 migration mounts, server and mobile CI, README, web export and the implementation ledger. |

### Contracts to preserve when reviewing changes

Keep the five Rule G4 behaviors in Hub 11. Use the numbered catalog route including /products/0, the documented recharge and completion paths, the product and StockAccount mappings, AllNetworks precedence over Econet, and the approved identity and alias rules. Keep personal identifiers out of this report and out of production demo defaults.

The gateway routes belong under server/src/modules and mount through server/src/router.ts. Keep the thin mobile service re-exports, per-field validation and pre-debit confirmation. A transport failure must leave an uncertain purchase recoverable under its original reference.

## 04. Payment defects and recovery

The first independent review found three financial defects. After those fixes passed, additional tests exposed five server defects and three mobile defects. The follow-up suite passed after Checkpoint 6.

### Checkpoint 4  /  Batches 8-12

| Batch | What changed |
| --- | --- |
| 8 | Stopped fabricated customer verification on the live path, bound verification to the intended customer and improved purchase review and resumable batches. |
| 9 | Scoped PostgreSQL reads and writes, bounded caches, separated liveness and readiness, and adapted mobile polling. |
| 10 | Separated customer funds from provider float. Introduced durable payment orders and a recovery worker. The later review exposed a gap between debit and order creation. |
| 11 | Isolated encrypted Vault data by account, cleared shared-device state, and used server-backed history and explicit fiscal status. |
| 12 | Added purchase pause, operational metrics, database backup and restore drills, CI database checks and the large synthetic dataset benchmark. |

### Checkpoints 5 and 6  /  Findings and corrections

| Issue | Batch | Correction covered by regression checks |
| --- | --- | --- |
| FIN-001 | 13 | Commit wallet debit and its order together. Roll back persistence failures and recover after a crash. |
| FIN-002 | 14 | Persist callback state and leases. Resume after failure and commit settlement with the event outcome. |
| FIN-003 | 15 | Release a safe pre-dispatch pause refusal for retry. Keep the original reference protected once dispatch is uncertain. |
| Integrity suite | 16 | Added balance, concurrency, queue fairness and mobile recovery tests. The extended review then passed only 4/14 server and 0/3 mobile checks. |
| FIN-004, FIN-007 | 17 | Keep the original beneficiary and event identity. Reject stale handlers and send conflicts to review. |
| FIN-005, FIN-006 | 18 | Keep pending delivery unresolved. Create a compensation case for paid failures. Require confirmation of any external refund. |
| FIN-008 | 19 | Persist scan positions across restarts and test 501 records per queue to reach work beyond the first 500. |
| MOB-001 to 003 | 20 | Retain each uncertain purchase, check status before retrying, honor the retry deadline, and tell the customer when charge status is unknown. |
| Cross-store checks | 21 | Recheck the order under the wallet lock. Conflicting settlement attempts produce at most one credit and a review case. |

The independent checks now pass on JSON and PostgreSQL. JSON evidence covers a local file queue. Production requires PostgreSQL. External refund execution and live merchant settlement are unverified.

## 05. Pilot controls and device evidence

The code contains a restricted wallet pilot path. The reviewed exercises used local simulation or locked private infrastructure. This handover grants no authority to spend or deploy.

### Controls in the candidate

| Area | Boundary to keep |
| --- | --- |
| Pilot policy | Keep HOT_PILOT_ENABLED=false. A future release needs a named operator, approved product and exact target, currency, funding, limits and UTC window. A separate finance reviewer releases the same policy. |
| Payment scope | Restricted mode blocks merchant collection, merchant callbacks, batch purchases, new reservations and completion, and fiscal simulation. An approved wallet pilot would cover a direct wallet recharge only. |
| Recovery and review | Use the read-only inventory, match old receipts to independent evidence, reconcile open orders and exceptions, verify the worker and exercise emergency pause. Keep the original reference throughout. |
| Release identity | Check the exact revision, origin, trusted database certificate and locked payment controls. Local TLS rehearsals rejected invalid revisions, unauthorized origins and untrusted certificates. |

### Mobile and deployment checks

| Result | What the evidence supports |
| --- | --- |
| Passed locally | Android and iOS JavaScript exports each referenced 19 assets and the configured HTTPS gateway. Android manifest and release checks passed. The six-stage gate checked the web export and judge assets. |
| Passed in browser | Offline touch checks at 320x640, 360x800, 390x844, 412x915, 768x1024 and 844x390 covered validation, PIN masking, hidden demo access, session cleanup and reload. Two sign-outs and one simulated 401 reset survived reload. |
| Open on hardware | No Android target was connected. Emulator acceleration and the current signed APK were unavailable. No physical iOS acceptance is recorded. Previous preview links and JavaScript hashes cannot verify a current native package. |
| Open on target | Historical public health responses did not confirm this revision. Verify the approved image digests, hosted checks, migration history, worker, monitors, backup, restore and rollback on the designated target. |

> **Required device session**
>
> Verify signed artifacts and install on representative low-memory Android and supported iOS hardware. Record cold start, biometric access, accessibility, backgrounding, offline retry, duplicate taps, response loss, account switching and logout against a locked test target.

## 06. What the scale tests established

Registered accounts measure data volume. Active sessions measure scheduled read demand. None of the hosted read tests establishes real payment throughput or a safe nationwide user limit.

### Measured workloads and limits

| Stage | Evidence and limit |
| --- | --- |
| CP4  /  Local | The large PostgreSQL fixture reached 1,000,001 users and 10,000,002 transactions including seed rows. A 240-operation, 24-worker mixed test recorded 52.06 operations/s and 1,760.59 ms p95. This was a storage and query exercise. |
| CP9  /  Private | With 10,000 users, a repeat sustained 4,000 sessions at 800 reads/s for 100 seconds. All 80,000 reads completed. At 5,000 sessions, the driver missed 3,204 of 100,000 scheduled starts. |
| CP10  /  Private | With one million registered accounts, one runner held 4,000 sessions for five minutes and another held 1,000. The final short 2,000 and 4,000 samples missed target. Two restores matched 15 tables. The other run failed before verified restore. |
| CP11  /  Local | A fresh 25-session test passed five consecutive minutes. A 100-session hold missed minute four. Every burst from 1,000 to 10,000 sessions missed. Fewer database checkouts did not demonstrate higher total throughput. |
| CP12  /  Private | One million synthetic users, four million wallet rows and 100,000 history rows. A and C each achieved 30,000/30,000 correct reads at 500 sessions over five minutes. Only the B repeat held 2,000 for five minutes. A missed 1,000 at p95 of 503.8 ms. |

### Engineering work behind those results

Checkpoint 10 added the lowercased login ID index in migration 006 and verified query plans. Idle database disconnects no longer terminate the gateway. If a shared quota cannot be checked, requests stop before dispatch with HTTP 503.

Checkpoint 11 combined authorized reads with account lookup, batched distinct keys, limited queue pressure and checked committed audit records by correlation ID. Checkpoint 12 streamlined single reads and added opt-in prepared queries on compatible connections.

> **Important qualification on the private runs**
>
> The first B attempt timed out during preflight. C completed the fixed hold and audit checks, but GitHub cancelled the job at its seven-minute limit. C did not repeat the restore. A and the B repeat matched 15 restored tables. The private tests shared a VM across the driver, gateways and database. All 35 approved Checkpoint 12 runner minutes were allocated. No allowance carries forward.

## 07. Two long runs missed the target

Each run scheduled 3,600 signed-in reads over twelve minutes at 25 sessions. Two gateways, the driver and PostgreSQL shared one 4-CPU, 8 GiB Windows laptop. There were 10,000 users and 100,000 history rows.

### Read latency by minute

| Minute | A correct / 300 | A p95 / p99 in ms | A | B correct / 300 | B p95 / p99 in ms | B |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 300 | 65.5 / 118.7 | Pass | 300 | 1016.6 / 1271.6 | **Miss** |
| 2 | 256 | 2246.4 / 4315.6 | **Miss** | 297 | 1541 / 4194.2 | **Miss** |
| 3 | 300 | 82.4 / 149.4 | Pass | 300 | 134.7 / 286.8 | Pass |
| 4 | 299 | 1232.5 / 1658 | **Miss** | 300 | 58 / 78.1 | Pass |
| 5 | 299 | 829.2 / 4773.9 | **Miss** | 300 | 110.3 / 589.7 | Pass |
| 6 | 300 | 67.9 / 251.4 | Pass | 300 | 97.8 / 198.8 | Pass |
| 7 | 300 | 63.7 / 103.4 | Pass | 300 | 169.9 / 448.7 | Pass |
| 8 | 300 | 65.8 / 121.1 | Pass | 300 | 372.9 / 822.3 | Pass |
| 9 | 300 | 207.1 / 1226.2 | Pass | 300 | 177.6 / 315.8 | Pass |
| 10 | 278 | 282.7 / 5134.2 | **Miss** | 300 | 977.8 / 2269.6 | **Miss** |
| 11 | 300 | 50.5 / 100.2 | Pass | 300 | 2166.3 / 3134.7 | **Miss** |
| 12 | 300 | 48.6 / 166.3 | Pass | 300 | 857.4 / 1307.6 | **Miss** |

A minute must deliver at least 99.5% correct reads, with p95 at most 500 ms, p99 at most 1,500 ms and no invalid responses, authorization failures or throttled reads. A passing hold requires all twelve minutes. Percentiles use successful responses timed from the scheduled start.

| Metric | A  /  Queue changes | B  /  Plus login changes |
| --- | --- | --- |
| Correct hold reads | 3,532 / 3,600 | 3,597 / 3,600 |
| Minutes meeting all targets | 8 / 12 | 7 / 12 |
| Minutes that missed | 2, 4, 5, 10 | 1, 2, 10, 11, 12 |
| Accepted / throttled / timed-out logins | 14 / 3 / 7 | 15 / 9 / 0 |
| Successful login p95 | 4,480 ms | 1,804 ms |
| Matched IDs before cutover, including probes | 4,457 / 4,457 | 4,522 / 4,522 |
| Dump / restore / cutover in seconds | 10.895 / 25.972 / 20.327 | 3.853 / 15.428 / 8.689 |
| After restore, correct reads and p95 | 300 / 300 at 1,468 ms | 300 / 300 at 37.2 ms |

### Interpretation

The revised run missed one start, timed out once and received one HTTP 503. Pool checkout p95 stayed at or below 0.2 ms, but aggregate database log writes took 23.396 seconds in minute 10. The driver ran 261 ms late at p95 in minute 11. Storage and scheduling delays need separate measurement.

Both restores matched 15 tables. Both gateways refused recharges during the outage. All 300 post-restore reads per run matched audit IDs. Cutover began with a restored copy and excluded backup and restore time. The exercise did not test automatic failover or data loss during concurrent writes.

## 08. One expected order remains unexplained

The first 24-worker trial recorded 107 final orders against 108 expected references. Four repeats passed. The first run lacks the per-reference dispatch evidence needed to establish what happened.

> **Highest-priority investigation**
>
> Identify whether the affected request stopped before dispatch, reached the simulated provider, or failed while writing the final state. An order mismatch alone cannot establish loss of funds. No live money moved in these tests.

### PostgreSQL financial simulation

Each trial used 12 synthetic accounts with 120 reads, 120 recharge submissions including retries, and 24 webhook requests. The expected result was 100 deliveries and eight refunds.

| Trial | Read errors | 5xx | Delivered | Refunds | Mismatches |
| --- | --- | --- | --- | --- | --- |
| First default pool | 15 | 7 | 99 | 8 | 1 |
| Repeat, 8 connections | 0 | 0 | 100 | 8 | 0 |
| Repeat, 20 connections | 0 | 0 | 100 | 8 | 0 |
| Prepared, 8 connections | 0 | 0 | 100 | 8 | 0 |
| Prepared, 20 connections | 0 | 0 | 100 | 8 | 0 |

The 5xx column counts unexpected recharge errors. No trial detected a duplicate debit, missing credit, balance invariant violation or deadlock. Both instrumented trials verified exactly one simulated provider call per distinct order. The instrumentation was added after the six-stage gate, then the test TypeScript check, two financial trials and harness tests passed.

### Other verified behavior

| Check | Evidence |
| --- | --- |
| 35 focused tests | Part of the 174 server tests. Simulated deposits commit order and credit together. Retries must reuse the original key. The suite covers duplicates, conflicts, a late pause, failure, pending and restart. |
| 29 independent | 12 JSON, 12 PostgreSQL and 5 mobile. Another five mobile-to-ledger scenarios per store passed. These ten round trips are separate. |
| Local adapters | EcoCash, OneMoney, InnBucks and Card simulations ran in USD and ZiG on both stores. A real merchant sandbox was outside scope. |
| Carrier and harness | 6/6 TLS scenarios sent one simulated POST each. They covered acceptance, decline, lost acknowledgement, late decline, non-JSON response and outage. All 17 harness checks passed. |

## 09. Next decisions before any pilot

Begin with an independent review of the recorded candidate. The tasks below are proposed acceptance criteria for a future checkpoint. No new deployment, cloud spend, external build or payment is authorized.

### Proposed Checkpoint 14 priorities

| Owner | Evidence needed to close the item |
| --- | --- |
| 01  /  Payments | Reproduce the mismatch under bounded local load. Trace each synthetic reference through quota, claim, atomic debit, order, dispatch, callback, recovery and final balance. For missing references, distinguish safe rejection from uncertain dispatch. Add a deterministic regression before claiming resolution. |
| 02  /  Backend and QA | Repeat fault, duplicate, timeout and restart scenarios on JSON and PostgreSQL. Require one debit and one dispatch per accepted wallet recharge, zero for a proven pre-dispatch refusal, and explicit review for any unresolved outcome. Keep all failures in the report. |
| 03  /  Performance | Repeat full holds with unchanged criteria. Capture generator delay, storage write time, pool wait, event-loop delay and per-route percentiles. Once separately approved, isolate the database, driver and gateways. Establish a repeatable workload with headroom. |
| 04  /  Mobile QA | Obtain reviewed signed builds. Match version, signer, artifact digest and gateway. Complete the physical-device matrix in Hub 20, including the user-visible outcome after loss of connectivity during confirmation. |
| 05  /  Operations | Verify hosted revision and CI, PostgreSQL migration 006 rollout, certificate chain, worker and alert delivery, independent backups, target recovery and rollback. Reconcile all outstanding receipts and exceptions. Refresh the private workflow actions before reuse. |
| 06  /  Finance and provider | For a future wallet pilot, document operator funding, limits, permitted products, review window, refund procedure, support and fiscal approvals. Keep external methods locked until each merchant integration has authorized sandbox and reconciliation evidence. |

### Release boundaries

Keep the pilot disabled and purchases paused on test deployments. Preserve TLS verification and durable commits. Never read, print, modify or stage server/.env. Keep Hub 00-11B, docs/ROUND_1_EXECUTION_REGISTER.md, main and the baseline tag unchanged. Use disposable data and local simulations only under the current instructions.

> **Requested response from Antigravity**
>
> Return a read-only assessment with the reviewed SHA, reproduced evidence, unverified claims, ranked blockers and suggested tests. Separate local results from private runner results. A decision to enable payments must come from the release owner.

## 10. Where to verify each claim

Use the local Markdown handover for direct links to the source records and the 47-commit index. The saved Checkpoint 13 logs belong to the original workstation and are not part of the application repository.

### Latency changes that need reviewing

When a direct prepared-query pool has at least eight slots and spare capacity, the read and audit queues can each start a third batch after a 12 ms wait. The extra batch skips keys already in flight. No existing write is resubmitted. A synthetic stall test reduced the median of five per-run p95 values for unrelated requests from 229.6 to 34.7 ms. This measures queue behavior only.

Successful sign-in now clears failures and updates the login in one SQL statement. Identical IP quota requests in the same millisecond and window can share one update. Every request still consumes its own count. The revised run allowed 15 and throttled nine. Test shared carrier addresses before selecting a production policy.

### Evidence map

| Question | Start here |
| --- | --- |
| Requirements | Hub 01, 03, 09, 10, 10B, 11 and 11B. Hub 12 records CDX-001 through CDX-027. Hub 13 records Checkpoint 4. Hub 14-16 hold competition and deployment context. |
| Orders and callbacks | Hub 17-18, server/src/modules/recharges, server/src/infrastructure/persistence, server/tests/integration and mobile/tests/behavior. |
| Database and controls | Migrations 001-006 cover the ledger, scoped concurrency, payment orders, controls, event recovery and login indexing. Review server/ops/pilot-readiness.sql and Hub 19-20. |
| Historical private jobs | Hub 21, 22 and 24 contain the private run links and qualifications. Hub 23 covers the local profiling work. The Checkpoint 13 candidate has no dedicated cloud trial. |
| Most recent release gate | Hub 25, checkpoint13-gate.log, focused.log, independent/roundtrip.log, harness-final.log, https.log and tls.log. |
| Load and recovery | scripts/locked-capacity/run.cjs with --local-endurance, plus resilience.cjs, traffic.cjs and queue-latency.cjs. Compare endurance.jsonl and retest.jsonl. The initial long.jsonl ended during login. |
| Order mismatch | server/tests/perf/financialConcurrencyBenchmark.ts. Check financial.log first, then financial-8.log, financial-20.log, dispatches-8.log and dispatches-20.log. |
| Mobile acceptance | Hub 20 and 25, browser.log, sessions.log, android-check.log and ios-export.log. Retain independent signed artifact and physical-device evidence separately. |

The local endurance logs identify parent 81126c8e because the candidate was compiled before commit. The final application commit includes the subsequent benchmark diagnostics. Review the diff when matching these logs to a build.

### Linked source documents

| Record | Focus |
| --- | --- |
| [12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md](12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md) | Original SDLC ledger |
| [13_ANTIGRAVITY_PRODUCTION_READINESS_LEDGER.md](13_ANTIGRAVITY_PRODUCTION_READINESS_LEDGER.md) | Production readiness work |
| [14_ROUND_1_SUBMISSION_AND_PILOT_PACK.md](14_ROUND_1_SUBMISSION_AND_PILOT_PACK.md) | Round 1 and pilot pack |
| [15_CSZ_ROUND_1_SUBMISSION_EMAIL_AND_PITCH_PACK.md](15_CSZ_ROUND_1_SUBMISSION_EMAIL_AND_PITCH_PACK.md) | Submission and pitch |
| [16_ENVIRONMENT_VARIABLES_SECRETS_AND_CLOUD_CONFIG_GUIDE.md](16_ENVIRONMENT_VARIABLES_SECRETS_AND_CLOUD_CONFIG_GUIDE.md) | Deployment configuration |
| [17_ANTIGRAVITY_CHECKPOINT_5_FINANCIAL_INTEGRITY_LEDGER.md](17_ANTIGRAVITY_CHECKPOINT_5_FINANCIAL_INTEGRITY_LEDGER.md) | Checkpoint 5 payment fixes |
| [18_ANTIGRAVITY_CHECKPOINT_6_SETTLEMENT_INTEGRITY_LEDGER.md](18_ANTIGRAVITY_CHECKPOINT_6_SETTLEMENT_INTEGRITY_LEDGER.md) | Checkpoint 6 settlement fixes |
| [19_CODEX_CHECKPOINT_7_CONTROLLED_PILOT.md](19_CODEX_CHECKPOINT_7_CONTROLLED_PILOT.md) | Wallet pilot contract |
| [20_CODEX_CHECKPOINT_8_DEPLOYMENT_READINESS.md](20_CODEX_CHECKPOINT_8_DEPLOYMENT_READINESS.md) | Release and device checks |
| [21_CODEX_CHECKPOINT_9_LOCKED_CAPACITY.md](21_CODEX_CHECKPOINT_9_LOCKED_CAPACITY.md) | Private read capacity |
| [22_CODEX_CHECKPOINT_10_RELIABILITY.md](22_CODEX_CHECKPOINT_10_RELIABILITY.md) | Million-account reliability |
| [23_CODEX_CHECKPOINT_11_LOCAL_SCALE.md](23_CODEX_CHECKPOINT_11_LOCAL_SCALE.md) | Local profiling |
| [24_CODEX_CHECKPOINT_12_PRIVATE_CAPACITY.md](24_CODEX_CHECKPOINT_12_PRIVATE_CAPACITY.md) | Private capacity repeats |
| [25_CODEX_CHECKPOINT_13_LOCAL_ENDURANCE.md](25_CODEX_CHECKPOINT_13_LOCAL_ENDURANCE.md) | Local endurance evidence |

### Repository review paths

- [docs/PRODUCTION_OPERATIONS_AND_DR_RUNBOOK.md](../docs/PRODUCTION_OPERATIONS_AND_DR_RUNBOOK.md)
- [server/ops/pilot-readiness.sql](../server/ops/pilot-readiness.sql)
- [server/tests/perf/financialConcurrencyBenchmark.ts](../server/tests/perf/financialConcurrencyBenchmark.ts)
- [server/tests/integration/checkpoint13Collections.test.ts](../server/tests/integration/checkpoint13Collections.test.ts)
- [server/tests/integration/checkpoint6Settlement.test.ts](../server/tests/integration/checkpoint6Settlement.test.ts)
- [server/tests/unit/checkpoint13Batch.test.ts](../server/tests/unit/checkpoint13Batch.test.ts)
- [scripts/verify-codex-gate.ps1](../scripts/verify-codex-gate.ps1)
- [scripts/verify-payment-roundtrip.cjs](../scripts/verify-payment-roundtrip.cjs)
- [scripts/verify-pilot-tls.cjs](../scripts/verify-pilot-tls.cjs)
- [scripts/verify-pilot-apk.ps1](../scripts/verify-pilot-apk.ps1)
- [scripts/locked-capacity/run.cjs](../scripts/locked-capacity/run.cjs)
- [scripts/locked-capacity/queue-latency.cjs](../scripts/locked-capacity/queue-latency.cjs)
- [scripts/locked-capacity/resilience.cjs](../scripts/locked-capacity/resilience.cjs)
- [scripts/locked-capacity/provider-simulator.cjs](../scripts/locked-capacity/provider-simulator.cjs)

### Local evidence and interpretation

On the original workstation the supporting files are under `%USERPROFILE%\.codex\visualizations\2026\12\11\01a26536-3099-7032-a339-09694b2e4efa\checkpoint-13\`. Open `endurance.html` for the interactive trial comparison. The parent folder also contains the earlier independent review notes and scripts. Treat these as workstation evidence. A separate clone will need the repository reports or newly authorized test runs.

The historical private jobs ran under earlier, checkpoint-specific permissions. Their links may require access or have expired artifacts. Production state and current hosting were not inspected for this handover. The application SHA identifies the local candidate, not a deployed release.

## 11. Baseline through mobile refinements

The first 24 commits cover the initial implementation, the Checkpoint 4 upgrade and early competition release work.

| Change | Full local commit SHA |
| --- | --- |
| Batch 0 / Baseline and ledger | `93125e1145563c825516519eb827c98597d3d096` |
| Batch 1 / Domain and catalog | `0e5db29cd2c23b50969490391e458806bd03b414` |
| Batch 2 / Gateway and ledgers | `4e87acfefc153a6cf385de39e377cca3812c117b` |
| Batch 3 / API and route contracts | `c4ce567f26e2121664c863c0c2a1c5fac778359c` |
| Batch 4 / Mobile API and sessions | `8adb723a1aff0d91ec3e7fb747666624bd18109a` |
| Batch 5 / Lists and Android backup | `ce7fab38a9df0d13336919a001a427e996a2354f` |
| Batch 6 / Sunlight and Copilot | `635eedb347da0f76edb69d977584d613ab91096b` |
| Batch 7 / Guards and containers | `de674df365944b0daff9efe4b96adf86374fec47` |
| Checkpoint 3 ledger closure | `8f8f7f20f3f4bdf64ffdbe704539da709871d050` |
| Render and operator configuration | `34f5e0e5732f33774fc5e45e29400c20012d4d56` |
| Render TLS configuration history | `0caa556dcc922ba66addb9a40ab0653b6b882510` |
| Expo preview gateway settings | `357d655d18ab3ab2a7b8d4c59f2db6769f03c5a8` |
| APK download hub update | `a645cd9f4f92801a2154da66533e0f769a1568d7` |
| Batch 8 / Verification and review | `e8aac2ea2b74c5fe1a5d9be880cb0263202d2e0d` |
| Batch 9 / Scoped persistence | `7b83404820060745bd6245b7c36f502c72195011` |
| Batch 10 / Orders and recovery | `764cbd91dfb5e5d68f8ba8ddf1f58c74ced76164` |
| Batch 11 / Vault and analytics | `39b1774aea411f49e7cc37dca45d78cfb951c273` |
| Batch 12 / Operations and scale | `d73f8daad3f8e9e0bce1afa4bdf17dda6c73cebd` |
| Checkpoint 4 ledger closure | `e00dca8a0f196df9d60da1bd900aa3a8118c6eb5` |
| Android version and QR work | `270c81694af60e3042892ca59b550e8838f69120` |
| PostgreSQL CI isolation | `056f41eef11b0ebd4a2ff4653758d6da68eb2736` |
| Submission and pilot pack | `8610d1d734536bb7b0fa8920f27a8dbde60f5e10` |
| Web navigation and contrast | `204a21d5559947fcdb41a323ebc7c6ce91163879` |
| Sunlight theme and auth reset | `1fadb6889c2b6b694ebac792d33944d5bffb4f43` |

The baseline tag points to fd135701b7d8f0f84c382592cf6cfeac3e3054a7. Earlier release configuration is historical evidence. Keep TLS verification enabled.

## 12. Release work through Checkpoint 13

The last 23 commits include the historical main revision and the 19 additional commits in the application candidate.

| Change | Full local commit SHA |
| --- | --- |
| Navigation and Vault tests | `c8de77ac5bd7b358942e9c10b84b97b438157863` |
| Submission and pitch materials | `dae8b7f8a68b3409cc0943db7fef552e97e2f036` |
| Deployment configuration guide | `3bb1d15dff9f2f3e76b968b6b5477cfd8e8aded1` |
| Preview APK / local main | `f66e29e56652e4122ce48ee0f6670b0d052836c7` |
| Submission sync and pilot blockers | `83a3a7a1a8ea48c153ce0b6c391a1d4065a58d03` |
| Batch 13 / Atomic debit and order | `08fab9fa3cb777972bf0fd3a98f9ac0e9ff23647` |
| Batch 14 / Callback recovery | `2a51038d5ef1c7934448b2a6ff3623a39d0e8b98` |
| Batch 15 / Safe pause retries | `f77b1ab4f161ff3a15a43be1543e954a2b6bb411` |
| Batch 16 / Integrity benchmark | `edccfe3fa4966d992ef2abc6fd1761bccd9f2dd2` |
| Checkpoint 5 ledger closure | `27255f77169f320f2660568460c7324f099d6b56` |
| Batch 17 / Beneficiary and claims | `7ef16b75beafd69dc02bd37e6d46929926c9f67c` |
| Batch 18 / Delivery and review | `16cfffa4f098249a539c138bd210b449d71e8c3a` |
| Batch 19 / Recovery fairness | `8ecacd540c28a4984de287ddc0802d1fbc4df4ee` |
| Batch 20 / Mobile retry handling | `98aad0743e57b2f1a7698d10f07abbe572f34a27` |
| Batch 21 / Competing settlements | `d63da80853ae54b9c1266d523f9ceba83d6b0493` |
| Checkpoint 6 verification record | `ff3a74f397bb741f226233c69a121194be97dcac` |
| CP7 / Controlled wallet policy | `9d7138a179181bee7ec066eef496b46be16aec66` |
| CP8 / Locked release evidence | `21fa00b949499634cd9ea4c4e44db473e74122c8` |
| CP9 / Private read capacity | `47c4ca98d8ed8285e40eff0a15a9f67072e95c64` |
| CP10 / Outage handling and index | `31bf72ce4b644db79dfab5df153de9e760437e75` |
| CP11 / Read and audit queues | `a88359caed3b76e1948412f6c77d324903e6f4d5` |
| CP12 / Private load repeats | `81126c8eae1285742735dc9c587c49b4f75a2220` |
| CP13 / Latency and deposit safety | `236e9fc24275cca261d9b1a89a52aa2ccc65d1f2` |

Report scope ends at the application commit above. Any later documentation-only commit is outside the measured source history.
