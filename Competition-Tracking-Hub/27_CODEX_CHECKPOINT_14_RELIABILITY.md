# Checkpoint 14 · Wallet consistency, latency and recovery

**Keep live transactions blocked.** Tests used synthetic data, simulated payments and disposable local ledgers. No deployment, merchant call or funded transaction took place. The [Checkpoint 13 report](25_CODEX_CHECKPOINT_13_LOCAL_ENDURANCE.md) gives the earlier results.

## The missing order

The initial Checkpoint 13 burst produced 99 deliveries, eight refunds and one missing expected order amid read errors and seven unexpected server failures. The old logs lack that request's reference, phase and dispatch count. Its exact historical cause remains unproven.

We reproduced a specific defect on the original code. A forced connection failure began at checkout for the wallet debit and continued through cleanup. The service had already claimed the reference in a separate transaction. No debit, order or provider call existed, but a retry was blocked. Repeating the injection against a disposable TLS PostgreSQL instance showed the difference.

| Fault at debit checkout | Before | After |
| --- | --- | --- |
| First response | HTTP 500 | HTTP 503, `LEDGER_BUSY`, `PRE_DISPATCH` |
| Claim / order / simulated dispatches | Yes / no / 0 | No / no / 0 |
| First balance change | USD 0 | USD 0 |
| Same reference after recovery | HTTP 409, no dispatch, USD 0 | HTTP 200, one dispatch, USD −2 |

## Changes and safety checks

- A direct wallet purchase checks for a matching replay. The claim, debit and order then commit in a single PostgreSQL transaction or one JSON snapshot. A competing claim cannot be overwritten. Replays check owner, payload and expiry. A separate transition still arms each order before dispatch.
- A confirmed busy checkout before debit permits retry with the **same** reference. A lost commit acknowledgement retains any recorded claim and hold. Recovery may refund an unarmed order once after lease expiry. A possibly dispatched order awaits provider confirmation. The pool never retries payment SQL or provider calls.
- PostgreSQL gives a returning warm connection to the oldest waiter even while new TLS connections are opening. The queue caps pending requests at 1,024, limits new handshakes to two at a time, enforces the configured deadline and rejects new requests during shutdown. A failed rollback discards the connection. The profiler measures the entire wait.
- The TLS rehearsal initially rejected an untrusted certificate but failed its diagnostic check because checkout returned a generic error. The handler now preserves a sanitized certificate error internally and excludes it from the retryable busy response. The test still requires actual certificate rejection.
- JSON groups up to 32 adjacent writes of the same kind. Reads, peer stores, different write kinds and a group already in progress form boundaries. Each group applies changes in order to a private copy. All callers wait for the file replacement. A failed write discards that copy. Malformed files and files missing user or transaction lists fail closed. This queue coordinates one process only.
- The stress test checks each order **and** transaction against the original request, including owner, amount, currency, outcome, refund flags and dispatch count. It reconciles closing balances against actual orders and independently against the intended workload. A missing order and missing debit can no longer cancel each other out. It distinguishes expected timeout and duplicate-callback responses from unrelated failures and records synthetic reference, response code, phase, correlation ID and dispatch count.

## Financial stress

Each trial used 24 workers, 12 accounts, 120 reads, 120 submissions including 12 duplicates and 24 signed simulated callbacks for 12 deposits. Four immediate declines and four simulated timeouts resolved to eight refunds. A second recovery cycle had to do zero work. PostgreSQL used TLS 1.3, verified certificates, fsync, synchronous commits and full-page writes.

| Store and query mode | Pool | Read p95 ms | Submission p95 ms | Callback p95 ms | Delivered / refunded | Mismatches |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| PostgreSQL, default | 8 | 556.82 | 1,163.32 | 821.66 | 100 / 8 | 0 |
| PostgreSQL, default | 20 | 522.04 | 1,573.13 | 327.53 | 100 / 8 | 0 |
| PostgreSQL, prepared | 8 | 808.99 | 1,164.85 | 535.12 | 100 / 8 | 0 |
| PostgreSQL, prepared | 20 | 720.66 | 1,218.03 | 578.45 | 100 / 8 | 0 |
| JSON, before grouping | — | 1,263.58 | 5,735.79 | 1,342.29 | 100 / 8 | 0 |
| JSON, first grouping pass A | — | 927.71 | 8,106.63 | 3,178.01 | 100 / 8 | 0 |
| JSON, first grouping pass B | — | 819.95 | 11,172.59 | 3,183.93 | 100 / 8 | 0 |
| JSON, including deliveries A | — | 3,594.02 | 9,416.04 | 2,122.46 | 100 / 8 | 0 |
| JSON, including deliveries B | — | 571.95 | 2,653.48 | 2,690.49 | 100 / 8 | 0 |
| PostgreSQL, default repeat | 20 | 750.72 | 2,544.39 | 549.03 | 100 / 8 | 0 |
| PostgreSQL, prepared repeat | 8 | 605.05 | 1,500.07 | 895.83 | 100 / 8 | 0 |

All 11 trials above reconciled. Each recorded 108 distinct orders and exactly one simulated dispatch per order. Every trial confirmed 100 successful transactions and 12 credited accounts. No missing order or transaction, unexpected response, balance violation, duplicate dispatch or unresolved recovery work was observed. PostgreSQL recorded zero deadlocks and checkout failures. Three duplicate callbacks across two runs received a specific in-progress response and the counterpart confirmed each deposit.

**Burst latency remains variable.** The 24-worker bursts exceeded the 500 ms read target used for the paced hold below. The last two JSON trials above each recorded six snapshot replacements during reads and 362 during submissions, including audit traffic. Counts use the phase at write start. A separate test verified two adjacent debits share a write, a peer read separates the next debit, and a failed group leaves the file, claims and balance untouched. Whole-file replacement remains expensive. Keep JSON for local testing and preview.

## Locked PostgreSQL endurance and restore

Two local production-mode gateways used eight connections each, prepared queries and verified TLS. PostgreSQL 16.15 held 10,000 synthetic users, 40,000 stock accounts and 100,000 history rows. The load generator, database and gateways shared a Windows laptop with four logical CPUs and 8,073 MiB of RAM. The run log identifies base commit `89366cf77b296c116d5c8c2933bf87ef04519448` because the candidate was uncommitted. The endurance run preceded the later JSON grouping and TLS error classification changes.

**All 12 minutes passed.** Twenty-five signed-in sessions sent five reads per second in total. Every minute required at least 99.5% successful reads, correct responses, p95 ≤ 500 ms and p99 ≤ 1,500 ms. Latency runs from scheduled arrival. Timeouts and missed starts count against success. The HTTP deadline remained five seconds.

| Minute | Completed / planned | p95 ms | p99 ms |
| ---: | ---: | ---: | ---: |
| 1 | 300 / 300 | 103.1 | 254.7 |
| 2 | 300 / 300 | 51.2 | 208.5 |
| 3 | 300 / 300 | 120.9 | 223.5 |
| 4 | 300 / 300 | 27.6 | 31.4 |
| 5 | 300 / 300 | 322.3 | 446 |
| 6 | 300 / 300 | 166.7 | 418.8 |
| 7 | 300 / 300 | 110.6 | 236.8 |
| 8 | 300 / 300 | 70.1 | 286.6 |
| 9 | 300 / 300 | 31 | 69.2 |
| 10 | 300 / 300 | 61.8 | 235.3 |
| 11 | 300 / 300 | 80.4 | 214.2 |
| 12 | 300 / 300 | 38.8 | 219.2 |

- All 3,600 scheduled hold reads passed. The two prior local holds passed 8/12 and 7/12 minutes. The maximum per-minute p95 checkout wait was 0.3 ms. No checkout failed. The slowest minute recorded 12.434 seconds of aggregate PostgreSQL WAL write time. Host and storage variation prevent attributing the whole improvement to code changes.
- The 24 simultaneous sign-ins produced 15 successes, nine quota responses and no timeouts. Successful sign-in p95 was 2,622 ms.
- Ten-second probes at 50, 100 and 250 sessions completed 100, 200 and 500 reads respectively. One remaining gateway served 125/125 reads. Before cutover, all 4,525 successful reads matched distinct audit IDs.
- Backup took 6.156 s and restore took 22.416 s. All 15 table fingerprints matched. With the original database unavailable, both gateways stayed alive and returned 503 for readiness and recharge. The planned cutover took 45.550 s. The restored system stayed paused, rejected payment traffic, had unchanged balances and served 300/300 audited reads at p95 466 ms and p99 1,172.2 ms. The harness closed both gateways and removed both clusters.

The sustained result covers this read mix for twelve minutes. The probes measure short bursts. No funded transactions ran during cutover. This exercise establishes neither a production user limit nor a recovery point for concurrent payment writes.

## Verification record

| Check | Result |
| --- | --- |
| Full gate with offline web build | Six stages passed, including both TypeScript checks, web gateway verification and the download page and QR asset checks. |
| Server | 190/190 passing, zero skipped. This includes 16 new checks counted by the Node test runner. |
| Mobile | 36/36 passing, zero skipped. |
| Independent payment checks | 29/29, comprising 12 PostgreSQL, 12 JSON and five mobile checks. |
| Mobile-to-ledger round trips | 10/10, five per store. Each store ended at USD 4 from USD 10 after six simulated provider calls and two status lookups. |
| Capacity and recovery harness | 17/17. |
| Local TLS provider | 6/6. Accepted, declined, lost acknowledgement, late decline, non-JSON and unavailable each sent one simulated POST. |
| TLS rehearsal after correction | Two locked boots passed. Verified trusted and untrusted certificates, revision mismatch, origin denial, disabled collections and degraded readiness. |
| Queue experiment | Five alternating pairs with a simulated 200 ms stall. The median of per-run p95 waits for independent arrivals was 221.3 ms with two occupied slots and 34.9 ms with spare capacity enabled. Each run performed 168 writes. This isolates the existing queue behavior. |

The gate first passed at 189 server tests. The separate TLS rehearsal then caught the lost diagnostic. The final gate included the additional certificate regression. The 17 harness tests, six carrier simulations and queue experiment preceded that diagnostic fix. The 12-minute read test and all 11 financial trials in the main table used synthetic traffic. No dedicated cloud trial, physical-device run, merchant sandbox or million-account benchmark was performed here.

Two further stress runs and the independent and round-trip suites passed after the certificate fix. The independent scripts recorded unchanged source digest `ff074b619ba4237f8866aa015272fde78c488916ac59436e8b49f2c31ef72405` across the final checks.

| Final rerun | Read p95 ms | Submission p95 ms | Callback p95 ms | Delivered / refunded | Mismatches |
| --- | ---: | ---: | ---: | ---: | ---: |
| JSON | 967.06 | 2,569.57 | 1,228.28 | 100 / 8 | 0 |
| PostgreSQL, prepared, 8 connections | 1,192.28 | 1,150.07 | 335.29 | 100 / 8 | 0 |

Across **13/13 reconciled stress trials** (seven PostgreSQL and six JSON), the synthetic workload covered 1,404 distinct orders across isolated runs, 1,300 deliveries, 104 refunds and 156 deposits. All 1,404 orders had exactly one simulated dispatch. The final stress timings still warrant an isolated load test before a pilot.

## Local reproduction

Use installed dependencies, PostgreSQL 16 binaries and a session configured for the approved web export origin. Run jobs serially from the repository root. The original independent checks are separate local evidence scripts. The full gate discovers the legacy suite, integration, unit and guard tests. The TLS and financial stress harnesses run separately.

```powershell
$env:TEST_POSTGRES_URL = $null
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:HOT_TEST_SERIAL = '1'
powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild
npm.cmd --prefix server run build
node --test scripts/locked-capacity/traffic.test.cjs scripts/locked-capacity/resilience.test.cjs scripts/locked-capacity/compare-trials.test.cjs
node scripts/verify-payment-roundtrip.cjs
node scripts/locked-capacity/provider-simulator.cjs
node scripts/verify-pilot-tls.cjs --rehearse
node scripts/locked-capacity/queue-latency.cjs
node scripts/locked-capacity/run.cjs --local-endurance
Push-Location server
try {
  node --require ./tests/setup.cjs --require ts-node/register/transpile-only tests/perf/financialConcurrencyBenchmark.ts --json
  foreach ($size in 8,20) {
    $env:PG_POOL_MAX = "$size"
    foreach ($prepared in 'false','true') {
      $env:PG_PREPARED_LEDGER_QUERIES = $prepared
      node --require ./tests/setup.cjs --require ts-node/register/transpile-only tests/perf/financialConcurrencyBenchmark.ts
      if ($LASTEXITCODE) { throw 'Financial benchmark failed' }
    }
  }
} finally { Pop-Location }
```

## Before any live transaction

1. Keep the pilot and external collections off. Preserve ledger and provider evidence for any earlier unresolved reference. Reconcile it before considering a retry. Never delete a pending claim or submit a fresh key to clear uncertainty.
2. Rehearse on an approved isolated PostgreSQL target with a separate load generator. Repeat the sustained hold and outage drill under realistic storage contention. Measure simultaneous wallet submissions, confirmations and recovery against agreed latency targets. Confirm no duplicate dispatch, unaccounted debit, lost credit, unmatched audit or unresolved hold.
3. Validate a signed build on supported physical devices, including connectivity loss after confirmation, restart, duplicate taps and session expiry. Exercise each intended provider through an approved merchant sandbox, including signed callbacks and reconciled settlement. This checkpoint used simulations only.
4. Require a separate release decision for a named operator, funded limits, monitoring, a working pause control and a reconciliation owner. The local results do not authorize a payment.
