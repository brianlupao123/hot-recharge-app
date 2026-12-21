# Checkpoint 7 · Controlled wallet pilot

**HOLD for real money.** This branch prepares a limited wallet pilot. No deployment or release is authorized by this document. Keep `HOT_PILOT_ENABLED` false. The source, a green build and a healthy database do not establish that customers can safely transact.

## Release scope

Only a signed-in, approved operator can submit one direct wallet recharge to an approved product and exact target. The pilot accepts one currency per policy. A separate finance account must release the same policy during its UTC window. Operator float is distinct from customer wallet funds. Public signup, an API URL, a webhook secret or a positive operator balance does not authorize a debit.

The production API blocks merchant collection, incoming merchant webhooks, batch purchases, reservation creation and completion, and local fiscal simulation. A real provider integration and end-to-end sandbox evidence are prerequisites for any external rail. A wallet pilot still needs a documented and approved source of funds, an operational refund process and confirmation of the applicable fiscal arrangements.

## Evidence required before any real-money decision

| Owner | Evidence to collect | Current evidence |
| --- | --- | --- |
| Finance | Signed policy, limits, prefunding proof for each operator wallet and currency, ledger to HOT stock reconciliation, compensation authority, complaint and refund procedure | Missing |
| Compliance and provider owner | Written approval for the proposed pilot scope, HOT account and permitted products, fiscal handling and receipts, data handling and customer support | Missing |
| Operations | Isolated production-like deployment, verified database hostname and certificate chain, reliable worker operation, monitored alerts, backup restoration and point-in-time recovery measured on the target service | Local tests only |
| QA | Signed release artifact hash and install record, low-memory Android device exercise, network loss, account switch, expired session and app restart | Simulated storage and transport only |
| Independent reviewer | Reconciled historical receipt inventory, empty open-work report, reviewed application revision and deployment configuration, named on-call operator and finance reviewer, stop criteria | Local synthetic evidence only |

Keep evidence in the authorized operations system. Do not put credentials, customer details, real target numbers or financial evidence in Git.

## Read-only preflight

1. Restore a backup into an isolated environment before migration. Check old receipts against independent accounting records. Migration 005 may label an old event processed without a completion time. Do not replay these rows automatically.
2. Run [the read-only inventory](../server/ops/pilot-readiness.sql) after migration 005 with a read-only, certificate-verifying client. Stop on query errors or missing tables. Verify TLS in the actual client configuration as well as the server report. Confirm that account totals reconcile separately for each currency and account type.
3. On the isolated deployment, inspect `GET /api/ready`, then use a designated reconciliation account for `GET /api/v3/admin/pilot` and `GET /api/v3/admin/metrics`. The queue returns up to 100 outstanding receipts and 100 open cases per read. Repeat after each review. Check all pending orders and transactions and compare the report with the ledger. Keep historical and sandbox balances out of pilot funding.
4. Review each exception or ambiguous receipt. `POST /api/v3/admin/pilot/review` accepts `kind` of `receipt` or `exception`, the exact case `id`, and an `action` of `claim` or `resolve`. Only the claimant can record a resolution. Record `result` as `DELIVERY_VERIFIED`, `REFUND_VERIFIED` or `NO_ADJUSTMENT_VERIFIED` with an independent `evidenceRef`. The gateway validates ownership and reference format. Finance must inspect the actual evidence. The review does not transfer funds or alter a carrier outcome.
5. Rehearse the emergency pause and rollback using test funds only. Verify that every instance rejects new purchases while status queries and existing wallet recovery continue. Look for failed worker cycles, stale orders, ambiguous receipts, unexpected balance differences, and unexpected carrier calls.

## Configuration contract for a future approved release

- Production requires a PostgreSQL URL without query overrides and verified TLS. Use a trusted CA through the platform trust store, `DATABASE_SSL_CA` or a mounted `DATABASE_SSL_CA_FILE`. Do not weaken verification to work around an endpoint or certificate mismatch.
- Production Compose now expects an external TLS-capable database and a local reverse proxy. The gateway port binds to loopback. The checked-in Render blueprint remains on free plans, automatic deployment is off, and pilot spending is disabled. These settings have not been deployed.
- Set an explicit HTTPS origin allowlist, a dedicated session secret of at least 32 bytes, valid HOT credentials, and separate non-demo account IDs in `HOT_LIVE_OPERATOR_USER_IDS` and `RECONCILIATION_USER_IDS`. Restricted sessions have a 15-minute maximum lifetime.
- `HOT_PILOT_POLICY` is a JSON object held outside Git. It contains distinct `approvalRef` and `fundingRef`, ISO UTC `startsAt` and `endsAt`, `currency`, integer `perOrderCents`, `perOperatorCents` and `totalCents`, positive integer `productIds` and exact digit-string `targets`. There are no default amounts or participants. Gross wallet debits count toward the ceilings, including later refunds. A policy or account-list change requires a matching release.
- A future approved release requires the deployment switch and a reconciliation account's release via the existing purchase controls with matching approval and funding references. No live release command is provided here. Confirm the approved revision and evidence first. The API cannot authenticate an external approval document.
- Build the release client with `EXPO_PUBLIC_APP_ENV=production` and the approved HTTPS API origin. Verify the artifact points at the intended environment. An offline or background queue must not initiate a production payment.

## Emergency stop and closeout

Immediately pause new purchases on an unexplained debit, a duplicate carrier submission, a missing receipt, a reconciliation discrepancy, database or worker degradation, or loss of monitoring. An authorized reconciler uses `POST /api/v3/admin/controls/purchases` with `purchasesPaused` set to true and a non-sensitive reason. This clears the release. A dispatched transaction can still complete. Preserve its reference, query status and reconcile it before considering any compensation. Do not retry with a new reference.

After the window, keep the switch off. Reconcile all gross debits, actual carrier deliveries, refunds, held funds and wallet balances by reference. Record any unresolved differences and keep the pilot closed until reviewed. Preserve the current ledger when rolling back application code. Do not restore an old ledger over newer financial activity.

## Local verification

Work began on `codex/checkpoint-7-controlled-pilot` at `ff3a74f397bb741f226233c69a121194be97dcac`. The real-money switch was never enabled against a real database or provider.

| Check | Result |
| --- | --- |
| Full gate with local web export | 122/122 server, 35/35 mobile, no skips |
| Immediate repeat gate | 122/122 server, 35/35 mobile, no skips |
| TypeScript and download assets | Clean for both gates |
| Simulated production mobile suite | 35/35 including status-only outbox and unavailable rail handling |
| Local TLS and operator inventory | PostgreSQL 16.15, TLS 1.3, untrusted certificate rejected, trusted fixture ready, five reports executed |
| Web entry | Configured HTTPS gateway present and no loopback URL |

The new HTTP tests exercise a production policy against injected, disposable JSON and PostgreSQL stores with simulated HOT responses. Production configuration itself requires PostgreSQL. Concurrent application instances compete for personal and total spending limits. Tests cover identity separation, denied collection routes, evidence ownership, pause, resume and replay. The initial pilot fixture teardown closed PostgreSQL before its clients. The test now closes HTTP and connection pools first. The initial full gate stopped at 119/121 when the network guard correctly rejected two tests' late HTTP client replacements. Both tests now inject simulated transports at construction with all payment assertions retained.

Reproduce the two project gates and isolated certificate exercise from a test workstation with local PostgreSQL 16 and OpenSSL installed. Use a clean test shell with no production credentials. The TLS exercise creates its own temporary certificate and database. Never use a live service for these checks.

~~~powershell
$env:TEST_POSTGRES_URL = $null
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:EXPO_PUBLIC_APP_ENV = 'production'
$env:EXPO_PUBLIC_API_URL = 'https://hot-recharge-v3-gateway.onrender.com'
$env:EXPO_PUBLIC_WS_URL = 'wss://hot-recharge-v3-gateway.onrender.com'
powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild
powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1
node scripts/verify-pilot-tls.cjs
node scripts/verify-payment-roundtrip.cjs
~~~

The four independent diagnostics from Checkpoint 5 remain outside this repository. Their 29-check result, script hashes and the supplemental mobile-to-store tests are recorded against the final Git revision in `Checkpoint-7-final-evidence.json`. This evidence covers simulated carrier and device behavior only.
