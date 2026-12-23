# Checkpoint 11 · Local scalability and recovery

**Keep real payments paused.** This checkpoint covers isolated tests on a Windows laptop. No service was deployed, no cloud runner was used, and no customer or provider funds were moved. The test gateways had no live payment rails and no pilot release. The existing hosted service was outside this exercise.

Only the 25-session local confirmation completed five consecutive passing minutes. The 100-session test missed its fourth minute, and all 1,000 to 10,000-session bursts missed target. The final payment and recovery simulations passed.

## What changed

- Signed-in PostgreSQL GETs now combine the shared quota update, customer lookup and four wallet balances in one statement. The lookup belongs to that request only. Authentication still validates signature, subject and expiry. Login limits, money-moving requests and the customer ledger remain separate. There is no shared wallet cache.
- The customer analytics query now produces totals, categories and top meter from one customer and time-range snapshot. Operational queries narrow their input by state. The gateway reuses the Harare date formatter. No new migration or change to the carrier protocol is required.
- The [batcher](../server/src/infrastructure/persistence/postgresBatch.ts) groups up to 64 distinct keys per statement and limits each queue to two in-flight statements per process. It skips repeated keys to serve other customers in the same turn. PostgreSQL serializes increments of a shared key. A failed quota check returns a pre-dispatch 503 without a local fallback or retry.
- Audit writes reuse their original IDs on one retry after a failed acknowledgment. The insert handles duplicate IDs. Closing the store drains queued writes before the pool ends. At 512 queued admissions or audits, new signed-in reads receive a temporary 503 with a five-second retry hint. The audit queue has room for up to 2,048 waiting entries. These limits are local safeguards and require separate production sizing.
- The protected `GET /api/v3/admin/metrics` endpoint exposes per-process `instanceQueues`, `LEDGER_READ_PRESSURE` and `AUDIT_WRITE_FAILURE`. Alert on increases in rejected reads or failed audits and reconcile against gateway logs. Counters reset on process restart. A collector must check each replica and separately alert on missing telemetry or database failure.
- A successful authenticated PostgreSQL GET using the batched quota lookup now waits for its JSON response audit to commit. A failed write returns 503 with no wallet payload. The gateway chooses a fresh correlation ID if privacy masking would alter the requested ID. This preserves redaction and allows the client to look up the ID it receives. The client can disconnect after the audit commits, so extra committed rows are possible.
- Payments and other responses keep their original asynchronous finish logging. A hard crash, queue exhaustion or prolonged outage can lose those diagnostics. A completed ledger transaction must never be repeated to repair a log entry. Crash-durable coverage of all routes remains unproven.

## Measurements

All comparisons used the same 4-logical-CPU, 8 GB laptop. Node 24.14.0 ran a separate traffic driver and two production-mode gateway processes. PostgreSQL 16.15 used verified TLS 1.3, fsync, synchronous commit and full-page writes. Test data comprised 10,000 registered users, 40,000 stock account rows and 100,000 historical purchases. These results are separate from the [Checkpoint 10 million-account trials](22_CODEX_CHECKPOINT_10_RELIABILITY.md).

The driver offered one read per signed-in session every five seconds across balance, history, payment methods, analytics and electricity estimates. Responses had route-specific correctness checks. The driver scheduled independently of response time, with at most 128 requests in flight. Starts over one second late or above the cap were omitted and counted as misses. Latency includes scheduling delay for correct reads only. A phase passes with at least 99.5% correct, p95 ≤500 ms, p99 ≤1,500 ms and no invalid, authorization or throttling failures. A completed recovery drill can coexist with failed load phases.

The original server was compiled at `31bf72ce4b644db79dfab5df153de9e760437e75`. The intermediate and final candidates were built from the working tree before committing, so the parent revision in the local logs identifies the baseline. The first candidate used a two-millisecond batching timer. Its 100-session hold had a p95 of 53.5 ms compared with 30.9 ms originally. The final implementation groups work once per event-loop turn and avoids the fixed delay.

The second, timer-free run showed why the earlier result could not be used as a capacity claim. At 500 sessions it completed only 634 of 2,500 requests with 1,757 unsent, 90 aborts, 18 connection resets and one HTTP 500. Its driver start delay reached 997 ms at p95. The first candidate had completed all 2,500. Throughput on this shared laptop varied sharply.

The baseline failed the audit count check. The first candidate matched 14,130 of 14,130 successful request IDs. The timer-free run then exposed a different problem. Although there were 7,967 new audit rows for 7,925 successes, only 7,924 successful response IDs matched. The temporary database was already gone, so the exact cause of that single mismatch is unknown. The regression tests reproduce an ID transformation under PII masking and require a committed matching row before a wallet response. They also simulate a lost acknowledgment after commit, an audit outage and recovery.

On the revised audit code the first attempt at the default pool size timed out during the simultaneous login test. The completed run below uses `--small-pool` to cap each disposable gateway at four connections instead of 20. Production defaults remain unchanged. Code, pooling and load on the laptop all varied. The measurements cannot isolate their individual effects.

## Results and limitations

Each ramp and the one-gateway check scheduled 25 seconds of arrivals. The hold and each soak row scheduled 60 seconds. Each pressure row scheduled one five-second window. Unsent means the driver omitted a scheduled start. Other misses include transport errors and timeouts.

| Phase | Sessions | Scheduled | Before correct | Final correct | Final unsent | Other misses | Final p95 ms | Final p99 ms | Final result |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ramp | 25 | 125 | 125 | 125 | 0 | 0 | 255.9 | 390.1 | Pass |
| ramp | 100 | 500 | 500 | 500 | 0 | 0 | 149.8 | 241.4 | Pass |
| ramp | 250 | 1,250 | 1,250 | 1,250 | 0 | 0 | 1,049 | 1,675.3 | Miss |
| ramp | 500 | 2,500 | 2,466 | 2,409 | 91 | 0 | 2,037.1 | 2,288.6 | Miss |
| hold | 100 | 1,200 | 1,200 | 1,200 | 0 | 0 | 116.3 | 192.4 | Pass |
| pressure | 1,000 | 1,000 | 419 | 330 | 670 | 0 | 3,784.1 | 4,124.8 | Miss |
| pressure | 2,000 | 2,000 | 832 | 534 | 1,466 | 0 | 2,229.3 | 2,339.5 | Miss |
| pressure | 4,000 | 4,000 | 832 | 836 | 3,164 | 0 | 2,189 | 2,286.3 | Miss |
| pressure | 5,000 | 5,000 | 852 | 1,034 | 3,966 | 0 | 1,010.4 | 1,180.7 | Miss |
| pressure | 10,000 | 10,000 | 923 | 903 | 9,097 | 0 | 1,166.5 | 1,254.5 | Miss |
| one-gateway | 25 | 125 | 125 | 125 | 0 | 0 | 136.5 | 259.5 | Pass |
| soak-1 | 100 | 1,200 | — | 1,200 | 0 | 0 | 447.8 | 714.8 | Pass |
| soak-2 | 100 | 1,200 | — | 1,200 | 0 | 0 | 78.8 | 367.4 | Pass |
| soak-3 | 100 | 1,200 | — | 1,199 | 0 | 1 | 101.3 | 350.4 | Pass |
| soak-4 | 100 | 1,200 | — | 1,067 | 81 | 52 | 685.2 | 5,548.3 | Miss |
| soak-5 | 25 | 300 | — | 300 | 0 | 0 | 120.5 | 249.3 | Pass |
| soak-6 | 25 | 300 | — | 300 | 0 | 0 | 95.3 | 182.7 | Pass |
| soak-7 | 25 | 300 | — | 300 | 0 | 0 | 149.9 | 521.6 | Pass |
| soak-8 | 25 | 300 | — | 300 | 0 | 0 | 120.3 | 272.3 | Pass |

- **Read completion.** Across the comparable 27,700 scheduled reads the baseline completed 9,524. The final four-connection test completed 9,246. This does not demonstrate higher overall throughput. The generator omitted 18,454 starts in the final profile, including 18,363 of the 22,000 pressure samples. All sent requests in this segment returned correct results. None of the five bursts met target.
- **Database use.** The baseline recorded 34,267 pool checkouts versus 16,420 in the final profile. The largest observed queue on one gateway fell from 161 to 30. These counts include different numbers of completed requests. On the identical 100-session one-minute hold, both versions completed all 1,200 reads. Checkouts fell from 4,320 to 3,119, while p95 rose from 30.9 to 116.3 ms. With the smaller pool, waiting for a connection reached a per-gateway p95 of 378.9 ms on the 2,000-session burst.
- **Shared-address login.** The final profile accepted 15 and throttled nine of 24 simultaneous sign-ins across the two replicas. Successful login p95 was 1,954 ms. The tested policy can throttle valid customers behind a shared carrier address.
- **Extended load.** At 100 sessions, three minutes passed and minute four failed. That minute lost 81 starts, 48 timed out and four connections reset. Driver start-delay p95 was 360.3 ms while pool-wait p95 stayed at or below 0.2 ms. Pool pressure alone cannot explain this pause. The remaining four minutes at 25 sessions completed all 1,200 reads. The eight-minute budget ended before a fifth consecutive pass.
- **Audit results.** All 9,246 successful reads from the profile and all 5,866 successes from the extended run had one matching successful audit row per distinct response ID. The extended segment added 5,914 rows in total. A committed audit does not prove the client received the response. Check the response IDs as well as the total.
- **Recovery.** With traffic stopped, backup took 14.100 seconds and restore took 34.767 seconds. Row counts and fingerprints matched across 15 tables. After primary shutdown both gateways stayed live, rejected readiness and returned 503 before dispatching a recharge. Manual restart and verification against the pre-restored copy took 16.348 seconds. Both gateways blocked debits with 403, collections and webhooks with 503. All 40,000 balances were unchanged. No orders, provider events, reservations or pilot release appeared. The drill ended with zero test gateways or database clusters. It measures neither managed failover nor replication lag.

## Independent five-minute confirmation

**25 sessions met the target for five consecutive minutes** in a separate run using fresh test processes. The driver scheduled five reads per second. All 1,500 scheduled reads returned the correct result. The slowest minute by p95 measured 49.6 ms, and the highest one-minute p99 was 229 ms. After one gateway was stopped, 125 of 125 reads succeeded. All 1,625 successful responses in this separate run matched distinct audit IDs. The pilot remained locked. This short result is specific to the local workload and cannot set the hosted pilot limit.

## Additional verification

| Local check | Result |
| --- | --- |
| Six-step release gate | Passed. 138/138 server and 36/36 mobile, zero skipped. Both TypeScript checks passed. Full web export passed before the final server-only audit change. The final gate rechecked the unchanged web assets. |
| New tests in the server total | 12/12 in the focused run, including simultaneous wallets, expiry, shared quotas, analytics, duplicate keys, failure handling, retry, admission pressure and shutdown. |
| Independent regression scripts | 29/29 across JSON (12), PostgreSQL (12) and mobile (5). Both server exercises verified that the source stayed unchanged. |
| Mobile to ledger | 5/5 JSON and 5/5 PostgreSQL. Both ended with 4 synthetic dollars from 10. |
| Load-tool tests | 10/10 including the sustained-load step-down rule. |
| Simulated provider | Six local TLS 1.3 cases, one simulated recharge POST per case. Lost acknowledgment and late decline resolved by lookup. Non-JSON and unavailable responses stayed pending. |
| Compiled gateway and TLS | Two locked boots, five readiness reports, rejection of an untrusted certificate, denied mismatched revision and origin, and blocked anonymous recharge and collection. |
| Android | Offline export and manifest checks passed, including the Hermes header, approved origin and all 19 assets. ADB found zero connected devices. No signed APK was installed. |

The separate 24-worker [financial benchmark](../server/tests/perf/financialConcurrencyBenchmark.ts) ran 264 simulated operations on 12 accounts. It ran 120 reads, 120 submissions including duplicates, then 24 webhook calls. All 108 unique orders reconciled with 100 delivered and eight refunded. The first recovery cycle refunded four timeouts. The second did no additional work. There were zero order mismatches, duplicate debits, missing credits, balance errors, unexpected HTTP 5xx responses, deadlocks, outstanding transactions or pending provider events. This isolated test used a simulated provider. It measured p95 of 1,691.07 ms for reads, 756.38 ms for submissions and 282.47 ms for callbacks. The read latency exceeded the 500 ms target for the separate profile. This short benchmark establishes correctness for those scenarios and gives no production payment throughput guarantee.

The counts above overlap in coverage and should not be summed.

## Evidence fingerprints

SHA-256 of the aggregate logs retained locally. The independent verifier reported unchanged server source during both final exercises.

| Local run | Log | SHA-256 |
| --- | --- | --- |
| Baseline | before.jsonl | `7f7cd69723abe14238acdbaa8ebe1261fd0b30ca70300c35e9f7863f4b7db1ac` |
| Initial timer | after.jsonl | `12d653d527663770230cfa2734334ff5cdca8c44503063ee54073fd8ab87a28e` |
| Before the audit fix | final.jsonl | `9c457e05f2fd93f9322a93eef5e34f6b0c8411e679f6255a763d214cbd869f37` |
| Four-connection profile and recovery | small.jsonl | `56f7aeb7a52db5f14d40aeb688e1c256f3cb87e84ce52d5bfa625d14611db882` |
| Separate hold | confirm25.jsonl | `9c5dcf6a60350e47dd1c5922132c596660b510593fcf35916f619b800b23a1f5` |

## Repeat locally

Use Node 22 or later, the project's locked dependencies, PostgreSQL 16 command-line tools and OpenSSL. Set `PG_BIN_DIR` to the PostgreSQL bin directory when needed. Keep the loopback ports 34493 and 34494 free. Use a clean shell without provider credentials or a database URL and run one exercise at a time. The mobile export requires the approved public gateway origins in its build environment. The exercise never sends traffic to those origins.

~~~powershell
$env:TEST_POSTGRES_URL = $null
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:EXPO_NO_TELEMETRY = '1'
$env:HOT_TEST_SERIAL = '1'
$env:EXPO_PUBLIC_APP_ENV = 'production'
$env:EXPO_PUBLIC_API_URL = 'https://hot-recharge-v3-gateway.onrender.com'
$env:EXPO_PUBLIC_WS_URL = 'wss://hot-recharge-v3-gateway.onrender.com'
powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild
npm.cmd --prefix server run build
node --test scripts/locked-capacity/traffic.test.cjs scripts/locked-capacity/resilience.test.cjs
node scripts/verify-payment-roundtrip.cjs
node scripts/locked-capacity/provider-simulator.cjs
node scripts/verify-pilot-tls.cjs --rehearse
Push-Location server
try {
  node --require ./tests/setup.cjs --require ts-node/register/transpile-only tests/perf/financialConcurrencyBenchmark.ts
  if ($LASTEXITCODE) { throw 'Financial benchmark failed' }
} finally { Pop-Location }
node scripts/locked-capacity/run.cjs --local-profile --soak --small-pool
node scripts/locked-capacity/run.cjs --local-profile --confirm-25 --small-pool
~~~

Stop and investigate any nonzero exit status. Inspect each load row's `pass` field separately. Omit `--small-pool` to use the default 20-connection cap per gateway. The shorter `--local-profile` run omits the extended hold and restore. The independent payment scripts remain outside the application repository.

## Pilot decision

1. Keep purchases paused and the pilot release absent. Repeat the final build on isolated private infrastructure with separate load generator, gateway and database hosts. Test a realistic mix of sign-ins behind shared carrier addresses, reads, simulated payments, slow networks and sustained peaks. Measure the margin after removing a gateway. Set the pilot cap only after repeatable results.
2. Verify each replica's alerts and on-call response. Exercise managed failover, point-in-time recovery with writes in flight, reconciliation and rollback. Prove how audit data survives a forced gateway crash before claiming complete coverage.
3. Complete signed physical-device testing, approved provider-sandbox settlement and callback reconciliation, and the operational, finance and compliance checks in the [pilot contract](19_CODEX_CHECKPOINT_7_CONTROLLED_PILOT.md). Enabling the hosted pilot and releasing the ledger require separate explicit approval.
