# HOT Recharge Next-Gen Mobile Application & API Gateway

> **Current, verified status:** read [`docs/SYSTEM_DOCUMENT_AS_BUILT.md`](./docs/SYSTEM_DOCUMENT_AS_BUILT.md). It marks every claim as verified, not verified or not built, and lists where this README is out of date (for example the mobile test count and the screen count).

> **Checkpoint 7 · Real-money pilot on hold.** The restricted gateway defaults to locked purchases. Only an approved, prefunded wallet pilot is supported. External collections and demo fiscal issuance are unavailable in production. See the [pilot runbook and verification results](Competition-Tracking-Hub/19_CODEX_CHECKPOINT_7_CONTROLLED_PILOT.md).

<div align="center">

![HOT Recharge](https://img.shields.io/badge/HOT_Recharge-V3_API-E51937?style=for-the-badge&logo=fire&logoColor=white)
![CSZ Hackathon](https://img.shields.io/badge/CSZ_Hackathon-Round_1_Selected-0A2540?style=for-the-badge&logo=shield&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-Expo_55_MVVM-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-TypeScript_Enterprise_Gateway-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Platform](https://img.shields.io/badge/Platform-Android_API_24%2B_%7C_iOS_%7C_Web-orange?style=for-the-badge)

**"YOUR CODE. THE NEXT RECHARGE."**  
*An enterprise-grade, MVVM-architected, offline-resilient utility & airtime platform built for the Computer Society of Zimbabwe (CSZ) × HOT Recharge App Hackathon (Round 1: 08 Dec 2026 – 18 Jan 2027).*  

**🌐 Live Public Deployment (Vercel Production):** [https://hot-recharge-zimbabwe.vercel.app](https://hot-recharge-zimbabwe.vercel.app)  
**⚙️ Live HTTPS HOT V3 Gateway (Render):** [https://hot-recharge-v3-gateway.onrender.com/api/ready](https://hot-recharge-v3-gateway.onrender.com/api/ready) ([Health](https://hot-recharge-v3-gateway.onrender.com/api/health) · [Payment Methods](https://hot-recharge-v3-gateway.onrender.com/api/v3/payments/methods))  
**📲 Permanent Native Android APK Download Hub:** [https://hot-recharge-zimbabwe.vercel.app/download.html](https://hot-recharge-zimbabwe.vercel.app/download.html)  
**🧭 Competition & Audit Command Hub (`00`–`30`):** [`Competition-Tracking-Hub/00_MASTER_INDEX_AND_TRACKING_DASHBOARD.md`](./Competition-Tracking-Hub/00_MASTER_INDEX_AND_TRACKING_DASHBOARD.md)  
  - [Production Readiness Ledger (`13`)](./Competition-Tracking-Hub/13_ANTIGRAVITY_PRODUCTION_READINESS_LEDGER.md) · [Round 1 Pilot Pack (`14`)](./Competition-Tracking-Hub/14_ROUND_1_SUBMISSION_AND_PILOT_PACK.md) · [CSZ Submission & Pitch (`15`)](./Competition-Tracking-Hub/15_CSZ_ROUND_1_SUBMISSION_EMAIL_AND_PITCH_PACK.md) · [Env Vars & Cloud Config (`16`)](./Competition-Tracking-Hub/16_ENVIRONMENT_VARIABLES_SECRETS_AND_CLOUD_CONFIG_GUIDE.md) · [Checkpoint 17 Audit & Hardening (`30`)](./Competition-Tracking-Hub/30_ANTIGRAVITY_CHECKPOINT_17_INDEPENDENT_AUDIT_AND_HARDENING.md)  
**📋 Round 1 Done vs. Pending Register:** [`docs/ROUND_1_EXECUTION_REGISTER.md`](./docs/ROUND_1_EXECUTION_REGISTER.md)

</div>

---

## 🎯 Why React Native + Clean-MVVM (`Android API 24+` & Native `iOS / Swift` Portability)

The official CSZ × HOT Recharge Round 1 Brief calls for **`Flutter, React Native, .NET MAUI, Kotlin (with ability to port for SWIFT)`** combined with **`MVVM Architecture`** — addressing both **business/regulatory compliance** and **engineering maintainability**:

| Design Choice | How It Directly Satisfies HOT Recharge's Engineering & Business Brief |
| :--- | :--- |
| **React Native (`Expo 55`, TypeScript) + Hermes** | Explicitly approved cross-platform stack: runs Lean Hermes bytecode on **`Android API 24` (`Android 7.0`, `<2GB RAM`)** today while natively compiling to **iOS (`Swift` / Objective-C)** tomorrow with zero business-logic rewrite. |
| **100% Uniform MVVM (`14/14` Screens ↔ ViewModels, plus a presentation-only Landing page)** | Strict separation of **Views** (`screens/`), **ViewModels** (`viewmodels/`), and **Model/Domain Repositories**, mirroring `.NET MAUI` (`Hot.Web.Api.Sdk`) and iOS `Swift` MVVM conventions for effortless handover. |
| **RBZ & ZIMRA 4-StockAccount Segregation** | Mirrors HOT V3's 4 regulatory wallets (`#1 ZiG`, `#2 ZiG Utility`, `#3 USD`, `#4 USD Utility`) honoring Zimbabwe's `0% VAT` / IMTT utility rules vs `15% VAT` telecoms. |
| **30-Min JWT Refresh + Dynamic V3 Explorer** | Auto-rotates 30-min Bearer tokens via `POST /identity/refresh`, prioritizes **`ProductID 100`** USD Pinless, dynamically renders `GET /products/0` & `/query/stock/{id}`, and audits `SUCCESS` & `FAILED` tokens/PINs offline. |
| **`hot.co.zw/register` Parity + WAF / Rate-Limit Blueprint** | Implements matching onboarding fields alongside per-endpoint rate limiting, CAPTCHA verification, and scanner bot rejection aligned with HOT Recharge's Cloudflare WAF mobile API roadmap. |

---

## 📲 Judge 1-Scan Native Android APK & Physical Hardware Proof

Scan the permanent QR code below with any Android phone camera to install the signed **`zw.co.hotrecharge.app`** `.apk` (Android 7.0 / API 24+, `<2GB RAM` optimized):

| 1-Scan Android APK Install | Physical Device: 4 StockAccounts | Physical Device: 0% VAT Utility Wallet | Physical Device: Verified CSZ Profile |
| :---: | :---: | :---: | :---: |
| <img src="./docs/assets/hot-recharge-apk-qr.png" width="180" alt="HOT Recharge APK QR" /> | <img src="./docs/assets/phone-1-home-4-stockaccounts.jpg" width="160" alt="4 StockAccounts on Android" /> | <img src="./docs/assets/phone-2-wallet-utility-topup.jpg" width="160" alt="USD Utility Wallet on Android" /> | <img src="./docs/assets/phone-3-verified-profile.jpg" width="160" alt="Verified Profile on Android" /> |

---

## 🏆 Round 1 Alignment & Key Architectural Innovations

1. **Full HOT Recharge V3 OpenAPI Integration (`https://ssl.hot.co.zw/api/v3/`):**
   - **30-Minute JWT Refresh Lifecycle:** Authenticates via `POST /identity/login`, decodes JWT `exp`, and automatically rotates expiring tokens via `POST /identity/refresh`.
   - **4 Regulatory StockAccounts (`GET /account/balance/{AccountTypeId}`):** Segregates `#1 ZiG`, `#2 ZiG Utility (0% VAT/IMTT)`, `#3 USD`, and `#4 USD Utility (0% VAT/IMTT)`.
   - **ProductID 100 First Integration:** Dedicated tab for Universal USD Pinless Airtime (`ProductId: 100`) and ZiG Pinless (`ProductId: 110`).
   - **Complete Zimbabwe Telecom & Utility Coverage:**
     - **ZETDC Prepaid Electricity:** `ProductId: 41` (USD) & `24` (ZiG) with meter verification and stepped Lifeline kWh calculator.
     - **MNO Airtime & Dynamic Bundles:** Econet (`101`, `7`, `111`, `16`), NetOne (`102`), Telecel (`103`, `6`) via `GET /query/stock/{ProductId}`.
     - **16-Digit Recharge PIN Vouchers:** NetOne EVD / PIN stock (`ProductId: 35`) dispensing voucher PINs + serial numbers.
     - **TelOne Fixed & Broadband:** Voice, Fiber/ADSL, and LTE (`ProductId: 30`, `31`, `40` across ZiG & USD).
     - **Nyaradzo Funeral Services:** Policy verification and premium payments (`ProductId: 15`) with `NotifyNumber` SMS support.

2. **100% Uniform MVVM Architecture & Dynamic V3 Schema Engine:**
   - Dedicated ViewModels in `mobile/src/viewmodels/` for **every screen except the presentation-only Landing page** (`useDashboardViewModel`, `useAirtimeViewModel`, `useZesaViewModel`, `useUtilitiesViewModel`, `useDynamicCatalogViewModel`, `useVaultViewModel`, `useWalletViewModel`, `useAuthViewModel`, `useMeterFleetViewModel`, `useAnalyticsViewModel`, `useAgentViewModel`, `useMoreViewModel`, `useSettingsViewModel`, `useManualViewModel`). A guard test fails the build if a screen skips its ViewModel or calls the network or storage directly.
   - **Dynamic HOT V3 Product Explorer (`DynamicCatalogScreen.tsx`):** Consumes `GET /products/0` and auto-generates input fields from any product's `requiredOptions`, `metaData`, and `/query/stock/{ProductId}` with zero hardcoded forms.
   - Reusable UI primitives in `mobile/src/components/ui/`: `<Container>`, `<Card>`, `<Button>`, `<Badge>`, `<Input>`, `<Tabs>`, `<PageHeader>`, `<KpiCard>`, `<DataRow>`, and `<KeyboardSafeScroll>`.

3. **Transactions, Tokens & PINs Vault (`SUCCESS` & `FAILED` Auditing):**
   - Persists both **20-digit ZETDC electricity tokens** and **16-digit recharge PINs** locally in `@hot_recharge_offline_vault` for zero-data blackout access.
   - Records and filters both **`SUCCESS`** and **`FAILED`** transactions and supports live status re-verification via `GET /query/transaction/{AgentReference}`.
   - Store-and-forward outbox (`@hot_recharge_offline_outbox`) queues offline requests until connectivity resumes.

4. **Two-Stage Idempotent Reservation & Atomic Ledger:**
   - Implements `MakeReservation` on `POST /products/recharge` and finalization/cancellation on `POST /products/recharge/complete`.
   - Atomic tempfile-write-and-rename persistence (`server/src/services/database.ts`) prevents JSON ledger corruption on abrupt power loss.

5. **Registration Aligned with `hot.co.zw/register` & Per-Endpoint Rate Limiting:**
   - Onboarding supports Account Types (`Individuals`, `Retail`, `Corporates`, `API Users`), Account Name, National ID, Mobile, Email, Referred By, strict PIN enforcement, anti-bot verification, and Terms acceptance.
   - Sliding-window per-endpoint rate limiters (`register`: 8/min, `login`: 15/min, `recharge`: 45/min, `global`: 120/min), scanner bot rejection, OWASP headers, and PBKDF2-SHA256 PIN hashing.

6. **Value-Added Enterprise Modules:**
   - **Multi-Meter Fleet Manager** for 1-tap batch landlord/campus ZESA recharges.
   - **ZIMRA S.I. 127 Fiscal Invoice Engine** (15% VAT breakdown & cryptographic verification QR).
   - **Android API 24 (`<2GB RAM`) Readiness:** Passes **`20/20` `expo-doctor` checks** with Hermes bytecode execution and lean permissions.

---

## 🛠️ Quickstart & Local Setup

### Prerequisites
* [Node.js](https://nodejs.org/) v20+
* PowerShell (Windows) or Terminal (macOS/Linux)

### 1. Start the API Gateway Server
```powershell
cd server
npm install
# Optional: copy server/.env.example to server/.env and configure HOT V3 / PostgreSQL credentials
npm run dev
```
* Server runs at `http://localhost:5000` (`GET /api/health` and `GET /api/ready`)
* Run automated unit, integration, DR (`pg_dump`/`psql`), rollback, double-entry journal, and architecture suite (**246/246 passing**, including the original `suite.test.ts` at `17/17`):
```powershell
npm test
```

### 2. Start or Build the Mobile Client (Expo 55)
```powershell
cd mobile
npm install
npm run web
```
* Run mobile behavioral, MVVM, WCAG contrast, safe-area, input/button, plain-words, report-export, web-address, preview-isolation and ORAC-iOS guard tests (**84/84 passing**):
```powershell
npm test
```
* Check mobile types and produce the static web bundle:
```powershell
npx tsc --noEmit
npm run build:web
```
> **Note for Vercel production builds:** `mobile/.env` points to `http://localhost:5000` for local development. Always set `EXPO_PUBLIC_API_URL=https://hot-recharge-v3-gateway.onrender.com`, `EXPO_PUBLIC_WS_URL=wss://hot-recharge-v3-gateway.onrender.com`, and `EXPO_PUBLIC_APP_ENV=production` before exporting a production bundle (or use Vercel project env vars / `mobile/eas.json`).
* Pre-flight health check (`20/20` checks): `npx expo-doctor`
* Build installable Android `.apk` (Android 7.0 / API 24+):
```powershell
eas login
eas build -p android --profile preview
```

### 3. Optional: Container Stacks (`docker-compose.yml` & `docker-compose.prod.yml`)

From the repository root, start PostgreSQL 16, the API gateway, and the static mobile web client:
```powershell
docker compose up --build
```
* Mobile web: `http://localhost:8080`
* Gateway health: `http://localhost:5000/api/health`
* Production Compose requires `DATABASE_URL` for an external PostgreSQL service with verified TLS and a dedicated `JWT_SECRET`. The gateway binds to loopback behind an HTTPS proxy. Keep the pilot disabled while validating the deployment.

### 4. PostgreSQL 16 Capacity, Financial Concurrency & Disaster Recovery
* **Isolated PG16 Synthetic Benchmark (`scaleBenchmark.ts` & `financialConcurrencyBenchmark.ts`):** Verified against isolated PostgreSQL 16 (TLS 1.3, `fsync=on`, `synchronous_commit=on`) and JSON ledgers across multi-worker concurrency, atomic wallet debits/claims, append-only double-entry `ledger_entries` journal auditing, and `UNLOGGED` quota buckets. *(Synthetic benchmarks measure local/isolated infrastructure only and do not establish live carrier settlement capacity.)*
* **Verified Recovery & Rollbacks:** Automated integration suite executes real `pg_dump`/`psql` restoration and forward and rollback (`001`–`009`) migrations.

### 5. Environment Variables, Secrets & Cloud Config Summary
Full reference, secret rules, and Render / Vercel / EAS checklists live in [`16_ENVIRONMENT_VARIABLES_SECRETS_AND_CLOUD_CONFIG_GUIDE.md`](./Competition-Tracking-Hub/16_ENVIRONMENT_VARIABLES_SECRETS_AND_CLOUD_CONFIG_GUIDE.md):

| Surface | Config File / Platform | Key Variables |
|---|---|---|
| **Gateway Runtime (Dev)** | `server/.env` (from `server/.env.example`, **never committed**) | `PORT`, `STORE_DRIVER`, `DATABASE_URL`, `DATABASE_SSL*`, `JWT_SECRET`, `HOT_RECHARGE_BASE_URL`, `HOT_RECHARGE_ACCESS_CODE`, `HOT_RECHARGE_PASSWORD`, `HOT_LIVE_OPERATOR_USER_IDS`, `RECONCILIATION_USER_IDS` |
| **Render Cloud Gateway** | [`render.yaml`](./render.yaml) + Render Dashboard (`sync: false` secrets) | Pre-wires PostgreSQL + TLS + `JWT_SECRET` + `CORS_ORIGIN`; set `HOT_RECHARGE_*` and operator/reconciler IDs in Render Dashboard *(renew Free DB before `~12 Jan 2027`)* |
| **Vercel Web PWA (`hot-recharge-zimbabwe`)** | Vercel Project Env (`Production`; `Preview` optional per branch) | `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WS_URL`, `EXPO_PUBLIC_APP_ENV` (public non-sensitive URLs pointing to Render) |
| **Mobile / EAS APK** | [`mobile/eas.json`](./mobile/eas.json) (`preview` & `production`) | `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WS_URL`, `EXPO_PUBLIC_APP_ENV` *(rebuild APK before `30 Dec 2026` expiry)* |
| **CI Pipelines** | [`.github/workflows/`](./.github/workflows) | `Server CI`: `TEST_POSTGRES_URL` with isolated per-test PG16 DBs, JSON concurrency stress check, and Docker/Compose checks; `Mobile CI`: TypeScript + `84/84` tests + Docker/Compose |

---

## 📂 Repository Directory Layout

```text
hot-recharge-app/
├── mobile/                         # Expo 55 client, Android API 24+, and static web app
│   ├── src/
│   │   ├── components/             # Accessible shared controls and feature components
│   │   ├── context/                # Auth, wallet, and persisted theme contexts
│   │   ├── core/                   # API endpoints/client, secure storage, network, outbox
│   │   ├── data/                   # HOT V3 data sources and feature repositories
│   │   ├── domain/                 # Recharge entities, contracts, validation, tariff logic
│   │   ├── navigation/             # AppNavigator.tsx (safe-area-aware tabs and stack)
│   │   ├── screens/                # Landing, auth, dashboard, wallet, recharge, and reports
│   │   ├── services/               # Backward-compatible api.ts and auth.ts re-export shims
│   │   ├── theme/                  # Dark and Sunlight palettes and shared tokens
│   │   └── viewmodels/             # Screen behavior, session, recharge, wallet, and analytics
│   ├── tests/                      # 36 MVVM, behavioral, contrast, safe-area, and guard checks
│   ├── Dockerfile                  # Expo web export served by Nginx
│   ├── nginx.conf
│   ├── app.json                    # Native configuration (Android API 24+, backups disabled)
│   └── package.json
│
├── server/                         # Modular TypeScript gateway and HOT Recharge V3 adapter
│   ├── src/
│   │   ├── config/                 # Validated configuration and Harare defaults
│   │   ├── domain/                 # Money, VAT, tariff, and repository contracts
│   │   ├── infrastructure/         # HOT V3, PostgreSQL/JSON ledger, and security adapters
│   │   ├── middleware/             # Auth, WAF, rate limits, correlation, validation, audit
│   │   ├── modules/                # Auth, accounts, catalog, recharges, assistant, and more
│   │   ├── __tests__/suite.test.ts # Original compatibility suite (17/17 passing)
│   │   ├── app.ts, router.ts       # Express factory and modular route wiring
│   │   └── server.ts               # HTTP/WebSocket listener and graceful shutdown
│   ├── migrations/                 # Forward & rollback SQL schemas (001-009)
│   ├── tests/                      # Unit, integration, DR, PG16 scale, and route guards
│   ├── Dockerfile                  # Multi-stage Node 20, non-root, health-checked gateway
│   └── package.json                # Server test suite (244/244 passing)
│
├── .github/workflows/              # Path-filtered server and mobile CI
├── docker-compose.yml              # PostgreSQL 16, gateway, and mobile-web services
├── docker-compose.prod.yml         # Gateway with externally managed PostgreSQL
├── Competition-Tracking-Hub/       # Baseline docs (00-12) and checkpoint ledgers & guides (13-30)
└── docs/                           # Canonical specifications, dossier, and execution register
```

---

<div align="center">
<b>Authored by Brian Lupao (Africa University)</b><br>
<i>Department of Computer Science & IT • College of Engineering & Applied Sciences</i><br>
<b>"YOUR CODE. THE NEXT RECHARGE."</b>
</div>
