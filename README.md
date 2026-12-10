# HOT Recharge Next-Gen Mobile Application & API Gateway

<div align="center">

![HOT Recharge](https://img.shields.io/badge/HOT_Recharge-V3_API-E51937?style=for-the-badge&logo=fire&logoColor=white)
![CSZ Hackathon](https://img.shields.io/badge/CSZ_Hackathon-Round_1_Selected-0A2540?style=for-the-badge&logo=shield&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-Expo_55_MVVM-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-TypeScript_Enterprise_Gateway-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Platform](https://img.shields.io/badge/Platform-Android_API_24%2B_%7C_iOS_%7C_Web-orange?style=for-the-badge)

**"YOUR CODE. THE NEXT RECHARGE."**  
*An enterprise-grade, MVVM-architected, offline-resilient utility & airtime platform built for the Computer Society of Zimbabwe (CSZ) × HOT Recharge App Hackathon (Round 1: 08 Dec 2026 – 18 Jan 2027).*  

**🌐 Live Public Deployment (Vercel Production):** [https://hot-recharge-zimbabwe.vercel.app](https://hot-recharge-zimbabwe.vercel.app)  
**📲 Permanent Native Android APK Download Hub:** [https://hot-recharge-zimbabwe.vercel.app/download.html](https://hot-recharge-zimbabwe.vercel.app/download.html)  
**🧭 Competition & Audit Command Hub (`00`–`12`):** [`Competition-Tracking-Hub/00_MASTER_INDEX_AND_TRACKING_DASHBOARD.md`](./Competition-Tracking-Hub/00_MASTER_INDEX_AND_TRACKING_DASHBOARD.md)  
**📋 Round 1 Done vs. Pending Register:** [`docs/ROUND_1_EXECUTION_REGISTER.md`](./docs/ROUND_1_EXECUTION_REGISTER.md)

</div>

---

## 🎯 Why React Native + Clean-MVVM (`Android API 24+` & Native `iOS / Swift` Portability)

The official CSZ × HOT Recharge Round 1 Brief calls for **`Flutter, React Native, .NET MAUI, Kotlin (with ability to port for SWIFT)`** combined with **`MVVM Architecture`** — addressing both **business/regulatory compliance** and **engineering maintainability**:

| Design Choice | How It Directly Satisfies HOT Recharge's Engineering & Business Brief |
| :--- | :--- |
| **React Native (`Expo 55`, TypeScript) + Hermes** | Explicitly approved cross-platform stack: runs Lean Hermes bytecode on **`Android API 24` (`Android 7.0`, `<2GB RAM`)** today while natively compiling to **iOS (`Swift` / Objective-C)** tomorrow with zero business-logic rewrite. |
| **100% Uniform MVVM (`11/11` Screens ↔ ViewModels)** | Strict separation of **Views** (`screens/`), **ViewModels** (`viewmodels/`), and **Model/Domain Repositories**, mirroring `.NET MAUI` (`Hot.Web.Api.Sdk`) and iOS `Swift` MVVM conventions for effortless handover. |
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
   - Dedicated ViewModels in `mobile/src/viewmodels/` across **every screen** (`useDashboardViewModel`, `useAirtimeViewModel`, `useZesaViewModel`, `useUtilitiesViewModel`, `useDynamicCatalogViewModel`, `useVaultViewModel`, `useWalletViewModel`, `useAuthViewModel`, `useMeterFleetViewModel`, `useAnalyticsViewModel`, `useAgentViewModel`).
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
* [Node.js](https://nodejs.org/) v18+
* PowerShell (Windows) or Terminal (macOS/Linux)

### 1. Start the API Gateway Server
```powershell
cd server
npm install
# Optional: copy .env.example to .env and set HOT_RECHARGE_ACCESS_CODE & HOT_RECHARGE_PASSWORD
npm run dev
```
* Server runs at `http://localhost:5000` (`GET /api/health`)
* Run automated test suite (**17/17 passing tests**):
```powershell
npm test
```

### 2. Start or Build the Mobile Client (Expo 55)
```powershell
cd mobile
npm install
npm run web
```
* Pre-flight health check (`20/20` checks): `npx expo-doctor`
* Build installable Android `.apk` (Android 7.0 / API 24+):
```powershell
eas login
eas build -p android --profile preview
```

---

## 📂 Repository Directory Layout

```text
hot-recharge-app/
├── mobile/                      # Cross-Platform React Native (Expo 55) App
│   ├── assets/                  # Branded icon.png, adaptive-icon.png, favicon.png
│   ├── src/
│   │   ├── components/          # Atomic UI primitives & domain subcomponents
│   │   ├── context/             # AuthContext.tsx, WalletContext.tsx (4 StockAccounts)
│   │   ├── hooks/               # useResponsive.ts
│   │   ├── navigation/          # AppNavigator.tsx (Bottom Tabs + Stack incl. Utilities)
│   │   ├── screens/             # Dashboard, Zesa, Airtime, Utilities (TelOne/Nyaradzo),
│   │   │                        # Vault, Wallet, MeterFleet, Analytics, Agent, Login, Landing
│   │   ├── viewmodels/          # 11 Uniform MVVM ViewModels (1:1 per screen across app)
│   │   ├── services/            # api.ts, auth.ts (V3 client, 4 StockAccounts, Outbox, Vault)
│   │   ├── theme/               # tokens.ts, theme.ts
│   │   └── types/               # TypeScript domain interfaces
│   ├── app.json                 # Expo SDK 55 native configuration (Android API 24+)
│   ├── eas.json                 # EAS Build profiles (APK preview & AAB production)
│   └── package.json
│
├── server/                      # Enterprise API Gateway & HOT Recharge V3 Adapter
│   ├── src/
│   │   ├── adapters/            # hotRechargeV3.ts (30-min Refresh, Stock, Products/0, Recharge)
│   │   ├── routes/              # api.ts (/api/v3/*), auth.ts (/api/auth/*), webhooks.ts
│   │   ├── services/            # database.ts, mockData.ts, zimraFiscal.ts
│   │   ├── db/                  # postgres.ts & schema.sql (PostgreSQL + atomic JSON fallback)
│   │   ├── types/               # V3 OpenAPI TypeScript contracts
│   │   ├── __tests__/           # suite.test.ts (17/17 passing tests across 5 suites)
│   │   └── server.ts            # Express + WebSockets + Per-Endpoint Rate Limiters
│   └── package.json
│
├── Competition-Tracking-Hub/    # Numbered Pitch, Handover, Email Decode & Audit Vault (00–12)
└── docs/                        # Canonical Specifications, Dossier, Execution Register & V3 Specs
    ├── OFFICIAL_COMPETITION_TIMELINE_AND_BRIEF_ANALYSIS.md
    ├── ROUND_1_EXECUTION_REGISTER.md               # Done vs. Not Yet Done master ledger
    ├── HOT_RECHARGE_SYSTEM_DOSSIER_AND_USER_MANUAL.md # Executive dossier & user manual
    ├── ARCHITECTURE.md                             # MVVM, 30-min JWT refresh & V3 flows
    ├── PRD_AND_SPECIFICATION.md                    # Product requirements specification
    ├── ENTRY_GUIDE_ALIGNMENT.md                    # Round 1 judging criteria & pilot rubric
    └── api-specs/                                  # Official HOT API V3 OpenAPI markdown specs
```

---

<div align="center">
<b>Authored by Brian Lupao (Africa University)</b><br>
<i>Department of Computer Science & IT • College of Engineering & Applied Sciences</i><br>
<b>"YOUR CODE. THE NEXT RECHARGE."</b>
</div>
