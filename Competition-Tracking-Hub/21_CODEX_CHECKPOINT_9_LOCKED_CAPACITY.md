# Checkpoint 9 · Locked deployment and measured capacity

**Hold real transactions.** The repeat test sustained **4,000 staggered active users** at 800 correct reads per second for 100 seconds. Each signed-in user made one request every five seconds. The first hosted measurement sustained 3,000 with a lower load-generator limit. On the local laptop, 25 active sessions passed and 62 missed the 100-second targets. Performance at a million accounts remains unknown.

I used provisional thresholds of at least 99.5% correct scheduled responses, p95 at most 500 ms and p99 at most 1,500 ms. Any wrong data, authorization failure or throttling fails a phase. An unsent request counts against the completion target.

## Private hosted result

The [private GitHub Actions run](https://github.com/brianlupao123/hot-recharge-private-staging-c9/actions/runs/50801267152) deployed snapshot `77b1000b380900222088b82684807f1892eb6b30` on a temporary Linux VM. The source snapshot contained 214 allowlisted files and no original Git history, dotenv files or production credentials. The new repository remains private. The public repository and its existing gateway and ledger were unchanged. The first job built the application but the temporary database could not start. After restricting the test database to loopback TCP and adding startup diagnostics, the retry completed. The first two recorded job durations were 64 seconds and 393 seconds. The approved ceiling was 20 Linux runner minutes in total.

The VM reported 2 available logical CPUs and 7,933 MiB of memory. Node v22.23.5 and PostgreSQL 16.16 (Ubuntu 16.16-1.pgdg24.04+1) used verified database TLSv1.3. The database contained 10,000 users, 40,000 account rows and 100,000 historical transactions. The same five endpoints and thresholds were used as on the laptop.

| Phase | Active users | Duration | Offered req/s | Correct / planned | p95 | p99 | Result |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| cold | 10 | 0.1 s | Burst | 10/10 | 97.8 ms | 97.8 ms | Pass |
| ramp | 25 | 25 s | 5 | 125/125 | 8.9 ms | 94.2 ms | Pass |
| ramp | 100 | 25 s | 20 | 500/500 | 6 ms | 8.3 ms | Pass |
| ramp | 250 | 25 s | 50 | 1250/1250 | 4.7 ms | 6.6 ms | Pass |
| ramp | 500 | 25 s | 100 | 2500/2500 | 5.2 ms | 11.7 ms | Pass |
| ramp | 1000 | 25 s | 200 | 5000/5000 | 4.7 ms | 136.3 ms | Pass |
| ramp | 2000 | 25 s | 400 | 10000/10000 | 4.4 ms | 13.4 ms | Pass |
| ramp | 4000 | 25 s | 800 | 19872/20000 | 26.3 ms | 140.8 ms | Miss |
| refine | 3000 | 25 s | 600 | 15000/15000 | 9.4 ms | 92.3 ms | Pass |
| sustain | 3000 | 100 s | 600 | 59992/60000 | 9.3 ms | 93.9 ms | Pass |
| burst | 10 | <0.1 s | Burst | 10/10 | 9.4 ms | 9.4 ms | Pass |
| burst | 25 | <0.1 s | Burst | 25/25 | 19.8 ms | 20.1 ms | Pass |
| burst | 50 | <0.1 s | Burst | 50/50 | 43.1 ms | 44.4 ms | Pass |
| burst | 100 | 0.1 s | Burst | 100/100 | 142 ms | 142.9 ms | Pass |
| recovery | 25 | 25 s | 5 | 125/125 | 6.2 ms | 12.5 ms | Pass |

The first measurement sustained **3,000 active users** at **599.9 correct requests per second**, with at most 128 requests in flight. The first failed ramp step was 4,000 users.

The gateway returned 403 before the controlled debit could dispatch and 503 on collection and webhook probes. After the restart the deployment was still locked. Across all phases there were 114,559 correct read responses and 114,559 new audit rows. No test wallet changed and no payment orders, reservations or provider events appeared. The job verified cleanup and shut down the temporary services.

This experiment measures short, signed-in read traffic. Sessions are staggered. A group of simultaneous purchases, a cellular network, the production reverse proxy, a separately hosted ledger and a real provider each impose different constraints. These measurements cannot establish a safe customer cap or authorize a pilot.

## Independent repeat with a higher generator limit

The 128-slot run left 128 of 20,000 scheduled arrivals unsent at 4,000 users. This was 0.64%, above the 0.5% budget. Eight of 60,000 were also unsent at 3,000 users, within budget. None of the admitted requests returned an application error. Timing percentiles cover correct responses, so they cannot stand in for the completion rate.

The [repeat job](https://github.com/brianlupao123/hot-recharge-private-staging-c9/actions/runs/50802808161) used snapshot `13a5f351d0636139639656d6d9720249b4bcb514` and a fresh private VM. I doubled only the generator concurrency allowance to 256, left the application and pass criteria unchanged and ran sustained phases for 100 seconds each. The generator stops increasing load after the first miss. Use `--confirm` to reproduce this mode.

| Active users | Offered req/s | Scheduled | Correct | Unsent | Peak in flight | p95 | p99 | Result |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 3000 | 600 | 60000 | 59972 | 28 | 256 | 10.9 ms | 293.4 ms | Pass |
| 4000 | 800 | 80000 | 80000 | 0 | 78 | 13.4 ms | 48.3 ms | Pass |
| 5000 | 1000 | 100000 | 96796 | 3204 | 256 | 318.3 ms | 335.8 ms | Miss |

At 4,000 users the gateway returned all 80,000 correct responses. At 5,000 users the driver reached its limit of 256 requests in flight and left 3,204 requests unsent. Only 96.796% of scheduled requests completed. All requests that reached the gateway were correct. The gateway, driver and database shared the same two logical CPUs and 7,776 MiB of memory. This test cannot isolate the gateway's capacity. The change in latency between the two 3,000-user tests also warrants repeating the measurements.

The second hosted experiment produced 236,903 correct reads and 236,903 audit records. The pause survived restart with no new orders, provider events, reservations or changed balances. Both hosted experiments completed their recovery checks and shut down. This job took 398 seconds. Total measured job time including the first startup failure was 14 minutes 15 seconds. No further runner jobs were started.

All three jobs used a private staging repository and disposable services. Neither hosted experiment measured concurrent real-money purchases, the public gateway, a production database or long-term traffic. The results apply to the tested read mix on these particular runners.

## Regression checks

The local project gate including the web build passed 123 server and 36 mobile tests with no skips. All five harness tests passed. After the Linux helper change the server test type check and local locked smoke run were repeated.

## Local environment and controls

- The application source was `21fa00b949499634cd9ea4c4e44db473e74122c8`. The Checkpoint 9 changes add deployment tests, build checks and documentation. The application at that revision was compiled locally and served by a separate gateway process. The gateway, load generator and database shared one Windows workstation with two physical cores, four logical processors, 8,073 MiB of memory and 834 MiB free at the start of the measured run.
- The only listener for test traffic was `https://127.0.0.1:34493`. It served the Expo production web entry and the compiled Express app. The harness supplies HTTPS directly and omits the public reverse proxy, push socket and live recovery worker. Both the web entry and individual responses were checked. No existing deployment or hosted ledger was targeted.
- The gateway used production restrictions, an isolated session secret, one synthetic operator, no real credentials, a loopback carrier address, no approved policy and `HOT_PILOT_ENABLED=false`. Purchases were also paused in the database. The test operator received HTTP 403 with `PILOT_LOCKED` before dispatch. Payment initiation and both merchant webhooks returned 503. The checks passed both before load and after restarting the app.
- PostgreSQL 16.15 applied all five migrations. Database TLS 1.3 was verified. The fixture asserted `fsync`, synchronous commit and full-page writes. All 40,000 account rows were checked against expected balances after testing. The gateway, temporary keys and database were removed at the end.
- The [manual-only staging workflow](../.github/workflows/locked-capacity.yml) requires a private repository. It runs the same workload in a fresh job and binds to loopback. Hosting on the intended production infrastructure is still outstanding.

## Workload and local results

These are application-level HTTPS requests with 10,000 synthetic users and 100,000 historical transactions. Each active user makes one request every five seconds. A complete 25-second cycle contains one wallet balance, one 10-row history, one payment-method check, one analytics summary and one tariff estimate per user. Test sessions are signed with the isolated secret. Login is measured separately. Asset downloads, mobile rendering and public internet latency are excluded.

The scheduler includes start delays in latency and counts dropped requests against success. Latencies are nearest-rank values for successful calls. The local traffic driver caps in-flight requests at 128. A simultaneous burst starts all requests together.

| Phase | Active users | Duration | Requests/s | Correct / planned | p95 | p99 | Result |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ramp | 25 | 25 s | 5 | 125/125 | 122.4 ms | 246.3 ms | Pass |
| ramp | 100 | 25 s | 20 | 500/500 | 1319 ms | 1812.5 ms | Miss |
| refine | 62 | 25 s | 12.4 | 310/310 | 266.4 ms | 392.3 ms | Pass |
| sustain | 62 | 100 s | 12.4 | 1240/1240 | 913.9 ms | 1808.3 ms | Miss |
| sustain | 25 | 100 s | 5 | 500/500 | 101.4 ms | 316.1 ms | Pass |
| recovery | 25 | 25 s | 5 | 125/125 | 81 ms | 266.1 ms | Pass |

The 62-user short sample passed but its 100-second sample did not. During the longer 62-user test, the analytics p95 was 1,291.5 ms. The gateway pool reached 20 connections and the generator's p95 scheduling delay was 48.4 ms. These observations warrant profiling SQL, connection waits, disk writes, event loop delay and generator capacity on separate machines before tuning. A single local run cannot isolate the bottleneck.

| Burst | Correct / planned | p95 | Result |
| --- | ---: | ---: | --- |
| Cold 10 | 10/10 | 1783.3 ms | Miss |
| 10 | 10/10 | 1338.2 ms | Miss |
| 25 | 25/25 | 2410.3 ms | Miss |
| 50 | 50/50 | 1159.9 ms | Miss |
| 100 | 100/100 | 2006.5 ms | Miss |

All **2,995** measured reads were correct and **2,995** audit rows were added. Recovery after the bursts passed. No new payment orders, reservations or provider events appeared. No wallet balance changed. A separate login sample completed 15 successive synthetic sign-ins from one address. The sixteenth request returned 429 at the configured per-address limit. This test does not establish total sign-in capacity. Shared addresses on a mobile network deserve a separate test.

## Separate financial simulation

The [financial benchmark](../server/tests/perf/financialConcurrencyBenchmark.ts) used a second disposable database with verified TLS and strictly simulated carrier responses. Its local HTTP helper, database access and mock gateway are separate from the locked deployment. The simulation exercised 24 workers, 12 accounts and 264 operations. The test now checks each distinct reference, intended user, expected outcome, amount, debit and refund flags, including repeated submissions.

| Workload | Count | Throughput | p95 |
| --- | ---: | ---: | ---: |
| Authenticated reads | 120 | 30.83/s | 3,016.8 ms |
| Recharge submissions with retries | 120 | 14.47/s | 2,546.58 ms |
| Simulated webhook notifications with duplicates | 24 | 31.68/s | 728.67 ms |

There were 108 distinct orders. Of these, 100 were delivered and eight were refunded. The recovery cycle refunded four simulated timeouts. The second cycle made no further change. There were zero order mismatches, unexpected HTTP 5xx responses, duplicate debits, missing credits, balance violations, deadlocks, open recovery exceptions or pending events or transactions. Simulated delivery throughput cannot predict the throughput of a live HOT or merchant integration.

## Reproducing the experiment

Use Node, installed locked dependencies, OpenSSL and PostgreSQL 16 binaries. On Linux set `PG_BIN_DIR` to the PostgreSQL 16 bin directory. Start at the repository root in a clean shell. Never supply an external database. Each command must succeed before continuing. Reserve port 34493 for this run.

~~~powershell
$testWeb = Join-Path $env:TEMP ('hot-web-' + [guid]::NewGuid())
$env:TEST_POSTGRES_URL = $null
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:EXPO_PUBLIC_APP_ENV = 'production'
$env:EXPO_PUBLIC_API_URL = 'https://127.0.0.1:34493'
$env:EXPO_PUBLIC_WS_URL = 'wss://127.0.0.1:34493'
npm.cmd --prefix server run build
Push-Location mobile
.\node_modules\.bin\expo.cmd export --clear --platform web --max-workers 1 --output-dir $testWeb
node scripts/verify-web-origin.cjs $testWeb
Pop-Location
node --test scripts/locked-capacity/traffic.test.cjs
node scripts/locked-capacity/run.cjs $testWeb
Push-Location server
node --require ./tests/setup.cjs --require ts-node/register/transpile-only tests/perf/financialConcurrencyBenchmark.ts
Pop-Location
~~~

Use a separate export outside any public deployment directory. Release builds clear Metro and validate the embedded origin. The initial local export reused a cached public URL and was rejected before startup. A cold burst in the first smoke check also exceeded 500 ms. The report now records cold timing separately and still requires correct cold responses. The first large fixture took longer than the gateway pool idle timeout. The harness now checks the verified connection at startup, before populating history.

## Before any live decision

1. Deploy privately on the intended infrastructure with the deployment switch off, database pause on, provider egress blocked, no live credentials and no shared ledger. Verify the revision and domain before testing. Keep the public project unchanged.
2. Repeat with separate traffic generators, a representative database and realistic phone-network timing. Measure cold starts, concurrent sign-ins, prolonged peak load and soak, burst recovery and database failover. Include provider sandbox latency and review limits before deriving an operator cap. Repeat the measurements before using any result as an operating threshold.
3. Complete the [device and operations checklist](20_CODEX_CHECKPOINT_8_DEPLOYMENT_READINESS.md) and [finance and compliance review](19_CODEX_CHECKPOINT_7_CONTROLLED_PILOT.md). A load-test pass does not authorize real spending.
