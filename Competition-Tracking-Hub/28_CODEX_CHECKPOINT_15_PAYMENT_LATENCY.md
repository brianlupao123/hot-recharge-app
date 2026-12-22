# Checkpoint 15 · Payment latency and local recovery

**Keep live payments disabled.** Testing stayed on this workstation with isolated data, simulated provider responses and locked local gateways. No release, cloud provisioning, external build or merchant connection was used. The branch started at `d81fb3a8d1c8ffff75657434deaf8164976d19ac`. The load logs identify that base because the candidate was under test before commit.

The 24-worker purchase workload improved on both stores. PostgreSQL tail latency remained variable. The million-user read test missed sustained targets on repeat, and physical-device testing is still outstanding.

## Where time went

A 24-worker burst spent much of its time waiting for full JSON file replacements and PostgreSQL round trips. The initial JSON run replaced its file 362 times during 120 submissions. The prepared eight-connection PostgreSQL run issued 2,827 client queries in that phase. The slowest measured stage on JSON was final settlement (p95 4,317.77 ms) and the slowest on PostgreSQL was the debit and order (396.38 ms). Stage measurements include queueing, can overlap and cannot be added to calculate end-to-end latency.

### PostgreSQL

- The database locks stock accounts in a consistent order, then computes all four balances from the locked records. The account update, user balance mirror, new order and reference claim share one statement. The transaction validates the inserted rows before committing. A conflicting reference aborts the debit.
- Pause and duplicate checks share a query. The pilot retains its exclusive control lock, separate spending check, release binding and recheck before dispatch. A normal dispatch transition now uses a single conditional update. Dispatch still waits for the transition to commit.
- A successful direct wallet delivery inserts the receipt, finalizes the pending order and saves the replay response together. It checks the original key, owner, payload hash, target, product, currency, amount and debit state. Refunds, reservations and provider collections keep their separate workflows.
- Concurrent signed request quotas are batched by distinct bucket. Each request consumes its own count with its own window deadline. Two-pool tests exercised duplicate keys and the exact reset boundary. Nothing caches permission to purchase.
- Reservation expiry and the update of linked pending orders now share a single statement. Each concurrent sweep sees only reservations it actually expired.

### JSON

- A bounded set of up to 64 synchronous steps can share one ordered working copy. It includes detached reads and selected mutations. Ordinary operations and peer stores still form boundaries. Results wait for file replacement. A simulated disk failure left the original bytes unchanged and released no partial result.
- The provider call still waits for separate debit and dispatch commits. Standalone deposits validate private copies of their recipient and event before joining the working copy. A stale lease is isolated from valid credits. Linked orders, refunds and other adjustments retain their original settlement paths.
- An empty reservation sweep no longer rewrites the entire file. A due reservation and its eligible order expire together. Tests on both stores checked one millisecond before expiry, two sweepers at the boundary and a repeat sweep.
- The JSON queue operates inside a single process. File replacement costs grow with ledger size. Use PostgreSQL for a multi-process deployment.

Both stores reject an unmatched receipt and refuse to overwrite a refund with a late success. A contradictory result creates a manual-review exception. Neither path retries a carrier POST to resolve an ambiguous response.

## Payment measurements

Each run used 24 concurrent workers and 12 users. It sent 120 reads, 120 recharge submissions including 12 retries and 24 signed duplicate callbacks for 12 independent deposits. The two baselines use the earlier implementation on this host. The other rows are runs after the reservation expiry change. The pool size follows the PostgreSQL query mode. Work counts are JSON file replacements or PostgreSQL client statements, measured independently for each phase. The p95 times include waiting for the gateway and local database, with the carrier simulated.

| Trial | Read p95 ms | Submit p95 ms | Submit p99 ms | Callback p95 ms | Submission work | Callback work |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| JSON baseline | 3471.25 | 8447.67 | 9277.75 | 2611.68 | 362 | 50 |
| PostgreSQL prepared 8 baseline | 1171.84 | 1459.28 | 1539.55 | 446.23 | 2827 | 311 |
| JSON A | 188.99 | 443.36 | 505.5 | 222.96 | 41 | 4 |
| JSON B | 181.33 | 525.04 | 535.89 | 162.04 | 41 | 4 |
| PostgreSQL prepared 8 A | 460.03 | 833.95 | 869.03 | 452.25 | 1302 | 233 |
| PostgreSQL prepared 8 B | 507.64 | 944.51 | 1019.67 | 310.98 | 1297 | 237 |
| PostgreSQL default 8 A | 784.08 | 3934.48 | 4178.42 | 826.67 | 1283 | 248 |
| PostgreSQL default 8 B | 906.28 | 1439.26 | 1669.64 | 489.55 | 1308 | 249 |
| PostgreSQL default 20 A | 734.92 | 1071.96 | 1288.96 | 341.45 | 1315 | 250 |
| PostgreSQL default 20 B | 1966.54 | 2423.75 | 2564.67 | 1297.85 | 1318 | 241 |
| PostgreSQL prepared 20 A | 496.73 | 1436.94 | 1516.78 | 747.39 | 1285 | 245 |
| PostgreSQL prepared 20 B | 1409.2 | 2159.51 | 2284.98 | 540.29 | 1294 | 242 |

JSON submission p95 fell from 8.45 seconds to 443–525 ms. Prepared PostgreSQL with eight connections fell from 1.46 seconds to 834–945 ms. At that pool size, the number of statements for the same submission workload fell by about 54%. The reduction in calls was more consistent than the wall-clock improvement. On the slow default eight-connection run the dispatch transition alone reached 1,268.97 ms p95. The prepared eight-connection callback result also varied around the baseline. No pool size or configured default was changed based on these local timings.

The intermediate results helped separate the bottlenecks. Before the last expiry change, grouping the JSON deposit credits still required 27–28 replacements during 24 callbacks, with p95 of 1,021–1,686 ms. The empty sweeps accounted for 24 avoidable write attempts. Two final runs used four replacements each. Earlier PostgreSQL iterations ranged from 656.66 to 3,395.07 ms at eight prepared connections. Host contention and timing variation remain material. These synthetic runs do not include carrier response time.

Every final run required all 108 unique references to be accounted for, exactly 108 simulated dispatches, 100 delivered, eight refunded and 12 credited deposits. Four simulated timeouts stayed held while the answer was unknown. They were refunded after confirmation, in addition to four immediate declines. A second recovery pass had zero work. The benchmark checked the ledger against both recorded orders and intended balances and found zero mismatches, missing transactions or duplicate dispatches.

## Sustained local read and restore exercise

The long read-only endurance and capacity runs preceded the final callback expiry optimization. The final server was rechecked separately for payment bursts and recovery with unsettled orders.

Two locked loopback gateways ran prepared queries with eight slots each on a shared four-logical-CPU Windows host with 8,073 MiB RAM. PostgreSQL 16.15 used verified TLS 1.3, fsync, synchronous commits and full-page writes. The fixture had 10,000 users, 40,000 stock accounts and 100,000 history rows. A 24-login burst yielded 15 successes and nine quota rejections, with no timeout. Successful login p95 was 1,808 ms.

All twelve minutes passed for 25 active sessions at five reads per second in total. Each minute required at least 99.5% success, valid responses, p95 ≤ 500 ms and p99 ≤ 1,500 ms. Latency starts at scheduled arrival. The five-second HTTP timeout and existing acceptance criteria were unchanged.

| Minute | Reads | p95 ms | p99 ms |
| ---: | ---: | ---: | ---: |
| 1 | 300/300 | 30.8 | 55.2 |
| 2 | 300/300 | 30.7 | 43.1 |
| 3 | 300/300 | 92.1 | 564.3 |
| 4 | 300/300 | 30.5 | 38.9 |
| 5 | 300/300 | 35.6 | 91.3 |
| 6 | 300/300 | 34.7 | 64.9 |
| 7 | 300/300 | 65.1 | 196.5 |
| 8 | 300/300 | 30.3 | 103.3 |
| 9 | 300/300 | 29.1 | 34.7 |
| 10 | 300/300 | 27.2 | 31.8 |
| 11 | 300/300 | 27.8 | 32.2 |
| 12 | 300/300 | 29.3 | 33.7 |

The hold completed 3,600/3,600 reads. Ten-second probes at 50, 100 and 250 sessions passed, as did 125/125 reads with one gateway removed. All 4,525 successful requests before cutover matched distinct audit records. Backup took 2.788 seconds, restore took 7.349 seconds and all 15 table fingerprints matched. Both gateways stayed alive and returned 503 for readiness and recharge during the database outage. Cutover took 3.676 seconds. Afterward 300/300 audited reads passed at p95 33.2 ms and p99 96.3 ms. The gateways remained paused and balances were unchanged. The harness closed both gateways and both temporary clusters.

## Payment recovery with unsettled orders

A separate exercise submitted 60 synthetic orders across 12 users per store. It included an immediate delivery, an immediate decline, two lost acknowledgements and a stop before dispatch for every user. The exercise paused purchases, closed the store and restored into a fresh target. JSON was compared byte-for-byte. The PostgreSQL source was retired before restoring the TLS-verified archive into a new cluster. All 15 table fingerprints matched.

Each restored account held USD 6 from USD 10. The first recovery cycle refunded 12 unarmed debits, left 24 unknown outcomes held and brought each balance to USD 7. On confirmation, the worker delivered 12 and refunded 12. A third cycle had zero work. After another reopen, all 60 references replayed with only the original 48 simulated provider calls and no unresolved recovery exceptions. Each account closed at USD 8. This verifies recovery from a stopped writer. It does not measure replication loss during active writes.

On the final run, copying and comparing the JSON snapshot took 19 ms. The PostgreSQL backup, source shutdown, fresh cluster initialization, restore and fingerprint verification took 44.784 seconds. Replaying the 60 requests took 285 ms on JSON and 355 ms on PostgreSQL. These timings cover different restoration procedures.

## Million-user read capacity and recovery

The two local trials used 1,000,000 registered users, four stock accounts per user, 100,000 history rows and a rotating set of synthetic sessions. Each active session scheduled a read every five seconds. The traffic generator, both gateways and PostgreSQL shared the same host. Dropped work, timeouts and connection failures count against the schedule. A hold requires five consecutive one-minute passes. A single good minute or a ten-second probe earns no sustained rating.

### First trial

- None of the ten-second probes at 500, 1,000, 2,000, 3,000, 4,000 and 5,000 sessions met all timing and success criteria. Generator delay and dropped work increased at overload. The first minute at 1,000 sessions and the third at 500 failed.
- All five minutes at 250 sessions passed, with 15,000/15,000 reads at 50 reads/s. Minute p95 ranged from 22.5 to 26.4 ms. Removing a gateway at that level yielded 1,250/1,250 at p95 30.8 ms. Across all stages, including deliberate overload, 64,205 of 77,250 scheduled reads succeeded. All 64,205 matched distinct audit IDs.
- Backup took 72.902 seconds and restore took 211.609 seconds. All 15 table fingerprints matched and both gateways rejected new purchases during the outage. **The run failed its last balance probe.** The harness reused a synthetic 900-second session after the long backup, restore and index checks. HTTP 401 was correct for an expired token.
- The harness now tests both expired and fresh sessions after cutover. No measured request gets a longer session. Application token handling, gateway policy and acceptance thresholds are unchanged. A 100-user smoke run confirmed both rejections and both balances before the full repeat.

### Repeat with the session check fixed

| Phase | Completed / scheduled | p95 ms | Timing and success criteria |
| --- | ---: | ---: | --- |
| 500 sessions, short probe | 1,000 / 1,000 | 30.0 | Pass |
| 1,000 sessions, short probe | 2,000 / 2,000 | 35.2 | Pass |
| 2,000 sessions, short probe | 3,910 / 4,000 | 964.5 | Miss |
| 3,000 sessions, short probe | 5,952 / 6,000 | 612.7 | Miss |
| 4,000 sessions, short probe | 7,901 / 8,000 | 348.2 | Miss |
| 5,000 sessions, short probe | 8,347 / 10,000 | 609.6 | Miss |
| 1,000 sessions, minutes 1 and 2 | 12,000 / 12,000 and 11,997 / 12,000 | 30.2 and 504.1 | Miss in minute 2 |
| 500 sessions, minutes 1 through 3 | 6,000 / 6,000 twice and 3,466 / 6,000 | 21.4, 20.8 and 5,247.5 | Miss in minute 3 |
| 250 sessions, minutes 1 and 2 | 2,999 / 3,000 and 2,928 / 3,000 | 203.5 and 4,012.8 | Miss in minute 2 |
| 250 sessions, one gateway | 1,250 / 1,250 | 2,428.1 | Miss |

Across all stages 75,750/80,250 scheduled reads succeeded. All 75,750 matched distinct audit IDs. In the failing 500-session minute, 1,790 requests were dropped by the generator, 603 timed out and 141 connections reset. The generator's p95 scheduling delay was 953.4 ms. This shared-host result cannot isolate a production bottleneck.

Backup took 89.158 seconds and restore took 225.207 seconds. All 15 table fingerprints matched, including 76,072 audit rows. Both processes remained alive, with readiness and recharge returning 503 during the outage. Cutover took 30.691 seconds. Both gateways rejected expired sessions and returned the correct last-user balance under fresh sessions. Purchases remained paused. The ledger had zero changed balances, orders, events or reservations. Both clusters and gateways closed.

**No tested five-minute level was repeatable across both million-user trials.** The data confirms a local restore at this ledger size. A production concurrency limit or a transactions-per-second commitment would require independent measurements on the intended infrastructure.

## Verification

| Check | Result |
| --- | --- |
| Type checks, build and six-stage verification gate with web export | Passed, including release origin and QR hub checks |
| Server tests | 205/205, zero skipped. Includes both ordered-write suites and failure injection |
| Mobile tests | 36/36, zero skipped |
| Original independent regressions | 29/29 across the whole set. Twelve JSON, twelve PostgreSQL and five mobile checks |
| Mobile request through ledger and recovery | 10/10 across both stores, five per store |
| Traffic, recovery and comparison harness tests | 17/17 |
| Simulated carrier via TLS | Six outcomes, one POST each, with two unresolved responses held pending |
| Payment stress on final code | 10/10 fully reconciled runs, 1,080 unique orders across isolated fixtures |
| Backup, restart and replay | 60/60 references per store, zero new dispatches during replay |

The isolated queue experiment alternated five pairs. Median p95 for independent work was 18.8 ms when a spare connection could be used and 202.7 ms without expansion. This measures scheduling under the harness's simulated stall. It is separate from end-to-end payment latency.

The independent checks use the original local Checkpoint 5 scripts for payment verification, settlement follow-up, mobile retry and mobile follow-up. The touch-browser scripts also live outside the repository. The repository commands below cover the committed checks.

A TLS rehearsal returned HTTP 503 on an expected-ready probe once. Its diagnostic output did not establish a cause. Two subsequent rehearsals with the same checks each verified two locked starts, wrong-revision rejection, blocked anonymous purchases and collections, and rejection during database degradation. The certificate check rejected an untrusted issuer and accepted the expected CA with TLS 1.3. All five database readiness reports ran. No timeout or certificate requirement was relaxed.

## Device evidence

- Offline Expo exports produced 1,270 Android modules, 1,273 iOS modules and 19 assets each. Android release checks found the expected package, gateway, assets and Hermes bundle. Its SHA-256 was `7c33059ed517e1d9668ea11f1bdb5ffff9e5760bbcf59bd4f1da05aaadf94b8d`. The iOS export contained the expected API origin. These are JavaScript and asset checks. No native binary was signed or released.
- Six local touch-browser layouts passed at 320×640, 360×800, 390×844, 412×915, 768×1024 and 844×390. They covered form validation, hidden guest preview, removal of an old session and reload.
- Three session checks passed, including sign-out at two widths and a 401 at a third. Three intercepted payment checks passed at 360, 390 and 768 pixels wide. Cancelling sent zero requests. Confirming produced exactly one intercepted submission and displayed the simulated 503 pause. The browser harness sent zero external requests.
- Repeated ADB checks found zero connected physical phones. A broader device query hit an automatic review usage limit. Subsequent status-only checks succeeded. No signed candidate binary was available locally and the emulator lacked its hypervisor driver. There were zero physical-device passes. No APK was installed and no device settings changed.

## Local reproduction

Use a clean checkout with the locked dependencies installed, Node 24 and a disposable PostgreSQL 16 toolchain. Set `PG_BIN_DIR` to the local binary directory and use only public mobile build settings. The web bundle check validates the configured gateway string offline. The [Checkpoint 14 report](27_CODEX_CHECKPOINT_14_RELIABILITY.md) describes the preceding work. The scripts build a local gateway and work with generated fixtures. Run each step separately and check its exit status. The million-user trial is resource intensive. Read its hold and single-gateway measurements even if the process exits successfully.

```powershell
$env:TEST_POSTGRES_URL = $null
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:EXPO_NO_TELEMETRY = '1'
$env:npm_config_offline = 'true'
$env:EXPO_PUBLIC_APP_ENV = 'production'
$env:EXPO_PUBLIC_API_URL = 'https://hot-recharge-v3-gateway.onrender.com'
$env:EXPO_PUBLIC_WS_URL = 'wss://hot-recharge-v3-gateway.onrender.com'
$env:HOT_TEST_SERIAL = '1'
powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild
Push-Location server
try {
  npm.cmd run build
  if ($LASTEXITCODE) { throw 'Server build failed' }
  node --require ./tests/setup.cjs --require ts-node/register/transpile-only tests/perf/financialConcurrencyBenchmark.ts --json
  if ($LASTEXITCODE) { throw 'JSON benchmark failed' }
  foreach ($size in 8,20) {
    $env:PG_POOL_MAX = "$size"
    foreach ($prepared in 'false','true') {
      $env:PG_PREPARED_LEDGER_QUERIES = $prepared
      node --require ./tests/setup.cjs --require ts-node/register/transpile-only tests/perf/financialConcurrencyBenchmark.ts
      if ($LASTEXITCODE) { throw 'PostgreSQL benchmark failed' }
    }
  }
} finally { Pop-Location }
$env:PG_POOL_MAX = '8'
$env:PG_PREPARED_LEDGER_QUERIES = $null
node scripts/locked-capacity/payment-recovery.cjs
node scripts/verify-payment-roundtrip.cjs
node --test scripts/locked-capacity/traffic.test.cjs scripts/locked-capacity/resilience.test.cjs scripts/locked-capacity/compare-trials.test.cjs
node scripts/locked-capacity/provider-simulator.cjs
node scripts/verify-pilot-tls.cjs --rehearse
node scripts/locked-capacity/queue-latency.cjs
node scripts/locked-capacity/run.cjs --local-endurance
node scripts/locked-capacity/run.cjs --capacity-trial
```

## Before any live transaction

1. Keep purchases and collections paused. Reconcile any earlier unresolved real reference with the provider. Preserve its original claim and avoid a second purchase while the outcome is unknown.
2. Run a signed, payment-locked build on the intended physical devices. Verify double taps, background and restart, loss of connectivity after confirmation, session expiry and accessibility. Repeat with a test merchant in an approved provider sandbox. Verify signed callbacks, late answers, declines, refunds and account reconciliation.
3. Agree on payment throughput and latency limits. Repeat the mixed workload on isolated staging infrastructure with an independent generator, production-sized history and realistic storage latency. Confirm a fresh backup, restore and failover against recovery time and data loss limits. The local stopped-writer exercise does not establish a live replication guarantee.
4. Require named monitoring, pause and reconciliation owners, funding limits, a rollback rehearsal and separate explicit approval before any controlled real-money pilot.
