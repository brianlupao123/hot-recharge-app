# Checkpoint 13 · Local latency, recovery and payment safety

**Keep real-money transactions disabled.** The owner selected local testing only. We made no cloud deployments, external builds, merchant sandbox calls or real payments. The existing gateway and its ledger were outside the test.

## What changed

- Direct PostgreSQL pools with prepared queries enabled and at least eight slots may start a third batch after a 12 ms wait. The extra batch requires an available connection or pool headroom and no waiting clients. It excludes keys in flight. Normal traffic still dispatches on the next event-loop turn. The admission and audit queues each cap at three concurrent statements. Acknowledgement still waits for the audit write.
- A successful PostgreSQL sign-in now clears attempts and records the login in one atomic SQL statement. For prepared queries, simultaneous IP requests with the same bucket, millisecond and one-minute deadline share a counter update. Every request still consumes its own count. Tests using two gateways verified counts 1–24, exactly 15 allowed, a separate global quota and reset at expiry.
- The local collection adapter can only return a simulated result. The order and any successful deposit now commit together. A second gateway cannot overwrite an order or credit the same payment twice. The server checks the pause flag inside the write and rejects mismatched purposes and invalid keys. A keyed tag binds a replay to the same payer and purpose. Old simulated orders without this tag or after a key rotation fail closed on replay. A client must retain its idempotency key across retries. A keyless request gets a new reference.
- Real collection adapters remain unavailable. A live integration would require durable intent before dispatch, authenticated callbacks, reconciliation, merchant approval and separate tests. The immediate simulation path must never dispatch to a network provider.

## Performance evidence

A controlled queue experiment held two statements for a simulated 200 ms and timed 40 independent arrivals. Across five alternating pairs the median of the per-run p95s fell from **229.6 ms to 34.7 ms**. All 168 writes per run were submitted once. This isolates a queueing mechanism. It cannot establish a production speedup.

The full workload used two local TLS gateways, PostgreSQL 16.15, durable commits, 8 connections per gateway, 10,000 synthetic users, 40,000 stock accounts and 100,000 history records. The driver and databases shared a 4-logical-CPU Windows laptop with about 8 GiB of RAM. Each of 25 sessions requested one read every five seconds, rotating through balance, history, payment methods, analytics and estimates. No live checkout throughput was measured.

The first rehearsal timed out during a 24-login burst and closed before the hold. The test now records sign-in timeouts separately and still fails at the end if any occurred. Run A includes the new read queue. Run B also includes the sign-in changes. Both used the same five-second HTTP deadline. The gateway revision field identifies the base commit `81126c8eae1285742735dc9c587c49b4f75a2220` because the local candidate was uncommitted during testing.

A hold requires every minute to meet at least 99.5% success, p95 ≤ 500 ms, p99 ≤ 1,500 ms and the response checks. Timings start at scheduled arrival. The percentiles use successful responses. Timeouts, network failures and missed starts also count against success. Probe results never qualify a sustained level.

| Result | A | B |
| --- | ---: | ---: |
| Successful hold reads / 3,600 | 3,532 | 3,597 |
| Passing minutes / 12 | 8 | 7 |
| Minutes missing a target | 2, 4, 5, 10 | 1, 2, 10, 11, 12 |
| Accepted / throttled / timed out logins | 14 / 3 / 7 | 15 / 9 / 0 |
| Successful login p95 | 4,480 ms | 1,804 ms |
| Successful reads matched to unique audit IDs before cutover, including probes and one-gateway run | 4,457 / 4,457 | 4,522 / 4,522 |
| One gateway, 125 requests | 125 passed | 125 passed |
| Dump / restore | 10.895 / 25.972 s | 3.853 / 15.428 s |
| Tables with matching fingerprints | 15/15 | 15/15 |
| Outage check through restarted gateways | 20.327 s | 8.689 s |
| Restored reads with unique audit IDs | 300 / 300 | 300 / 300 |
| Restored read p95 / p99 | 1,468 / 3,277.3 ms | 37.2 / 139.6 ms |

**Both endurance commands returned failure.** Neither run establishes a reliable 25-session limit. The short 50, 100 and 250 session probes completed all reads. Run B failed the 50 and 250 session latency criteria. The 100-session probe lasted ten seconds. It cannot support a capacity promise.

Run A missed 16 scheduled starts, timed out on 51 requests and saw one connection reset. Run B missed one scheduled start, timed out on one request and received one HTTP 503. No wrong-user response was accepted. In both drills two gateways stayed alive and returned 503 for readiness and recharge when the database was stopped. We restarted them against a previously restored copy and verified that balances were unchanged. Both drills ended with zero gateways and zero temporary clusters. This is a planned restore with no concurrent payment writes, so it does not establish a replication recovery point.

### Per-minute timings

| Minute | A completed | A p95 / p99 ms | B completed | B p95 / p99 ms | B WAL write time in ms |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 300 | 65.5 / 118.7 | 300 | 1016.6 / 1271.6 | 16,195 |
| 2 | 256 | 2246.4 / 4315.6 | 297 | 1541 / 4194.2 | 10,623 |
| 3 | 300 | 82.4 / 149.4 | 300 | 134.7 / 286.8 | 5,924 |
| 4 | 299 | 1232.5 / 1658 | 300 | 58 / 78.1 | 1,387 |
| 5 | 299 | 829.2 / 4773.9 | 300 | 110.3 / 589.7 | 685 |
| 6 | 300 | 67.9 / 251.4 | 300 | 97.8 / 198.8 | 207 |
| 7 | 300 | 63.7 / 103.4 | 300 | 169.9 / 448.7 | 998 |
| 8 | 300 | 65.8 / 121.1 | 300 | 372.9 / 822.3 | 3,345 |
| 9 | 300 | 207.1 / 1226.2 | 300 | 177.6 / 315.8 | 2,709 |
| 10 | 278 | 282.7 / 5134.2 | 300 | 977.8 / 2269.6 | 23,396 |
| 11 | 300 | 50.5 / 100.2 | 300 | 2166.3 / 3134.7 | 5,706 |
| 12 | 300 | 48.6 / 166.3 | 300 | 857.4 / 1307.6 | 17,364 |

In run B the slower gateway's p95 pool checkout wait was at most 0.2 ms in each hold minute. In minute 10 PostgreSQL reported 23.396 seconds of aggregate write-ahead log write time across 556 writes. In minute 11 the generator itself was 261 ms late at p95. These observations point to storage and host scheduling delays alongside application work. PostgreSQL counters can lag across windows and do not identify the cause of an individual request. Keep synchronous commits and TLS checks enabled. Retest with separate hardware for the driver and database before changing connection limits.

## Independent verification

| Check | Evidence |
| --- | --- |
| Six-stage release gate with web build | Server 174/174 and mobile 36/36, zero skipped. Both TypeScript checks and web gateway verification passed. |
| Focused Checkpoint 13 tests | 35/35, included in the 174 server results. Covered duplicate-key pressure, pool saturation, failed batches, cross-gateway quotas, login reset and simulated collections. |
| Independent payment checks | 29/29 overall, consisting of 12 JSON, 12 PostgreSQL and 5 mobile checks. A further five mobile-to-ledger scenarios per store passed. |
| Collection simulations | EcoCash, OneMoney, InnBucks and Card, each in USD and ZiG on both stores. Covered concurrent duplicates, conflicting keys, another user, mixed purposes, wallet self-funding, late pause, failure, pending status and restart. |
| Carrier and recovery harness | 17/17 harness checks and 6/6 local TLS carrier outcomes. Accepted, declined, acknowledgement lost, late decline, non-JSON and unavailable each sent one simulated POST. Two locked boots, outage handling and certificate checks passed. |

### Financial stress test

Each run used 24 workers, 12 synthetic accounts, 120 reads, 120 recharge attempts including retries and 24 webhook deposits over verified local PostgreSQL TLS. The order assertions expect 108 distinct orders.

| Run | Read errors | Unexpected recharge 5xx | Delivered / refunded | Order mismatches | Read / submission p95 |
| --- | ---: | ---: | --- | ---: | --- |
| First default pool | 15 | 7 | 99 / 8 | 1 | 6,821.65 / 5,200.71 ms |
| Repeat, 8 connections | 0 | 0 | 100 / 8 | 0 | 804.84 / 1,406.07 ms |
| Repeat, 20 connections | 0 | 0 | 100 / 8 | 0 | 3,204.21 / 1,625.18 ms |
| Prepared queries, 8 connections | 0 | 0 | 100 / 8 | 0 | 1,287.79 / 2,409.16 ms |
| Prepared queries, 20 connections | 0 | 0 | 100 / 8 | 0 | 2,232.91 / 1,026.15 ms |

After the first failure, we extended the benchmark to report HTTP status, execution phase, response correlation and dispatch counts for affected synthetic references. Both prepared-query runs also asserted exactly one simulated dispatch per unique order, 108/108 in each. The six-stage gate preceded this benchmark-only change. We reran the test TypeScript check, both instrumented trials and the harness tests.

No run showed a duplicate debit, missing credit, balance invariant violation, unresolved recovery exception or deadlock. **The first run failed.** The later passes do not explain the missing expected order or prove reliability. Retain error and correlation evidence on a further isolated run. Verify the affected request reached a known pre-dispatch rejection or an exact final order state before accepting a pilot. No timeout or integrity assertion was relaxed.

## Device evidence

- Offline browser touch checks passed at 320×640, 360×800, 390×844, 412×915, 768×1024 and 844×390. They checked sign-in and registration validation, hidden preview access, legacy session removal and reload.
- Intercepted test sessions verified explicit sign-out twice and a 401 reset once, including reload. The browser sent no external requests.
- Local Android and iOS exports each contained 19 assets and the configured HTTPS API. Android manifest and release checks passed. Android Hermes digest `97d3f4b5225bd39d003420cc09c4cd820c1531d80e5c849262bb460faf1e1c85` identifies the exported JavaScript bytecode only.
- No phone connected to ADB. The local emulator lacked acceleration and there was no current signed APK. An iOS JavaScript export cannot verify an iOS native build. Follow [the signed-build and device procedure](20_CODEX_CHECKPOINT_8_DEPLOYMENT_READINESS.md) with an approved locked test target. Verify installation, sign-in and session expiry, background/resume, loss of connectivity at confirmation, duplicate taps, accessibility and sign-out on supported devices.

## Reproduction and release decision

From the repository root, use a local PostgreSQL 16 toolchain and the existing installed dependencies. The endurance command creates and tears down isolated clusters and accepts no target URL. Run heavy jobs separately.

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild
npm.cmd --prefix server run build
node --test scripts/locked-capacity/traffic.test.cjs scripts/locked-capacity/resilience.test.cjs scripts/locked-capacity/compare-trials.test.cjs
node scripts/locked-capacity/queue-latency.cjs
node scripts/locked-capacity/run.cjs --local-endurance
node scripts/locked-capacity/provider-simulator.cjs
node scripts/verify-payment-roundtrip.cjs
Push-Location server
try {
  node --require ./tests/setup.cjs --require ts-node/register/transpile-only tests/perf/financialConcurrencyBenchmark.ts
} finally { Pop-Location }
```

Before any money moves, resolve the intermittent financial stress failure, repeat the sustained load and restore drill with the load generator and database isolated on approved infrastructure, and verify signed builds on physical devices. Keep external payment methods locked until the relevant merchant sandbox, callback and settlement checks pass. A separate release decision is required for any funded wallet pilot.
