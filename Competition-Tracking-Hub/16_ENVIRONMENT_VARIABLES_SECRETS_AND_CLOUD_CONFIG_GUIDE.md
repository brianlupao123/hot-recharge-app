# Environment Variables, Secrets & Cloud Configuration Guide

This reference documents every environment variable, secret boundary, and deployment configuration across local development, Docker Compose, GitHub Actions, Render, Vercel, and Expo EAS for the **HOT Recharge Zimbabwe V3** platform.

> [!CAUTION]
> **Secret Hygiene Rule:** `server/.env` is strictly gitignored and **never** committed or staged. Client `EXPO_PUBLIC_*` variables (Vercel / EAS / `mobile/.env`) are embedded in public browser and APK bundles — **never place `JWT_SECRET`, `DATABASE_URL`, `HOT_RECHARGE_PASSWORD`, `ZIMRA_PRIVATE_KEY`, or webhook signing secrets in any `EXPO_PUBLIC_*` variable.**

---

## 1. Backend API Gateway (`server/src/config/index.ts`, `postgresLedgerStore.ts`, `zimraFiscal.ts`)

Template file: `server/.env.example` (copy to untracked `server/.env` for local use).

| Variable | Required? | Default / Behavior | Secret? | Where Used & Purpose |
|---|---|---|---|---|
| `NODE_ENV` | Recommended | `'development'` (Render/Docker: `'production'`) | No | Enables production checks (`JWT_SECRET` required, `DATABASE_SSL` defaults `true`). |
| `PORT` | Optional | `5000` (`1`–`65535`) | No | HTTP + WebSocket listen port (`server/src/server.ts`). |
| `STORE_DRIVER` | Optional | `'postgres'` if `DATABASE_URL` set, else `'json'` | No | Selects PostgreSQL 16 ledger store or atomic JSON ledger fallback. |
| `LEDGER_PATH` | When `json` | `./data/hot_recharge_ledger.json` | No | Atomic tempfile-rename JSON ledger storage path (`server/Dockerfile` uses `/app/data/production_ledger.json`). |
| `DATABASE_URL` | When `postgres` | Unset (required if `STORE_DRIVER=postgres`) | **Yes** | PostgreSQL connection string (`postgres://` or `postgresql://`). On Render, auto-injected from `hot-recharge-ledger-db`. |
| `DATABASE_SSL` | Optional | `true` in production, `false` otherwise | No | Enables TLS on `pg.Pool`. Set `'false'` only for local plain-TCP Compose/CI Postgres. |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | Optional | `'true'` (`'false'` skips CA verification) | No | Default strict CA verification. Set `'false'` in `render.yaml` for Render internal PostgreSQL self-signed cert; never disable globally via `NODE_TLS_REJECT_UNAUTHORIZED=0`. |
| `DATABASE_SSL_CA` | Optional | Unset | No | Inline PEM CA certificate string for PostgreSQL TLS verification. |
| `DATABASE_SSL_CA_FILE` / `PGSSLROOTCERT` | Optional | Unset | No | Path to a valid `.pem` root CA certificate (`must contain -----BEGIN CERTIFICATE-----`). |
| `PG_POOL_MAX` | Optional | `20` | No | Maximum PostgreSQL connection pool size (`postgresLedgerStore.ts`). |
| `PG_CONNECT_TIMEOUT_MS` | Optional | `5000` | No | PostgreSQL connection timeout in milliseconds. |
| `TRUST_PROXY_HOPS` | Optional | `1` when `RENDER=true`, else `0` (`0`–`4`) | No | Number of trusted reverse-proxy hops for `req.ip` / rate limiting (blocks spoofed `X-Forwarded-For`). |
| `RENDER` | Platform | `'true'` on Render | No | Automatically injected by Render to default proxy trust cleanly. |
| `CORS_ORIGIN` | Recommended | Unset (allows local origins / Render wildcard rules) | No | Comma-separated allowed web origins (`https://hot-recharge-zimbabwe.vercel.app,http://localhost:8081,http://localhost:19006`). |
| `JWT_SECRET` | **Required in prod** | Dev fallback only; fails boot in `production` if unset | **Yes** | Signs and verifies gateway session JWTs (`render.yaml` auto-generates cleanly). |
| `HOT_RECHARGE_BASE_URL` | Optional | `https://ssl.hot.co.zw/api/v3/` (alias: `HOT_API_BASE_URL`) | No | Upstream HOT V3 API root. Validated to require `https:` with no embedded user/pass/query. |
| `HOT_RECHARGE_ACCESS_CODE` | Live HOT V3 | Unset (alias: `HOT_API_EMAIL`) | **Yes** | Master API user identifier registered on `https://www.hot.co.zw/register`. Must be paired with password. |
| `HOT_RECHARGE_PASSWORD` | Live HOT V3 | Unset (alias: `HOT_API_PASSWORD`) | **Yes** | HOT V3 API user password (used for 30-min Bearer token retrieval & refresh). |
| `HOT_RECHARGE_API_TOKEN` | Optional | Unset | **Yes** | Optional pre-issued upstream Bearer token override. |
| `HOT_LIVE_OPERATOR_USER_IDS` | Operator gate | Empty set (live upstream disabled for users) | Sensitive | Comma-separated user IDs permitted to execute **real-float** HOT V3 transactions (keeps Guest Preview & normal traffic isolated). |
| `RECONCILIATION_USER_IDS` | Admin gate | Empty set | Sensitive | Comma-separated user IDs permitted to access `/api/v3/admin/reconciliation`, `/api/v3/admin/controls`, `/api/v3/admin/metrics`, and `/api/v3/database/*`. |
| `ECOCASH_API_URL` | Optional rail | Unset (`UNCONFIGURED`) | No | Live EcoCash merchant collection endpoint (remains `available: false` until configured). |
| `ECOCASH_WEBHOOK_SECRET` | Optional rail | Auto-generated on Render | **Yes** | HMAC webhook verification secret for EcoCash callbacks. |
| `ONEMONEY_API_URL` | Optional rail | Unset (`UNCONFIGURED`) | No | Live OneMoney merchant collection endpoint (remains `available: false` until configured). |
| `ONEMONEY_WEBHOOK_SECRET` | Optional rail | Auto-generated on Render | **Yes** | HMAC webhook verification secret for OneMoney callbacks. |
| `ZIMRA_DEVICE_ID` | Optional | `'FDMS-HRE-0091'` | No | Fiscal receipt device identifier (`zimraFiscal.ts`). |
| `ZIMRA_FDMS_ENDPOINT` | Optional | Unset | No | External ZIMRA FDMS endpoint (when set with `ZIMRA_PRIVATE_KEY` & `ZIMRA_DEVICE_ID`, switches status to `EXTERNAL_FDMS_CONFIGURED`). |
| `ZIMRA_PRIVATE_KEY` | Optional | Dev HMAC fallback | **Yes** | Private key / HMAC secret for ZIMRA fiscal invoice signing (`zimraFiscal.ts`). |

---

## 2. Mobile & Web Client (`mobile/src/core/config/endpoints.ts`, `websocket.ts`, `mobile/.env*`)

All `EXPO_PUBLIC_*` variables are **public build-time constants** inlined by Metro / Expo Web export.

| Variable | Dev Value (`mobile/.env`) | Production Value (Render Target) | Purpose |
|---|---|---|---|
| `EXPO_PUBLIC_API_URL` | `http://localhost:5000` | `https://hot-recharge-v3-gateway.onrender.com` | Root gateway URL (`normalizeServerRoot` appends `/api/v3` and `/api/auth` cleanly). |
| `EXPO_PUBLIC_WS_URL` | `ws://localhost:5000` | `wss://hot-recharge-v3-gateway.onrender.com` | Live WebSocket push URL (`useLiveTokenPush`). |
| `EXPO_PUBLIC_APP_ENV` | `development` | `production` | Build environment tag (`mobile/eas.json` & Vercel). |
| `EXPO_PUBLIC_APP_NAME` | `"HOT Recharge"` | `"HOT Recharge"` | Display title metadata. |
| `EXPO_PUBLIC_COMPETITION` | `"CSZ Hackathon 2026"` | `"CSZ Hackathon 2026"` | Hackathon attribution metadata. |
| `EXPO_PUBLIC_AUTHOR` | `"Brian Lupao"` | `"Brian Lupao"` | Candidate attribution. |
| `EXPO_PUBLIC_INSTITUTION` | `"Africa University"` | `"Africa University"` | Institution attribution. |
| `EXPO_PUBLIC_SUPPORT_EMAIL` | `"lupaobrian98@gmail.com"` | `"lupaobrian98@gmail.com"` | Support contact metadata. |
| `EXPO_PUBLIC_SUPPORT_PHONE` | `"+263784529134"` | `"+263784529134"` | Footer support number. |

> [!IMPORTANT]
> **`verify-codex-gate.ps1 -WithWebBuild` Warning:** `mobile/.env` points to `http://localhost:5000` for local development. Always export `mobile/dist` with Render production `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WS_URL`, and `EXPO_PUBLIC_APP_ENV=production` overrides before deploying `mobile/dist` to Vercel — do **not** run `-WithWebBuild` blindly before a Vercel upload.

---

## 3. Cloud Platforms & CI Environments Matrix

### A. Render (`render.yaml` -> `hot-recharge-v3-gateway` & `hot-recharge-ledger-db`)
- **Pre-wired in `render.yaml`:** `NODE_ENV=production`, `DATABASE_URL` (linked from `hot-recharge-ledger-db`), `DATABASE_SSL="true"`, `DATABASE_SSL_REJECT_UNAUTHORIZED="false"`, `STORE_DRIVER=postgres`, `TRUST_PROXY_HOPS="1"`, `HOT_RECHARGE_BASE_URL=https://ssl.hot.co.zw/api/v3/`, `CORS_ORIGIN=https://hot-recharge-zimbabwe.vercel.app,http://localhost:8081,http://localhost:19006`, plus auto-generated `JWT_SECRET`, `ECOCASH_WEBHOOK_SECRET`, and `ONEMONEY_WEBHOOK_SECRET`.
- **Manual `sync: false` secrets in Render Dashboard (`Environment` tab):**
  - `HOT_RECHARGE_ACCESS_CODE`
  - `HOT_RECHARGE_PASSWORD`
  - `HOT_LIVE_OPERATOR_USER_IDS` *(verify your operator user ID is included before running live ProductID `100` proof)*
  - `RECONCILIATION_USER_IDS` *(verify your admin user ID is included before querying `/api/v3/admin/reconciliation`)*
- **Critical Free-Tier Warning:** `hot-recharge-ledger-db` (created `13 Dec 2026`) expires ~**`12 January 2027`** (before the `18 Jan 2027` deadline). Back up via `pg_dump` and renew/upgrade between `05–10 Jan 2027`, then verify `GET https://hot-recharge-v3-gateway.onrender.com/api/ready` returns `200 OK`.

### B. Vercel (`hot-recharge-zimbabwe`, `https://hot-recharge-zimbabwe.vercel.app`)
- **Project Environment Variables (Configured on `Production`; add to `Preview` via Dashboard or per `<gitbranch>` if needed):**
  - `EXPO_PUBLIC_API_URL` = `https://hot-recharge-v3-gateway.onrender.com`
  - `EXPO_PUBLIC_WS_URL` = `wss://hot-recharge-v3-gateway.onrender.com`
  - `EXPO_PUBLIC_APP_ENV` = `production`
- Deployed static assets come from `mobile/dist` (exported with Render env vars and containing `download.html` + `apk-qr.png`).

### C. Expo EAS (`mobile/eas.json`, Project `5bf69ecb-87ef-4ed6-baaa-5e3ab8881b54`)
- `preview` (`.apk`, Android API 24+) and `production` (`.aab` / iOS) profiles both inject `EXPO_PUBLIC_API_URL=https://hot-recharge-v3-gateway.onrender.com`, `EXPO_PUBLIC_WS_URL=wss://hot-recharge-v3-gateway.onrender.com`, and `EXPO_PUBLIC_APP_ENV=production`.
- Signing credentials (Android Keystore) live safely on Expo EAS servers via remote credentials (`cli.appVersionSource: "remote"`).
- **Critical Preview APK Expiry:** Internal preview APK `a704916b-259e-4a35-8e61-12c691b43e5b` expires **`30 December 2026`**. Rebuild `eas build -p android --profile preview` in early-to-mid January 2027 and update `mobile/public/download.html`.

### D. Docker Compose (`docker-compose.yml` & `docker-compose.prod.yml`)
- **Local Stack (`docker-compose.yml`):** Defaults `POSTGRES_USER=hot_user`, `POSTGRES_PASSWORD=hot_local_dev_password`, `POSTGRES_DB=hot_recharge`, `STORE_DRIVER=postgres`, `EXPO_PUBLIC_API_URL=http://localhost:5000`, `EXPO_PUBLIC_WS_URL=ws://localhost:5000`.
- **Production Stack (`docker-compose.prod.yml`):** Fails fast unless `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`, and `JWT_SECRET` are supplied in the host environment; uses matching `${POSTGRES_USER}`/`${POSTGRES_DB}` in `pg_isready`, `STORE_DRIVER=postgres`, Node healthcheck on `/api/health`, and `:-` optional passthroughs for HOT V3 & payment secrets.

### E. GitHub Actions (`.github/workflows/server-ci.yml` & `mobile-ci.yml`)
- **`Server CI`:** Uses ephemeral service container credentials `POSTGRES_USER=hot_ci_user`, `POSTGRES_PASSWORD=hot_ci_password`, `POSTGRES_DB=hot_ci_test`, and `TEST_POSTGRES_URL=postgresql://hot_ci_user:hot_ci_password@127.0.0.1:5432/hot_ci_test` (with `server/tests/helpers/tempPostgres.ts` creating/dropping isolated per-test databases). Production Compose syntax check supplies validation-only dummy CI strings (`ci_only_validation_value`).
- **`Mobile CI`:** Runs `npx tsc --noEmit`, `npm test` (`26/26` MVVM/WCAG/behavior checks), `npm run build:web` with `EXPO_PUBLIC_API_URL=http://127.0.0.1:5000`, builds `mobile/Dockerfile`, and validates `docker-compose.yml`.

---

## 4. Test Harness Environment Variables (`server/tests`)

| Variable | Where Used | Purpose |
|---|---|---|
| `TEST_POSTGRES_URL` | `server/tests/helpers/tempPostgres.ts` | Points integration tests at an external PG16 server; helper creates unique per-test DBs (`CREATE DATABASE`) and drops them cleanly on close. |
| `PG_BIN_DIR` | `server/tests/helpers/tempPostgres.ts` | Optional path override to PostgreSQL 16 `bin/` directory (`initdb`, `pg_ctl`, `pg_dump`, `psql`) when auto-discovery defaults don't match. |
