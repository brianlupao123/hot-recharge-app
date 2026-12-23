# Checkpoint 12 · Private capacity and recovery

**Keep real transactions on hold.** **500 active read sessions met the five-minute criteria on two separate runners, A and C.** Each scheduled 100 reads per second. The highest completed adaptive holds were 500 sessions in A and 2,000 in the B repeat. These are bounded read tests. They cannot demonstrate a production capacity limit or authorize a live payment.

The initial B runner seeded one million accounts in 90.583 seconds and hit a five-second request timeout before the locked preflight completed. No measured phase, balance verification or recovery result is credited to it. Its log does not identify the exact request that timed out. The B repeat used a fresh runner, the identical build and the original deadlines.

## Changes in this checkpoint

The PostgreSQL path for an isolated signed-in read no longer round-trips a one-row JSON recordset or sorts and joins its own input. It still updates the shared quota and resolves the wallet in a single statement. Concurrent requests use the existing batching path. Both paths keep authorization, customer scoping and committed audit checks. Neither replays a purchase.

The optional `PG_PREPARED_LEDGER_QUERIES=true` setting enables per-connection statement reuse for frequent PostgreSQL operations, including analytics, default history, quotas for authenticated reads, audit inserts and the payment control lookup. Only fixed SQL shapes have names. Customer IDs, wallet data and filters remain bound parameters. There is no shared result cache. Enable this only on a verified direct or session-affine connection. The default is off for compatibility. The trials used this option with eight connections per gateway and no database proxy. Production settings remain unchanged.

The [locked workflow](../.github/workflows/private-capacity.yml) requires an explicit manual dispatch on a private repository. It has read-only repository permissions, a 17-minute timeout and three-day retention for aggregate results. The [harness](../scripts/locked-capacity/resilience.cjs) records pool delays, generator lag, rejected and unsent reads, audit IDs matched by count, payment locks, and restore checks. The [offline checker](../scripts/locked-capacity/compare-trials.cjs) recomputes the pass conditions from the two trial logs and rejects a repeated copy of the same log.

## What the trial measured

Each private runner hosted two gateway processes, the load driver and disposable PostgreSQL 16 on the same two-CPU Linux VM. The driver used verified HTTPS on loopback and alternated the gateways. The database used TLS 1.3, fsync, synchronous commit and full-page writes. The pilot switch was disabled, purchases were paused, and there was no pilot release. No live carrier or payment credentials were used. The public repository, existing gateway and live ledger were untouched.

Per trial there were one million synthetic registered customers, four million wallet rows and 100,000 historical transactions. Ten thousand customers had ten prior purchases each. The driver rotated pre-authenticated reads of wallet balance, history, payment availability, analytics and electricity estimates, once per session every five seconds. This traffic model excludes real payments, large individual histories, mobile networks, geographic latency and customer acquisition bursts.

Each ten-second ramp tested one level from 500 to 5,000 sessions. The sustained test tried 1,000 sessions first. A five-minute pass led to 2,000. A miss led to 500 and, if needed and time permitted, 250. Each failed hold ended at its first failed minute. A budget of ten hold minutes reserved time for a restore. A short ramp alone cannot establish a sustained limit. The one-gateway phase lasted 25 seconds after planned removal of the other process.

A passing minute requires at least 99.5% correct scheduled reads, p95 no higher than 500 ms, p99 no higher than 1,500 ms and zero invalid responses, authorization errors or throttled reads. Latency includes scheduling delay for correct reads. The driver counts starts over a second late or above 256 in flight as unsent misses. Five consecutive passing minutes are required for a level. To report a repeated level, both complete trials must pass at that exact load.

## Measured reads

| Trial | Phase | Sessions | Correct / scheduled | Unsent | p95 ms | p99 ms | Result |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| A | ramp | 500 | 1,000 / 1,000 | 0 | 146.4 | 221.6 | Pass |
| A | ramp | 1,000 | 2,000 / 2,000 | 0 | 284.5 | 529.8 | Pass |
| A | ramp | 2,000 | 4,000 / 4,000 | 0 | 220.2 | 542.5 | Pass |
| A | ramp | 3,000 | 6,000 / 6,000 | 0 | 171.8 | 229.6 | Pass |
| A | ramp | 4,000 | 7,978 / 8,000 | 22 | 136.6 | 307.5 | Pass |
| A | ramp | 5,000 | 9,885 / 10,000 | 115 | 216.7 | 309 | Miss |
| A | hold-1 | 1,000 | 12,000 / 12,000 | 0 | 503.8 | 814.6 | Miss |
| A | hold-1 | 500 | 6,000 / 6,000 | 0 | 174.1 | 370.8 | Pass |
| A | hold-2 | 500 | 6,000 / 6,000 | 0 | 195.5 | 324.9 | Pass |
| A | hold-3 | 500 | 6,000 / 6,000 | 0 | 113.7 | 188.3 | Pass |
| A | hold-4 | 500 | 6,000 / 6,000 | 0 | 202.3 | 332.6 | Pass |
| A | hold-5 | 500 | 6,000 / 6,000 | 0 | 117.8 | 219.1 | Pass |
| A | one-gateway | 500 | 2,500 / 2,500 | 0 | 102.9 | 170.6 | Pass |
| B repeat | ramp | 500 | 1,000 / 1,000 | 0 | 5 | 6.8 | Pass |
| B repeat | ramp | 1,000 | 2,000 / 2,000 | 0 | 142.8 | 221.5 | Pass |
| B repeat | ramp | 2,000 | 4,000 / 4,000 | 0 | 4.3 | 26 | Pass |
| B repeat | ramp | 3,000 | 6,000 / 6,000 | 0 | 3.8 | 16.3 | Pass |
| B repeat | ramp | 4,000 | 8,000 / 8,000 | 0 | 4.8 | 16.8 | Pass |
| B repeat | ramp | 5,000 | 10,000 / 10,000 | 0 | 7.2 | 23.8 | Pass |
| B repeat | hold-1 | 1,000 | 12,000 / 12,000 | 0 | 3.2 | 3.8 | Pass |
| B repeat | hold-2 | 1,000 | 12,000 / 12,000 | 0 | 3.1 | 3.9 | Pass |
| B repeat | hold-3 | 1,000 | 12,000 / 12,000 | 0 | 3.1 | 4.2 | Pass |
| B repeat | hold-4 | 1,000 | 12,000 / 12,000 | 0 | 3.1 | 3.9 | Pass |
| B repeat | hold-5 | 1,000 | 12,000 / 12,000 | 0 | 3 | 3.6 | Pass |
| B repeat | hold-1 | 2,000 | 24,000 / 24,000 | 0 | 2.6 | 5.9 | Pass |
| B repeat | hold-2 | 2,000 | 24,000 / 24,000 | 0 | 2.6 | 5.5 | Pass |
| B repeat | hold-3 | 2,000 | 24,000 / 24,000 | 0 | 2.7 | 5.9 | Pass |
| B repeat | hold-4 | 2,000 | 24,000 / 24,000 | 0 | 2.7 | 5.2 | Pass |
| B repeat | hold-5 | 2,000 | 24,000 / 24,000 | 0 | 2.7 | 6.5 | Pass |
| B repeat | one-gateway | 1,000 | 5,000 / 5,000 | 0 | 3.1 | 4.1 | Pass |
| C | soak-1 | 500 | 6,000 / 6,000 | 0 | 207.6 | 434.2 | Pass |
| C | soak-2 | 500 | 6,000 / 6,000 | 0 | 305.8 | 538.2 | Pass |
| C | soak-3 | 500 | 6,000 / 6,000 | 0 | 149.4 | 273.6 | Pass |
| C | soak-4 | 500 | 6,000 / 6,000 | 0 | 149.8 | 249.1 | Pass |
| C | soak-5 | 500 | 6,000 / 6,000 | 0 | 242.1 | 419.4 | Pass |

## What limited the result

The A runner sustained 500 sessions with 30,000/30,000 correct reads. The worst one-minute p95 was 202.3 ms and p99 was 370.8 ms. It completed all 12,000 reads in minute one at 1,000 sessions, but p95 was 503.8 ms. That exceeds the 500 ms target. The same runner passed a short 4,000-session ramp, illustrating why the short tests alone are misleading. Its 5,000-session ramp missed 115 starts.

The replacement B runner completed 60,000/60,000 reads over five minutes at 1,000 sessions and 120,000/120,000 at 2,000. The worst minute at 2,000 had p95 of 2.7 ms and p99 of 6.5 ms. B never held 500 sessions for five minutes. The two adaptive tests alone had no common passing level. The 2,000-session result was seen on only one runner.

On the failed 1,000-session minute in A, generator lag p95 was 1.8 ms and database connection checkout wait p95 was at most 0.5 ms on either gateway. The longest observed connection hold was 562 ms. In B's five minutes at 1,000, the largest per-gateway p95 hold was 0.4 ms. A slow checkout queue does not explain the full delay. PostgreSQL execution, WAL flush times, the gateway queues, VM allocation and storage variability need direct measurement. This experiment cannot identify one cause or predict performance on dedicated hosts.

Removing one gateway left A serving 2,500/2,500 reads at 500 sessions and B serving 5,000/5,000 at 1,000 sessions. Each removal observation lasted only 25 seconds. Neither measured a real load balancer or an unexpected gateway crash.

## Fixed confirmation

[Trial C](https://github.com/brianlupao123/hot-recharge-private-staging-c9/actions/runs/50873914778) repeated exactly 500 sessions for five consecutive minutes on a fresh VM with the same one-million-account fixture, session cadence, locked gateways, pool limits, latency thresholds and payload checks. It skipped the ramps, planned gateway removal and backup drill. The load histories therefore differed. The final confirmation completed 30,000 of 30,000 scheduled reads, with 30,000 matching audit IDs. Its worst minute recorded p95 of 305.8 ms and p99 of 538.2 ms. Preflight and post-load verification showed zero balance changes, no pilot release and disabled payments. GitHub marked the overall C job **cancelled** at 420 seconds. The job annotation confirmed the seven-minute limit was reached. Its listed steps, including the entire five-minute test and artifact upload, each reported success. The downloaded log includes the final ledger checks and zero remaining gateways and clusters. The offline checker validated all five minutes. This is a verified load measurement with a cancelled workflow status. It does not establish a safe real-money limit.

The [fixed confirmation workflow](../.github/workflows/private-confirm.yml) had a seven-minute cap. Its private revision `9d07f73b9e56e31e1bd0bb5bb83e2cebb66307c7` added that workflow and changed only the run and resilience drivers. The Git tree ID for the entire server directory was identical across both private revisions, `22f532291693fc4adf0042e6f3e6bd9d9ffca175`. The gateway, traffic generator and fixture files were unchanged.

## Locked recovery

| Trial | Login p95 ms | Matched IDs / correct reads | Backup s | Restore s | Tables matched | Cutover s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A | 266 | 75,363 / 75,363 | 6.629 | 44.945 | 15 | 1.328 |
| B repeat | 243 | 216,000 / 216,000 | 4.639 | 36.262 | 15 | 0.776 |

Each trial accepted 15 and throttled nine of 24 simultaneous logins from one address. Login bursts behind shared carrier addresses need their own evaluation. Each successful measured read matched exactly one successful audit record by response ID. The audit check and read latency check are independent.

With traffic quiescent, the test restored a full backup and compared all table counts and fingerprints. Both gateways stayed alive after the primary shut down. Readiness and recharge returned 503 before dispatch. The cutover timer starts with a pre-restored standby, and includes shutdown, process restart and verification. Both processes reported the pilot disabled, rejected debit with 403 and collections and callbacks with 503. Zero balances changed and no new orders, provider events, reservations or pilot release appeared. Both runs closed all test gateways and clusters. No managed replication or automatic failover was tested.

## Local checks on the candidate

| Check | Result |
| --- | --- |
| Full release gate including offline web export | All six steps passed. Server 139/139, mobile 36/36, zero skips. TypeScript, web origin and download assets passed. |
| Server rerun | 139/139 again, zero skipped, with the eight-connection pool limit and prepared query setting in the environment. Tests that construct an explicit configuration retain their fixture settings. |
| Focused tests | 13/13, included in the server suite. Covers single and grouped reads sharing limits, all four analytics date-filter shapes, customer isolation, updated balances, pause visibility and audit persistence. |
| Independent payment checks | 29/29 across 12 JSON, 12 PostgreSQL and five mobile checks. Both server checks confirmed unchanged source. |
| Mobile-to-ledger scenarios | 5/5 on each store, same final synthetic balance. |
| Test tooling | 12/12 load harness checks and three additional offline comparison tests passed. |
| Loopback provider and TLS rehearsal | Six simulated provider responses over TLS 1.3. Each made one simulated POST. Two locked boots and five readiness reports. Untrusted certificate, anonymous debit and collection rejected. |
| Trial smoke fixture | 25/25 correct with 25 matched audits. All 15 tables matched. Two processes blocked during outage. Locked restart verified in 6.162 s. |

The [paired SQL comparison](../scripts/locked-capacity/compare-plans.cjs) alternated the first reader for each customer, warmed up both sessions, then compared 160 pairs of analytics calls. Both sessions used the same synthetic PostgreSQL database with 1,000 users and 10,000 transactions. All results matched. A preliminary run reduced p95 from 11.4 ms to 2.5 ms. The checked-in repeat went from 6.8 ms to 2.2 ms and was faster in 159/160 pairs. The connection reported five custom plans and 167 generic plan uses including warm-up. These serial measurements do not isolate the impact of statement reuse on the entire cloud workload.

The local financial simulation used 24 workers for 264 operations including retries, duplicate callbacks, declines and timeouts. Of 108 unique orders, 100 were delivered and eight refunded. No duplicate debit, missing credit, incorrect final balance, order mismatch, unexpected 5xx, deadlock or unresolved recovery item was found. The second recovery cycle made no additional changes. Read p95 was 2,292.41 ms, submission p95 was 1,086.05 ms and callback p95 was 467.64 ms. These figures describe a short synthetic exercise, with slow tail latencies. They cannot predict real payment throughput. Counts across test groups overlap.

## Evidence and runner budget

The deployment target was the existing private staging repository. Its 222-file tree matched the reviewed snapshot `3f3c6641a54fb1ce074977ce8e688ee0437c1870`. All 88 selected build, runtime and test files matched the local working tree after line ending normalization. The private snapshot was taken before the offline comparison tools and this report were added.

| Private job | Outcome | Seconds | Aggregate log SHA-256 |
| --- | --- | ---: | --- |
| [A](https://github.com/brianlupao123/hot-recharge-private-staging-c9/actions/runs/50868107862) | success | 624 | `2b4a6635fc75076f815b415fcea05171c06d74d6606f8159be82ef3595793c65` |
| [B initial](https://github.com/brianlupao123/hot-recharge-private-staging-c9/actions/runs/50868370406) | failure | 127 | `089d4a5080c0dbf84f13147882795abd093db2f7fff9d67f007e9e46aaaa662d` |
| [B repeat](https://github.com/brianlupao123/hot-recharge-private-staging-c9/actions/runs/50870562739) | success | 827 | `3ed46c26d495d014c89e69b84549776f32f4568296b64b782f1d4871291493f7` |
| [C fixed](https://github.com/brianlupao123/hot-recharge-private-staging-c9/actions/runs/50873914778) | cancelled | 420 | `e8e0439882bd4c17037d3f971b26a4a801c81ea1a3411f49d56cea5684c7a2f9` |

Total job time was 33 min 18 s. Rounding up separately gives 35 of 35 approved Linux runner minutes, including the preflight failure. These figures measure job time. Billing was not inspected. All four jobs ended. The final job also warned about the legacy Node runtime targeted by three workflow actions. Update and rehearse those actions before the next private run. The private snapshot remains available. The load tests used only disposable services.

## Reproduction and next decision

With the locked dependencies, PostgreSQL 16 tools, OpenSSL and a clean shell, run these from the repository root. Use only isolated stores. The full private load job requires explicit runner time approval. Each workflow invocation runs one trial.

~~~powershell
$env:TEST_POSTGRES_URL = $null
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:HOT_TEST_SERIAL = '1'
$env:EXPO_PUBLIC_APP_ENV = 'production'
$env:EXPO_PUBLIC_API_URL = 'https://hot-recharge-v3-gateway.onrender.com'
$env:EXPO_PUBLIC_WS_URL = 'wss://hot-recharge-v3-gateway.onrender.com'
powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild
npm.cmd --prefix server run build
node --test scripts/locked-capacity/traffic.test.cjs scripts/locked-capacity/resilience.test.cjs scripts/locked-capacity/compare-trials.test.cjs
node scripts/locked-capacity/compare-plans.cjs
node scripts/locked-capacity/run.cjs --capacity-smoke
node scripts/locked-capacity/compare-trials.cjs run-A/capacity.jsonl run-B2/capacity.jsonl run-C/capacity.jsonl
~~~

The last command expects the downloaded aggregate logs from the two completed recovery jobs and the fixed confirmation. The checker reports the full trials separately from the fixed hold. Verify matching server trees before comparing the fixed hold. Stop if a command fails. Read the individual phase results even if a job reports success.

Before a real-money pilot, use the intended deployment architecture with separate generator, gateway and database hosts. Collect database wait events, commit latency and gateway queue timings under a sustained mixed workload. Reproduce cold starts after bulk writes. Run for longer with realistic customer histories and carrier-network sign-ins. Repeat the same fixed loads on independent hosts and verify an operating margin after losing a replica. Do not adopt a short burst result as the pilot limit.

Require a managed failover and point-in-time restore with outstanding simulated orders, audit reconciliation after forced termination, and operator alert and rollback drills. Physical-device sign-off, approved provider-sandbox settlement and the [pilot authorization checks](19_CODEX_CHECKPOINT_7_CONTROLLED_PILOT.md) remain outstanding. No live transaction or change to the production switches is authorized by this record.
