# Production Operations, Hosting Audit & Disaster Recovery Runbook
**System:** HOT Recharge V3 Financial Gateway & Mobile Ledger (`hot-recharge-app`)  
**Scope:** CSZ Hackathon Round 1 -> National Production Transition Architecture  

---

## 1. Render Free-Plan Hosting Audit (Do Not Use for Persistent Money Ledgers)

Current [`render.yaml`](../render.yaml) configures:
- **`hot-recharge-ledger-db`** (`plan: free`)
- **`hot-recharge-v3-gateway`** (`plan: free`, `DATABASE_SSL_REJECT_UNAUTHORIZED: "false"`)

| Risk Area | Current Free-Plan Behavior | Impact on Live Financial Ledger | Required Production Remediation |
| :--- | :--- | :--- | :--- |
| **PostgreSQL Data Expiry & Disk Cap** | Render Free PostgreSQL databases expire and are **deleted after 30 days** unless upgraded, and are capped at **1 GB storage** with **no automated PITR backups**. | Customer balances, StockAccount ledgers, `audit_logs`, and idempotency keys are permanently lost upon expiry. `1M` users / `10M` transactions require multi-GB disk headroom. | Upgrade to a paid Managed PostgreSQL plan with daily automated snapshots + WAL Point-In-Time Recovery (PITR) and >= 50 GB auto-expanding SSD storage. |
| **Gateway Idle Spin-Down** | Render Free Web Services spin down after 15 minutes of inactivity. | Halts the in-process `RechargeRecoveryWorker`, delaying expiry of 15-minute reservations, pending recharge resolution, and failed-order auto-refunds; creates 30s+ cold starts. | Run at least 2 always-on Web Service instances (paid tier) behind HTTPS load balancer + external cron/worker process for `RechargeRecoveryWorker`. |
| **PostgreSQL TLS Certificate Verification** | `DATABASE_SSL_REJECT_UNAUTHORIZED: "false"` disables PostgreSQL CA verification. | Exposes internal database traffic (PIN hashes, session JWT metadata, payment records) to active MITM attacks on shared cloud networks. | Supply the provider's root CA via `DATABASE_SSL_CA` or `PGSSLROOTCERT` / `DATABASE_SSL_CA_FILE` and enforce `DATABASE_SSL_REJECT_UNAUTHORIZED=true`. |

---

## 2. Database TLS Certificate Pinning

The gateway config (`server/src/config/index.ts`) supports verified PostgreSQL TLS certificates through:
1. Inline PEM string via `DATABASE_SSL_CA`
2. Mounted CA file path via `PGSSLROOTCERT` or `DATABASE_SSL_CA_FILE`

Required production settings:
```bash
DATABASE_SSL=true
DATABASE_SSL_REJECT_UNAUTHORIZED=true
PGSSLROOTCERT=/etc/ssl/certs/managed-pg-ca.crt
```

---

## 3. Database Migration & Rollback Procedures

Migrations live in `server/migrations/` and run in lexicographical order under PostgreSQL advisory transaction lock `pg_advisory_xact_lock(948201)` tracked by `hot_ledger.schema_migrations`:

| Migration | Up Script | Rollback Script | Scope |
| :--- | :--- | :--- | :--- |
| `001` | `001_initial_fintech_ledger.sql` | N/A (destructive drop schema) | Core `hot_ledger` schema, `users`, `stock_accounts`, `transactions`, `reservations`, `login_attempts`, immutable `audit_logs`, `idempotency`, `fiscal_invoices`. |
| `002` | `002_scoped_concurrency_and_orders.sql` | `002_scoped_concurrency_and_orders.down.sql` | Functional/composite scale indexes, `fiscal_invoice_seq`, `rate_limit_buckets`. |
| `003` | `003_payment_orders_and_recovery.sql` | `003_payment_orders_and_recovery.down.sql` | `payment_orders`, `provider_events`, `recovery_exceptions`. |
| `004` | `004_operational_controls_and_metrics.sql` | `004_operational_controls_and_metrics.down.sql` | Singleton `system_controls` purchase kill-switch table. |

To rollback migration `004` on PostgreSQL:
```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f server/migrations/004_operational_controls_and_metrics.down.sql
DELETE FROM hot_ledger.schema_migrations WHERE id = '004_operational_controls_and_metrics.sql';
```

---

## 4. Backup & Point-in-Time Restoration Runbook

### Logical Backup (`pg_dump`)
```bash
pg_dump "$DATABASE_URL" --schema=hot_ledger --no-owner --no-privileges -F p -f "hot_ledger_backup_$(date -u +%Y%m%dT%H%M%SZ).sql"
```

### Restore & Verification Procedure (`psql`)
1. Create clean target database: `createdb hot_dr_restored`
2. Apply dump with strict error halt:
   ```bash
   psql "postgresql://.../hot_dr_restored" -v ON_ERROR_STOP=1 -f hot_ledger_backup_<timestamp>.sql
   ```
3. Verify post-restore invariants before switching traffic:
   - Check `/api/ready` returns HTTP `200 READY`.
   - Reconcile total `stock_accounts` `SUM(balance_cents)` by currency against pre-incident snapshot.
   - Verify fiscal invoice signatures via `/api/v3/fiscal/verify/:receiptNumber`.
   - Confirm append-only `audit_logs` trigger (`audit_log_immutable`) blocks `UPDATE` / `DELETE` / `TRUNCATE`.

---

## 5. Emergency Incident Response & Purchase Kill-Switch SOP

When upstream HOT V3 errors spike, a mobile money rail degrades, or ledger anomalies trigger alerts, operators in `RECONCILIATION_USER_IDS` can immediately pause **new purchases** while keeping **in-flight reconciliation, status queries, webhooks, and automatic wallet refunds** active:

### Pause New Purchases
```bash
curl -X POST https://<gateway-host>/api/v3/admin/controls/purchases \
  -H "Authorization: Bearer <RECONCILER_JWT>" \
  -H "Content-Type: application/json" \
  -d '{"purchasesPaused": true, "reason": "Upstream ZETDC outage — new orders paused during reconciliation"}'
```
Expected behavior while paused:
- `POST /api/v3/recharge`, `/recharge/reserve`, `/recharge/batch`, and `/payments/initiate` return **HTTP `503`** cleanly before debiting customer wallets.
- `GET /api/v3/transactions/*`, `/webhooks/*`, `RechargeRecoveryWorker`, `/admin/reconciliation`, and `/admin/metrics` remain **fully operational**.

### Inspect Operational Health & Alerts
- `GET /api/health` -> process liveness (`200 HEALTHY`).
- `GET /api/ready` -> database connectivity (`200 READY` or `503 DEGRADED`).
- `GET /api/v3/admin/metrics` (reconciler JWT) -> counts `pendingTransactions`, `stalePendingOver5m`, `activeReservations`, `unresolvedRecoveryExceptions`, and structured alerts (`DATABASE_DEGRADED`, `PURCHASES_PAUSED`, `UNRESOLVED_RECOVERY_EXCEPTIONS`, `STALE_PENDING_TRANSACTIONS`).

### Resume Purchases
```bash
curl -X POST https://<gateway-host>/api/v3/admin/controls/purchases \
  -H "Authorization: Bearer <RECONCILER_JWT>" \
  -H "Content-Type: application/json" \
  -d '{"purchasesPaused": false}'
```

---

## 6. Outstanding External Dependencies for Public Production

The codebase implements all gateway interfaces, concurrency controls, and sandbox contract tests, while real-money production cutover still requires the following external counterparty credentials and agreements:
1. **HOT Recharge V3 Live Operator Float & KYC Settlement:** Funded master StockAccounts (`1..4`) and production SLA/callback verification.
2. **EcoCash Live Merchant API:** Production base URL (`ECOCASH_API_URL`), merchant API credentials, and live webhook signing secret (`ECOCASH_WEBHOOK_SECRET`).
3. **OneMoney Live Merchant API:** Production base URL (`ONEMONEY_API_URL`), merchant credentials, and live webhook signing secret (`ONEMONEY_WEBHOOK_SECRET`).
4. **InnBucks & ZimSwitch / Card Payment Gateways:** Approved REST/ISO merchant specifications, settlement webhook verification secrets, and PCI-DSS/3DS tokenization endpoints (`InnBucks` and `Card` intentionally return `503` when live rails are unconfigured).
5. **ZIMRA FDMS Live Fiscal Device Registration:** Live ZIMRA FDMS API endpoint (`ZIMRA_FDMS_ENDPOINT`), device serial (`ZIMRA_DEVICE_ID`), and Tax Authority client certificate/key pair (`ZIMRA_PRIVATE_KEY`) — until supplied, invoices are honestly flagged `GATEWAY_SIGNED_LOCAL_RECEIPT`.
