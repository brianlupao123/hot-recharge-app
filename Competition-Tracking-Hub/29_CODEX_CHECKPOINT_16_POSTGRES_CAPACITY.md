# Checkpoint 16 — PostgreSQL latency and million-user recovery

**Scope.** Local-only PostgreSQL latency, sustained read capacity, backup, restore, payment recovery and Android USB diagnostics. Payments stayed locked. No real provider request or transaction was made. The project’s `server/.env` was never read, printed, changed or staged.

**Starting point.** Branch `codex/checkpoint-16-postgres-capacity` began at Checkpoint 15 commit `c72658ea4cf6b438a4ca9b3c6e4bc35c7b17bfea`.

## Changes

- `PostgresBatch` can hold a short, fixed collection window. It still flushes a full group immediately, separates duplicate write keys and drains pending work on close. Reads can group repeated IDs because every caller receives a detached copy of the current result.
- PostgreSQL now groups user sessions, replay lookups and pause-control reads into one query per nearby group. The store does not retain balances, claims or purchase permission between requests. Each wallet debit still checks the pause inside its transaction. Pilot debits keep the exclusive pause lock and their spending-limit check.
- The stock-account rows selected by the debit guard are passed to balance planning so the transaction does not select and lock the same rows twice.
- Checkout now assigns each opening connection to its original waiter. A late handshake failure cannot reject a different request that has already obtained a warm connection. It never retries a ledger statement or a carrier request.
- The million-user harness now compares a fresh signed session with an intentionally expired one after restore. This avoids a false recovery failure when the old synthetic session expires during backup and index verification. It also records resource and post-restore sustained traffic details.

## Payment benchmark

The isolated payment burst used 24 workers, 12 synthetic accounts, 120 reads and 120 recharge submissions. Every run expected 108 unique orders, 100 delivered orders and 8 refunds. All seven runs below met those ledger checks, including the second pool-eight runs. Measurements vary considerably on this shared Windows host.

| Store mode | Pool | Runs | Submission p95 ms | Submission p99 ms | Callback p95 ms | Submission statements |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| JSON | — | 1 | 1,052 | 1,064 | 283 | 41 snapshot writes |
| PostgreSQL, unprepared | 8 | 2 | 602–2,549 | 723–2,736 | 342–1,207 | 933–934 |
| PostgreSQL, prepared | 8 | 2 | 2,069–3,129 | 2,130–3,794 | 1,094–1,736 | 915–929 |
| PostgreSQL, unprepared | 20 | 1 | 1,490 | 1,577 | 781 | 959 |
| PostgreSQL, prepared | 20 | 1 | 1,033 | 1,065 | 500 | 984 |

The prepared pool-eight benchmark recorded 2,827 submission statements in the earlier Checkpoint 15 baseline. Current pool-eight runs used 915–929 for the same benchmark workload. This reduces round trips. The wall-clock p95 still swings from 2.07 to 3.13 seconds in that mode. The burst benchmark uses 12 accounts and synthetic carrier replies, so it does not certify database throughput with a million active customers.

No pool default was changed. Pool-eight and pool-twenty runs were too variable to justify a fleet-wide connection-budget change from this laptop.

## Million-user load and restore

PostgreSQL 16 ran locally with TLS 1.3, verified certificates, fsync, synchronous commit and full-page writes enabled. The fixture contained 1,000,000 registered users, 4,000,000 stock accounts and 100,000 history rows. The database was about 1,440 MiB. Synthetic reads went through two locked loopback gateways. A load stage passed only when it met the existing success and p95/p99 limits. It used the existing request deadlines and did not refresh sessions inside a measured hold.

| Stage | Requests | p95 / p99 ms | Result |
| --- | ---: | ---: | --- |
| Before restore, 250 active sessions, five one-minute intervals | 15,000 / 15,000 | p95 48–251, p99 56–416 | Passed |
| Before restore, 1,000 active sessions, five one-minute intervals | 59,998 / 60,000 | p95 50–275, p99 85–617 | Passed. Two connection resets remained within the success threshold |
| First 2,000-session minute | 23,383 / 24,000 | p95 492, p99 1,246 | Failed the success threshold, with 603 generator drops and 14 connection resets |
| One gateway, 1,000 sessions for 25 seconds | 5,000 / 5,000 | p95 50, p99 89 | Passed this short probe |
| After restore, 250 sessions, two minutes | 5,990 / 6,000 | p95 65 then 760, p99 318 then 2,478 | Missed in minute two |
| After restore, 100 sessions, one minute | 1,200 / 1,200 | p95 519, p99 963 | Missed the p95 limit |
| After restore, 25 sessions, five one-minute intervals | 1,500 / 1,500 | p95 52–351, p99 57–1,135 | Passed |

The repeated restore run did **not** certify the same sustained capacity before and after restore. The trial reported `beforeRestore=250`, `afterRestore=25` and `repeated=0`. Its runner exited with code 1 for this missed capacity comparison. The database restore itself succeeded. The gateway event-loop p99 stayed at or below 47 ms in the failed restored minutes, and there were no checkout failures. Generator p95 delay reached 92 ms and p99 delay reached 897 ms in the failing 250-session minute. The result points to shared-host and I/O variation, but it does not prove that the generator alone caused the misses.

Backup took 54.798 seconds. Restore took 153.611 seconds. All 15 table fingerprints matched and 133,104 audit rows were verified. During source shutdown both gateways stayed alive and returned 503 for readiness and recharge. Cutover to the restored database took 15.419 seconds. Both gateways rejected expired sessions and returned the correct balance for fresh synthetic sessions. The restored ledger remained paused with no changed balances, orders, provider events or reservations.

The local evidence supports the full database restore and a five-minute 25-session read hold after restore. It does not establish a production concurrency limit. The before-restore 1,000-session result is a shared two-gateway test. The one-gateway result lasted 25 seconds.

## Payment recovery

The local stopped-writer drill exercised 60 references per store across 12 synthetic users. It restored each store, held 24 unknown outcomes, refunded 12 debits that had not reached dispatch, later settled 12 confirmed successes and refunded 12 confirmed failures. Replaying all 60 references caused no extra provider calls. Both stores ended with the expected USD 8 per account and zero outstanding recovery work.

| Store | Fingerprinted tables | Restore and reopen ms | Replay ms | Provider dispatches |
| --- | ---: | ---: | ---: | ---: |
| JSON | Byte-identical snapshot | 44 | 132 | 48 |
| PostgreSQL | 15/15 matched | 12,921 | 208 | 48 |

## Verification

- Full six-stage verification gate with offline web export passed.
- Server tests passed **212/212**, with zero skips.
- Mobile guard tests passed **36/36**, with zero skips.
- Focused payment, checkout, query-grouping and account-isolation tests passed **32/32**.
- Capacity, recovery and load-harness tests passed **18/18**.
- TLS rehearsal passed with two locked gateway starts, five readiness checks, untrusted-certificate rejection and verified TLS 1.3.
- The six provider simulator cases returned one simulated POST each. Ambiguous outcomes remained pending for recovery.
- The queue latency experiment passed five pairs. Median p95 for independent work was 15.2 ms with a spare connection and 209.3 ms during the simulated stall without expansion.
- Across the payment bursts, all 756 expected orders were reconciled, with 700 deliveries and 56 refunds. There were zero missing transactions, balance mismatches or unexpected dispatch counts.

## Android phone status

Windows sees a Samsung portable device with file-transfer and modem interfaces. It reports no USB driver error, but no Android debugging interface appeared. ADB found zero connected phones on the final check. The phone-side debugging toggle was reported on, and there was no authorization prompt. I could not install or interact with a native build, so **physical-device testing remains incomplete**. The web and touch-browser checks do not substitute for a phone test.

To continue physical testing, the phone needs to expose its Android debugging interface over USB and show its authorization prompt. Confirm File Transfer / Android Auto in the USB notification, reconnect after toggling USB debugging, then accept the prompt for this laptop. If the phone reports an organization or security policy, leave it in place.

## Files changed

- `server/src/infrastructure/persistence/postgresBatch.ts`
- `server/src/infrastructure/persistence/postgresCheckout.ts`
- `server/src/infrastructure/persistence/postgresLedgerStore.ts`
- `server/tests/integration/checkpoint16Capacity.test.ts`
- `server/tests/unit/checkpoint16Checkout.test.ts`
- `scripts/locked-capacity/run.cjs`
- `scripts/locked-capacity/resilience.cjs`
- `scripts/locked-capacity/resilience.test.cjs`
- `Competition-Tracking-Hub/29_CODEX_CHECKPOINT_16_POSTGRES_CAPACITY.md`

## Reproduction

Use Node 24 and the locally installed PostgreSQL 16 binaries. The recovery script’s temporary JSON files must use a writable temp path. This avoids the Windows sandbox EPERM error in the protected system temp directory.

```powershell
$env:TEST_POSTGRES_URL = $null
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:EXPO_NO_TELEMETRY = '1'
$env:npm_config_offline = 'true'
$env:HOT_TEST_SERIAL = '1'
$env:PG_BIN_DIR = 'D:\ORAC-Test\PostgreSQL16\bin'
powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild

$env:TEMP = '<writable-local-test-folder>'
$env:TMP = $env:TEMP
node scripts/locked-capacity/payment-recovery.cjs
node scripts/locked-capacity/provider-simulator.cjs
node scripts/verify-pilot-tls.cjs --rehearse
node scripts/locked-capacity/queue-latency.cjs
node scripts/locked-capacity/run.cjs --local-million
```

The million-user runner records the capacity gate result in `millionResult`. An exit code of 1 means the before/after sustained threshold did not match, even when backup and recovery succeeded. Keep payment initiation locked until staging and device tests confirm agreed service targets.

**Live transactions remain disabled.**
