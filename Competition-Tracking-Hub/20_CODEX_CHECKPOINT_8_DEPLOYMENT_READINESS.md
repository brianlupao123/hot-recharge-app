# Checkpoint 8 · Locked deployment and Android acceptance

**Decision — HOLD all live transactions.** The candidate starts from `9d7138a179181bee7ec066eef496b46be16aec66` on `codex/checkpoint-8-deployment-readiness`. The [Checkpoint 7 authorization contract](19_CODEX_CHECKPOINT_7_CONTROLLED_PILOT.md) remains in force. No cloud build, deployment, provisioning, purchase, phone installation or new external release was performed here.

## What was verified

| Area | Result |
| --- | --- |
| Full project gate including web export | 123/123 server, 36/36 mobile, zero skips. TypeScript, historical register guard, local pg_dump and restore, judge QR assets passed |
| Independent payment checks | 29/29 across 12 JSON cases, 12 PostgreSQL cases and five mobile cases. Five additional mobile-to-ledger scenarios passed on each store |
| Compiled gateway rehearsal | Two loopback starts, PostgreSQL 16.15 with TLS 1.3, five inventory reports. The untrusted certificate and wrong revision failed. The unapproved web origin got no CORS permission. Anonymous recharge returned 401. Both merchant webhook probes returned 503. A simulated database outage returned 503 on readiness and 200 on liveness |
| Expo Android export | 1,270 modules, 19 assets. Hermes SHA-256 `34d9033f194f40d28a1d982c681f1d867bfd6546f01293ea59c92322adbfb2c4`. Checked SDK manifest directives for disabled backups, biometrics, storage and overlay removal. Verify the final merged APK separately |
| Web interaction | Headless Edge with external requests blocked at 320 × 640, 360 × 800 and 412 × 915. Blank sign-in, PIN masking, field validation, registration errors, hidden demo entry, legacy web session clearance and reload passed. No form submitted to a remote service |
| Public read-only checks | Render health and readiness returned 200 with a PostgreSQL readiness report. No matching release identity was available. Vercel home and download pages returned 200. These responses do not establish a safe release |
| Distribution | Latest observed finished Expo preview was build 4, ID `ea4a5180-5560-4723-a642-50dd7d72070a`, commit `3bb1d15dff9f2f3e76b968b6b5477cfd8e8aded1`. The judge download remains historical. Local builds 2 and 4 verified against the same signer. The candidate checker rejected build 4 |
| Native device | No phone reported by ADB on repeated checks. The disposable Android 36 emulator did not reach ADB. No native acceptance run. The installed SDK lacks the required Android 36 platform and NDK for a local release build |
| Infrastructure | Workflow, Compose and Render YAML parsed. Installed EAS profile resolver confirmed an internal APK with remote version increment and production HTTPS settings. Local Docker engine unavailable. Hosted CI, actual image digests, service settings, cloud restore, alerts and worker operation on the target remain unverified |

The first browser run caught a preset phone identifier. Sign-in now starts blank and the dashboard and form no longer use personal examples. Production hides the demo entry and rejects restoration of preview and tokenless sessions. Development demo aliases use synthetic identifiers. The public judge QR still points to an old build.

The local checks use disposable data, simulated carrier responses and a test certificate. Keep release evidence, device reports and approval records in the protected operations system. Avoid customer identifiers and credentials in reports.

## 1. Produce and verify a locked deployment

1. Review the diff, commit the intended changes and record the complete approved commit. Run both GitHub workflows on that revision, including both container builds and Compose checks. Confirm the hosted check results match the approved Git SHA. Confirm the deployed artifact digests separately. No change to main or a public service is implied by this checklist.
2. Use the [operations runbook](../docs/PRODUCTION_OPERATIONS_AND_DR_RUNBOOK.md) for the restore and migration drill. Use an isolated database and synthetic users. Confirm verified TLS, reliable always-on compute, backups and point-in-time recovery, signed-off recovery targets, monitoring and tested rollback. Do not use the free blueprint for pilot funds.
3. Deploy the reviewed gateway with `NODE_ENV=production`, `HOT_PILOT_ENABLED=false`, no policy or carrier credentials and provider egress blocked. Use an approved HTTPS origin in `CORS_ORIGIN`. Keep external callbacks blocked. Deploy the corresponding web bundle. Verify the host, secret configuration and commit in the deployment console. Do not replace a public deployment without explicit approval.
4. The current pilot profile targets `https://hot-recharge-v3-gateway.onrender.com` and the web origin is `https://hot-recharge-zimbabwe.vercel.app`. Use them only after this exact deployment is verified and isolated. If using different hosts, change the release settings, allowlist and verifier together, then rebuild, review and retest. The probe accepts an optional second argument for the HTTPS API origin.

From a clean checkout at the approved revision run the following in PowerShell. Stop if any command fails or the expected revision differs from the change record.

~~~powershell
if (git status --porcelain) { throw 'Review uncommitted changes first' }
$sha = git rev-parse HEAD
node scripts/verify-locked-gateway.cjs $sha
if ($LASTEXITCODE) { throw 'HOLD. Verify the locked deployment.' }
~~~

Verify each instance separately. Readiness plus a matching SHA only checks reported configuration, PostgreSQL and the deployment switch. Independently check database controls, actual network restrictions and reconciliation.

## 2. Prepare a signed internal APK

The `pilot` profile inherits the internal preview APK, remote Android build-number increments and the explicit release URLs. Review the [Expo build version settings](https://docs.expo.dev/build-reference/app-versions/) and confirm the signing key and remote version history in the approved project. Check the release archive contains the required client files and excludes server files and dotenv files. The root [EAS ignore file](../.easignore) limits the upload to the app. [Expo archive exclusions](https://docs.expo.dev/build-reference/easignore/)

**Future command only.** This uploads source to Expo and may consume quota. Run it only with separate approval after the locked deployment check passes. Do not use the old QR, an old APK or an unreviewed preview.

~~~powershell
Set-Location mobile
$env:EXPO_NO_DOTENV = '1'
eas.cmd build --platform android --profile pilot
~~~

Verify build status, profile, commit, project, package, key, build number and download provenance independently. A release owner must record the SHA-256 from the trusted artifact and give QA that digest through a separate trusted channel. Use the actual assigned version code above 4. The Hermes digest above identifies one local JS export and cannot verify an APK.

From the repository root, fill in the values from that release record. Stop on any mismatch.

~~~powershell
$apk = Read-Host 'Full path to the approved signed APK'
$digest = Read-Host 'Expected APK SHA-256 from release owner'
$code = [int](Read-Host 'Approved Android version code')
.\scripts\verify-pilot-apk.ps1 -Apk $apk -ExpectedSha256 $digest -ExpectedVersionCode $code
~~~

This checks the file, signer, package, version, SDK levels, activity, backup flags, debugging and excess permissions. Confirm the final APK uses the approved HTTPS gateway by observing requests against the isolated deployment. Do not weaken certificate checks.

## 3. Collect physical-device evidence

Use a dedicated low-memory Android phone and a second supported Android version if available. Enable USB debugging, authorize the workstation and connect exactly one phone. [Android debugging guide](https://developer.android.com/tools/adb)

Install the verified APK using the approved internal distribution method. Use a fresh device profile with no personal data. Verify the installed bytes with the same PowerShell variables.

~~~powershell
.\scripts\verify-pilot-apk.ps1 -Apk $apk -ExpectedSha256 $digest -ExpectedVersionCode $code -CheckPhone
~~~

Record the device model, Android version, RAM, app version, digest, time, synthetic case ID and pass or failure. This command only compares installed bytes. Exercise these cases by hand and collect redacted evidence.

| Exercise | Required result |
| --- | --- |
| Cold launch, force stop, restart, reboot and low-memory reclaim | No startup crash or secret exposure. Stored state belongs only to the current test user |
| PIN, biometric cancel and failure, keyboard, large text, sunlight mode, screen reader and back button | Reachable controls, readable errors, authentication enforced |
| Two synthetic accounts, sign out, back navigation, 401 and expired session | Authentication reset. Previous user's balances, pending work and receipts unavailable |
| Locked gateway, offline launch, airplane mode, reconnect and background resume | No debit, no dispatch and no new automatic purchase. Other payment rails unavailable |
| Separate provider simulator with synthetic balances and carrier egress denied | Check confirmation and cancellation, double tap, loss after submission, restart, retry, refund and reconciliation. One reference per logical purchase. No duplicate debit or delivery. Uncertain outcomes use status lookup |
| Pause across instances and operator handoff | New orders blocked, existing references queryable and on-call alert acknowledged. Resolve simulator discrepancies before continuing |

Never enable a real provider for a device test. If no isolated simulator is available, keep that evidence outstanding. Revoke USB debugging authorization afterwards.

## 4. Obtain the release decision

- Operations and finance must review [all five reports](../server/ops/pilot-readiness.sql) on the intended target with verified TLS. Require no recorded release, no unresolved receipts, pending transactions, orders, callbacks, exceptions or reservations. Reconcile currency and stock-account totals, historical events, operator float and actual wallet prefunding. Prove recovery and pause procedures.
- Obtain provider, finance and compliance approval for the specific wallet-only pilot, receipts, privacy, refunds and support. Name the on-call owner and independent reviewer. Document operator and separate finance accounts, currency, exact products and targets, UTC window, gross ceilings and independent approval and funding references.
- Require a fresh go/no-go review with the evidence above before any future deployment switch and separate finance release. These are two distinct authorizations. No approval for external payment rails or public scale is included. Stop on discrepancies and follow the emergency procedure in the runbook.

## Reproduce locally

Use a clean test shell without production secrets, PostgreSQL 16, OpenSSL and the project dependencies. Start at the repository root. Check exit codes after each command.

~~~powershell
$env:TEST_POSTGRES_URL = $null
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:EXPO_PUBLIC_APP_ENV = 'production'
$env:EXPO_PUBLIC_API_URL = 'https://hot-recharge-v3-gateway.onrender.com'
$env:EXPO_PUBLIC_WS_URL = 'wss://hot-recharge-v3-gateway.onrender.com'
npm.cmd --prefix server run build
node scripts/verify-pilot-tls.cjs --rehearse
powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild
node scripts/verify-payment-roundtrip.cjs
Set-Location mobile
.\node_modules\.bin\expo.cmd export --platform android --max-workers 1 --output-dir dist-android
node scripts/verify-release.cjs dist-android
~~~

The independent Checkpoint 5 diagnostic scripts are maintained separately from the application repository.
