# Checkpoint 10 · Million-account readiness and recovery

**Hold all real-money transactions.** The first private VM sustained 4,000 signed-in sessions for five minutes. The second VM missed a 2,000-session ramp and sustained 1,000 for five minutes. Each active session issued one read every five seconds. On the final migration, the short 2,000- and 4,000-session samples both missed the targets. These results establish no dependable production limit. No customer or carrier transactions were attempted.

## Workload and interpretation

Each private test created 1,000,000 synthetic registered users, four stock accounts per user, and 100,000 historical transactions distributed across the last 10,000 users. Only that cohort had prior transactions. These are sparse test histories. All balances were synthetic. The tests used two gateway processes, a separate driver process and PostgreSQL on the same temporary two-CPU VM. The driver rotated through wallet balance, transaction history, payment methods, analytics and electricity estimates over verified HTTPS. It capped in-flight requests at 256. Sessions were pre-authenticated. Cold sign-in was tested separately.

A phase passes with at least 99.5% correct scheduled reads, p95 at most 500 ms, p99 at most 1,500 ms, and no validation, authorization or throttling errors. Unsent requests count against completion. Timing includes scheduling delay on correct responses. Each ramp lasts 25 seconds. In A and B, the highest passing ramp level was held for five consecutive one-minute phases. After the hold the driver removed a gateway and directed reads to the remaining one. This tests planned removal, without a real load balancer or a forced process crash.

| Run | Phase | Sessions | Offered/s | Correct / scheduled | p95 | p99 | Result |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| A | ramp | 1,000 | 200 | 5,000 / 5,000 | 23.4 ms | 82.3 ms | Pass |
| A | ramp | 2,000 | 400 | 10,000 / 10,000 | 4.5 ms | 31.9 ms | Pass |
| A | ramp | 3,000 | 600 | 15,000 / 15,000 | 5.2 ms | 14.6 ms | Pass |
| A | ramp | 4,000 | 800 | 19,908 / 20,000 | 132.7 ms | 337.8 ms | Pass |
| A | ramp | 5,000 | 1000 | 23,288 / 25,000 | 578 ms | 642.1 ms | Miss |
| A | minute-1 | 4,000 | 800 | 48,000 / 48,000 | 15.1 ms | 47.2 ms | Pass |
| A | minute-2 | 4,000 | 800 | 47,950 / 48,000 | 129.6 ms | 294.7 ms | Pass |
| A | minute-3 | 4,000 | 800 | 48,000 / 48,000 | 17.2 ms | 50.3 ms | Pass |
| A | minute-4 | 4,000 | 800 | 48,000 / 48,000 | 16.6 ms | 61 ms | Pass |
| A | minute-5 | 4,000 | 800 | 48,000 / 48,000 | 15.8 ms | 40.8 ms | Pass |
| A | one-gateway | 1,000 | 200 | 5,000 / 5,000 | 3.9 ms | 4.2 ms | Pass |
| B | ramp | 1,000 | 200 | 5,000 / 5,000 | 9 ms | 387 ms | Pass |
| B | ramp | 2,000 | 400 | 9,066 / 10,000 | 1013.3 ms | 2293.8 ms | Miss |
| B | minute-1 | 1,000 | 200 | 12,000 / 12,000 | 4.8 ms | 6.9 ms | Pass |
| B | minute-2 | 1,000 | 200 | 12,000 / 12,000 | 4.8 ms | 6.3 ms | Pass |
| B | minute-3 | 1,000 | 200 | 12,000 / 12,000 | 5 ms | 9.1 ms | Pass |
| B | minute-4 | 1,000 | 200 | 12,000 / 12,000 | 4.8 ms | 5.9 ms | Pass |
| B | minute-5 | 1,000 | 200 | 12,000 / 12,000 | 4.6 ms | 36.8 ms | Pass |
| B | one-gateway | 1,000 | 200 | 5,000 / 5,000 | 4.2 ms | 5.3 ms | Pass |
| C | repeat | 2,000 | 400 | 9,923 / 10,000 | 640.9 ms | 982.5 ms | Miss |
| C | repeat | 4,000 | 800 | 13,675 / 20,000 | 981.9 ms | 1642.1 ms | Miss |
| C | one-gateway | 1,000 | 200 | 996 / 1,000 | 1167.3 ms | 1342.6 ms | Miss |

- **A** held 4,000 active sessions. 239,950 of 240,000 scheduled reads completed correctly (99.979%). The driver left 50 unsent in minute two. The worst one-minute p95 was 129.6 ms and p99 was 294.7 ms. At 5,000 during the ramp, 1,711 were unsent and one connection reset. All 318,146 successful measured reads had matching aggregate audit counts.
- **B** held 1,000 sessions with all 60,000 correct. Its 2,000-session ramp left 934 unsent, p95 reached 1,013.3 ms and p99 reached 2,293.8 ms. All 79,066 successful measured reads had matching aggregate audit counts. The two VMs and workload timing differed. The evidence cannot isolate the cause of the variation. This job failed its separate migration reapplication assertion after completing the load phases.
- **C** repeated the two variable ramp points for 25 seconds each. 2,000 sessions completed 9,923 of 10,000 correct reads (miss). 4,000 sessions completed 13,675 of 20,000 correct reads (miss). The one-gateway probe ran for five seconds. This job checks the final migration and restore. It does not establish a sustained user limit.

The final test reached 256 requests in flight in all three phases. It left 77, 6,325 and four requests unsent, respectively. All 24,594 admitted reads were correct and produced the same number of audit rows. The 4,000-session p95 was 981.9 ms, including scheduling delay. Both gateway pools reached 20 connections. Analytics was the slowest route by p95 at 1,021.7 ms. Database contention, VM resource variability and generator limits need separate measurement. There was no invalid response or HTTP rejection in C. The unsent requests count as misses. The final job succeeded on recovery while all three load phases missed their targets.

## Sign-in and recovery

At each run, 24 simultaneous logins from one address exercised the shared throttle across both gateways. Fifteen were accepted and nine returned 429 with a retry hint. The login p95 for successful attempts was 3,062 ms on A, 286 ms on B and 417 ms on C. This sample cannot predict total login capacity. Users sharing a carrier address could experience throttling even with valid credentials. Test representative carrier traffic before choosing a production policy. Keep the limit in force during that evaluation.

The production query combines three case-insensitive comparisons. PostgreSQL had indexes for lowercased phone and email. [Migration 006](../server/migrations/006_login_identifier_index.sql) indexes the lowercased user ID and collects planner statistics immediately. On B, fresh data analyzed after seeding used the index. Recreating the index on the restored data did not. The new migration includes the statistics refresh in the same transaction. On C the same million-user restored cluster recorded 106.749 ms without the index, 0.172 ms with the analyzed index and 0.097 ms on reapplication. PostgreSQL referenced 17,005 shared blocks without the index and 17 after reapplication. The change was rolled back inside the verification transaction. These are single query executions. The end-to-end sign-in measurements appear above.

The migration runs inside the application's existing transactional migration system. A regular index build on a large active users table can block writes. Before applying it to a populated target, have the database operator plan a maintenance window or prebuild the identical index concurrently outside the transaction and verify its definition and validity. Preserve rollback evidence and review [the down migration](../server/migrations/006_login_identifier_index.down.sql) against the target's migration history.

| Run | Backup | Restore | Verified tables | Cutover and verification |
| --- | ---: | ---: | ---: | ---: |
| A | 4.896 s | 37.542 s | 15 | 1.163 s |
| B | 5.514 s | Unverified | Unverified | Not reached |
| C | 8.836 s | 24.820 s | 15 | 1.136 s |

The controlled drill used two separate PostgreSQL clusters on the same machine with TLS 1.3, synchronous commit, fsync and full-page writes. It compared each table's row count and aggregate row fingerprint after restoring the backup, then separately verified wallet balances, payment controls and empty payment queues. The traffic audit count excludes setup and control probes. The fingerprint can detect discrepancies but cannot prove byte-for-byte identity. Cutover measures retiring the primary, testing outages, restarting gateways and verifying locked access against the already restored copy. Backup, restore and inventory time are excluded. Each successful outage check returned 200 on liveness and 503 on readiness and recharge across both instances. Each completed cutover verified the original purchase pause, disabled pilot, no changed balances and zero orders, reservations or provider events.

## Deployment record

Base commit `47c4ca98d8ed8285e40eff0a15a9f67072e95c64` on a new local branch `codex/checkpoint-10-reliability`. The private staging snapshots use their own Git history. Only the files required for the private test changed there. The public repository and its deployment were left untouched.

- [A · success](https://github.com/brianlupao123/hot-recharge-private-staging-c9/actions/runs/50820713049) at `92f7cca43493b637fac965d58c67eeefc77a1041`, 592 seconds. Aggregate artifact SHA-256 `A4D8E5D5D9445D07CC369E5F8865DA569BBCEBACE90291831F445F9D00295A79`.
- [B · failure](https://github.com/brianlupao123/hot-recharge-private-staging-c9/actions/runs/50823855176) at `be04e8f6327864357b67859c4a1691422debd117`, 538 seconds. Aggregate artifact SHA-256 `BC8B36EFE208EEA0624ED30C0C23FC8C3C8A2125240A52B65D2887129E5F51CF`.
- [C · success](https://github.com/brianlupao123/hot-recharge-private-staging-c9/actions/runs/50831711859) at `7122d5c608950529cd5dae77aed55ebaf274deed`, 194 seconds. Aggregate artifact SHA-256 `8BB3673E02E2FB5587348BB1E777330D171CE5A2FC5074D84F1B792D9BF9888C`.

Total job time was 22 min 4 s, or 23 minutes rounding each job up. The allowance was 25 additional Linux runner minutes. Billing was not inspected. There is no persistent hosted test service. All 219 final snapshot file hashes were checked against the private Git tree. The 86 files used by the server build and rehearsal matched the working copy after normalizing line endings.

The local gate with web export passed 126/126 server tests and 36/36 mobile tests with no skips. The separate load harness passed 9/9 tests. Both TypeScript checks and web origin and QR asset checks passed. During a parallel rerun with the independent checks also running, PostgreSQL's createdb exceeded its 30-second deadline during the restore setup. The opt-in serial mode runs one test file at a time and preserves all timeouts and concurrency inside individual cases. The default remains three files at a time.

## What changed

- The PostgreSQL pool now handles idle connection loss. The driver removes the disconnected client. The gateway records a fixed warning without including connection details. Active query failures still reach the caller.
- If PostgreSQL cannot enforce a shared quota, the middleware returns HTTP 503, `RATE_LIMIT_UNAVAILABLE`, `PRE_DISPATCH` and a five-second retry hint. Giving each instance an independent allowance during an outage would weaken the shared limit. The JSON test store retains its local limit. After recovery, clients must still reuse the original reference for an uncertain submission and check its status.
- The test fixture preserves the seventh digit of the millionth user ID, seeds in batches, and signs only the active cohort. Gateway restarts now check the persisted purchase pause without setting it again. Non-JSON or structurally invalid success responses fail a load phase.
- The [private workflow](../.github/workflows/locked-resilience.yml) requires manual dispatch in a private repository. It starts the compiled API, two gateway processes, a separate Node traffic generator and two disposable PostgreSQL 16 clusters on one Linux runner. The application uses synthetic credentials and TLS loopback only. The live provider is unconfigured. The pilot switch is off and the ledger pause is on. No public project, external wallet, customer ledger, or Expo deployment was changed.

## Local evidence

The Windows smoke test used 100 synthetic accounts, 400 balance rows and 500 historical transactions. The first attempt failed because the test issued 30-minute sessions. Restricted mode correctly rejects sessions over 15 minutes. After correcting the fixture, all 25 scheduled reads completed and produced 25 audit records. The two gateways shared one login bucket. Of 24 simultaneous attempts from one address, 15 succeeded and nine received 429. The 15-table restore matched. Both instances stayed alive during shutdown. The verified cutover took 10.695 seconds with a pre-restored copy. No test balance changed.

The [HTTPS provider simulator](../scripts/locked-capacity/provider-simulator.cjs) used the compiled HOT V3 adapter, a temporary trusted certificate, a loopback-only transport and synthetic bearer credentials. All six cases passed over TLS 1.3. Accepted and declined responses needed no lookup. A lost acknowledgment and late decline resolved through two status lookups each. Bad upstream data and persistent unavailability stayed pending. Each case made exactly one simulated recharge POST. The carrier sandbox and actual provider network remain untested.

The [delayed result tests](../server/tests/integration/checkpoint10Provider.test.ts) started with empty wallets on JSON and PostgreSQL. Each received 12 test dollars and made two synthetic purchases of 2 dollars. Both requests lost their acknowledgments. A restart and two competing recovery workers during a purchase pause left one delivered order, one refund, exactly two dispatches, a closing balance of 10 and no unresolved recovery exception. The [outage regression](../server/tests/integration/checkpoint10Outage.test.ts) checked blocked login, recharge, payment and webhook requests, healthy liveness, degraded readiness and resumed authentication.

The first full gate caught test-only assumptions about a seeded demo balance and unrestricted validation order. The corrected tests require an empty synthetic wallet and restricted routing. The independent checks passed 12/12 JSON cases, 12/12 PostgreSQL cases and five mobile checks, including reference reuse and queue progression. The separate mobile-to-ledger test passed five scenarios on each store. These are independent exercises and overlap in coverage.

## Reproduce safely

Use Node 22 or later with the locked dependencies, PostgreSQL 16 tools and OpenSSL. Set `PG_BIN_DIR` to the PostgreSQL bin directory if the test helper cannot find it. Use a clean shell in the repository root. Do not supply real provider credentials or a database URL. Stop at the first nonzero exit status.

~~~powershell
$env:TEST_POSTGRES_URL = $null
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:HOT_TEST_SERIAL = '1'
npm.cmd --prefix server run build
node --test scripts/locked-capacity/traffic.test.cjs scripts/locked-capacity/resilience.test.cjs
node scripts/locked-capacity/run.cjs --resilience-smoke
node scripts/locked-capacity/provider-simulator.cjs
node scripts/verify-payment-roundtrip.cjs
powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild
~~~

For the shorter million-user restore and query-plan drill use `--resilience-recovery`. For the full million-user test, replace `--resilience-smoke` with `--resilience`. Keep local TLS ports 34493 and 34494 free. Budget disk space for two clusters, WAL, indexes and the synthetic backup. Inspect each JSON load record's `pass` field. A workflow can finish the recovery drill even if a load phase misses the target. Preserve aggregate evidence only. The private artifact expires after three days.

## Remaining requirements for a real-money decision

1. On the intended private platform, keep purchases paused and verify the actual image, switch and database settings across replicas. Use separate generator, application and database hosts. Include realistic network conditions, sign-in bursts from shared carrier addresses, competing traffic, longer peak and soak periods, slow queries and monitoring alerts. Repeat at lower levels after any miss. Establish the operating margin before setting a pilot cap.
2. Prove managed backup, point-in-time recovery, failover, reconciliation, rollback and incident ownership. The rehearsal uses a quiescent synthetic backup and deliberate restart. It does not measure live replication lag, customer recovery objectives, or automatic failover. Test the emergency pause on the isolated target while reconciling existing orders.
3. Obtain a provider-approved sandbox and verify limits, uncertain responses, signed callbacks, duplicate handling and settlement reporting. Keep real provider egress and payment credentials disabled in load tests.
4. ADB reported zero Android targets after the laptop restart. The local SDK offered platform 34 and no NDK. No current signed candidate was installed, no EAS build was submitted and no device test is credited. Complete the [signed APK and phone checklist](20_CODEX_CHECKPOINT_8_DEPLOYMENT_READINESS.md) with an approved locked build and physical phone.
5. Obtain the separate operational, finance, compliance and provider reviews in the [pilot contract](19_CODEX_CHECKPOINT_7_CONTROLLED_PILOT.md). Require explicit approval for any future deployment switch and independent ledger release. No live transaction is authorized by this record.
