# HOT Recharge Next-Gen Mobile & API Gateway
## Executive Project Dossier & Official User Manual (Round 1 & National Pilot Edition)

> **Historical document (written during the competition build).** For what is built today, and what has and has not been verified, read [`SYSTEM_DOCUMENT_AS_BUILT.md`](./SYSTEM_DOCUMENT_AS_BUILT.md). Section 11 of that file lists what is out of date here, including the screen count, the sign-out location, test counts and the iOS claims.

**Competition:** Computer Society of Zimbabwe (CSZ) × HOT Recharge App Hackathon  
**Round 1 Build Window:** 08 December 2026 – 18 January 2027  
**Theme:** *"YOUR CODE. THE NEXT RECHARGE."*  
**Lead Architect & Developer:** Brian Lupao  
**Institution:** Africa University (College of Engineering and Applied Sciences / Dept. of Computer Science & IT)  
**Live Production Web Preview:** [https://hot-recharge-zimbabwe.vercel.app](https://hot-recharge-zimbabwe.vercel.app)  
**Permanent Judge Android APK Hub:** [https://hot-recharge-zimbabwe.vercel.app/download.html](https://hot-recharge-zimbabwe.vercel.app/download.html)  
**Execution Status Register:** [`03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md`](./ROUND_1_EXECUTION_REGISTER.md)  
**National Pilot Blueprint:** [`09_NATIONAL_PILOT_QUALITY_AND_SCALABILITY_BLUEPRINT.md`](./09_NATIONAL_PILOT_QUALITY_AND_SCALABILITY_BLUEPRINT.md)  
**Intellectual Property Status:** © 2026 Brian Lupao. Proprietary & Confidential Commercial Submission.  

---

## 1. Executive Summary & Architectural Overview

The **HOT Recharge Next-Gen Mobile Application & Gateway** is a tri-platform (Android API 24+, iOS/Swift-portable, and Web PWA) national fintech and utility platform built on **React Native (Expo 55) with 100% Uniform MVVM Architecture** (`11/11` ViewModels) and an **OWASP-hardened Node.js / TypeScript V3 API Gateway**.

It implements the official **HOT Recharge V3 OpenAPI specification** (`https://ssl.hot.co.zw/api/v3/`):
* **30-Minute Bearer + Refresh Token Lifecycle** (`POST /identity/login` & single-flight `POST /identity/refresh`).
* **All 4 Regulatory StockAccounts** (`#1 ZiG`, `#2 ZiG Utility`, `#3 USD`, `#4 USD Utility`) segregated for RBZ & ZIMRA IMTT and `0% VAT` compliance.
* **ProductID 100 (USD Pinless Airtime)**, **ProductID 200 (ZWG Pinless)**, Econet, NetOne, Telecel, dynamic Data Bundles (`/query/stock/{ProductId}`), and **16-digit PIN Vouchers** (`ProductId: 35`).
* **ZETDC Prepaid Electricity** (`41` USD / `24` ZiG), **TelOne Fixed/Broadband/LTE** (`30`/`31`/`32`/`40`), and **Nyaradzo Funeral Services** (`15` ZiG / `42` USD) policy payments.
* **Dynamic All-Products HOT V3 Schema Explorer** (`DynamicCatalogScreen.tsx`) consuming `GET /products/0` and auto-generating input fields from any product's `requiredOptions` and `metaData`.
* **Offline Tokens, PINs & Transaction Audit Vault** displaying both **`SUCCESS` and `FAILED`** transactions via `GET /query/transaction/{AgentReference}`.

```mermaid
graph TD
    User["Citizens & Street Vendors (Zimbabwe)"] -->|Android API 24+ / iOS / PWA| Views["11 React Native Screens (Views)"]
    Views <--> VM["11 MVVM ViewModels (src/viewmodels/*)"]
    VM -->|Zero-Data & *180# Continuity| Vault["Keystore & Offline Vault (20-Digit Tokens, 16-Digit PINs & Status)"]
    VM -->|HTTPS REST & WSS| Gateway["Stateful Node.js Security & Rate-Limited Gateway"]
    Gateway --> DB[("ACID PostgreSQL Ledger + Atomic Fallback")]
    Gateway --> Refresh["Single-Flight 30-Min JWT & /identity/refresh Mutex"]
    Refresh --> HotV3["Official HOT Recharge V3 API (ssl.hot.co.zw/api/v3)"]
    Gateway --> TaxEngine["ZIMRA 0% Utility vs 15% Telecom VAT & RBZ Reconciliation"]
```

### 1.1 Tech Stack & iOS (`Swift`) / `.NET` Portability Matrix
Takudzwa Gatsi's brief specifies **`Flutter, React Native, .NET MAUI, Kotlin (with ability to port for SWIFT)`** paired with **`MVVM Architecture`**:

| Evaluated Stack | Android API 24+ (Round 1) | iOS (`Swift`) Rollout Strategy | Why React Native + Clean-MVVM Was Selected |
| :--- | :--- | :--- | :--- |
| **React Native (TypeScript + Expo 55 + Clean MVVM)** *(Selected)* | ✅ Native Hermes bytecode `.apk` (`minSdkVersion: 24`) | ✅ Native iOS UI (`Swift` / Objective-C native bridges) from the **same** codebase | Zero rewrite between Android and iOS; shares TypeScript DTO contracts across Gateway & Mobile; clean MVVM `Model ↔ ViewModel ↔ View` ports cleanly to any native Swift/Kotlin/.NET MAUI codebase. |
| **Kotlin (Native Android)** | ✅ Native Android | ⚠️ Requires rewriting UI & networking into iOS **Swift** | Explaining *"(with ability to port for SWIFT)"* confirms HOT Recharge prioritizes decoupled MVVM so business logic easily carries over to iOS — satisfied natively here. |
| **.NET MAUI / Flutter** | ✅ Supported | ✅ Supported | Comparable cross-platform C#/Dart options; React Native pairs seamlessly with web PWA (`vercel.app`) for instant judge evaluation. |

---

## 2. Official System User Manual

### 2.1 Accessing or Installing the Application (1-Scan Judge QR & Hardware Verification)
1. **Instant Web / Mobile PWA:** Open [https://hot-recharge-zimbabwe.vercel.app](https://hot-recharge-zimbabwe.vercel.app) in Chrome or Safari and select **Add to Home Screen** (or click **📲 Scan QR for Android APK** right on the landing page).
2. **1-Scan Native Android APK (`zw.co.hotrecharge.app`, Android 7.0 / API 24+, `<2GB RAM`):** Scan the permanent QR code below (or visit [https://hot-recharge-zimbabwe.vercel.app/download.html](https://hot-recharge-zimbabwe.vercel.app/download.html)) to download and install the signed native `.apk`.

| Permanent Judge APK Install QR | Physical Android Hardware: 4 StockAccounts | Physical Android Hardware: 0% VAT Utility Wallet | Physical Android Hardware: Verified CSZ Profile |
| :---: | :---: | :---: | :---: |
| ![APK QR](./assets/hot-recharge-apk-qr.png) | ![Home 4 StockAccounts](./assets/phone-1-home-4-stockaccounts.jpg) | ![Utility Wallet](./assets/phone-2-wallet-utility-topup.jpg) | ![Verified Profile](./assets/phone-3-verified-profile.jpg) |

### 2.2 Registration (`hot.co.zw/register` Format) & Sign-In
1. Tap **Sign Out** (top-right) → **Sign In** → **Create Account**.
2. Select **Account Type** (`Individuals`, `Retail`, `Corporates`, or `API Users`).
3. Enter **Account Name**, **National ID** (e.g., `63-2019482-F-42`), **Mobile Number**, **Email Address**, **Referred By**, and a **4-Digit Security PIN** (+ confirmation).
4. Complete the anti-bot verification check, accept Terms & Privacy Policy (POTRAZ CDPA [Cap 12:07]), and tap **Create Account**.
5. **Strict PIN Enforcement:** Custom accounts strictly enforce their registered PIN; default or mismatched PINs are rejected immediately.

### 2.3 Checking All 4 Regulatory StockAccounts
1. On the **Home Dashboard**, inspect the **4-Wallet Regulatory StockAccounts** banner showing live pills for `ZiG`, `ZiG Utility`, `USD`, and `USD Utility`.
2. Tap **Stock Wallets** (or the **Wallet** tab) to view full KPI cards detailing each wallet's statutory tax rule (`Standard 15% VAT` vs. `0% VAT / IMTT Utility`) and fund balances.

### 2.4 Airtime (`ProductID 100`), Data Bundles & 16-Digit PIN Vouchers
1. Tap **Airtime** on the bottom navigation bar to access 4 tabs:
   * **Product #100:** Universal USD Pinless Airtime (`ProductId: 100`, or `200` in ZWG mode) — recommended first V3 integration.
   * **By Carrier:** Auto-detects Econet (`077/078`), NetOne (`071`), and Telecel (`073`).
   * **Data Bundles:** Dynamically loads bundle packages via `/query/stock/111`.
   * **PIN Vouchers:** Queries `/query/stock/35` and dispenses a **16-digit recharge voucher PIN** + serial number saved directly to the Vault.

### 2.5 Recharging ZESA Prepaid Electricity (`ProductId: 41` & `24`)
1. Tap **ZESA** from the bottom bar or Home grid.
2. Enter an **11-digit Meter Number** (e.g., `04192837461`) — the app verifies the registered holder and address via `/query/customer`.
3. Enter the amount in `USD` or `ZiG` to preview estimated kWh under the stepped Lifeline tariff, review pre-debit details, and execute the pipeline to receive your formatted **20-digit token** (`XXXX-XXXX-XXXX-XXXX-XXXX`).

### 2.6 Paying TelOne & Nyaradzo Funeral Policies
1. From the Home Dashboard, tap **TelOne** or **Nyaradzo**.
2. **TelOne (`ProductId: 40` USD / `30..33` ZiG):** Enter landline/account (e.g., `0242700123`), tap **Verify TelOne Account**, select a dynamic broadband/voice/LTE package, confirm `NotifyNumber`, and pay.
3. **Nyaradzo (`ProductId: 15` ZiG / `42` USD):** Switch to **Nyaradzo Funeral Policy**, enter policy number (e.g., `NYR-884920`), tap **Verify Policy Holder**, enter premium amount and `NotifyNumber`, and settle from the matching Utility StockAccount (`#2` or `#4`).

### 2.7 Auditing Transactions (`SUCCESS` & `FAILED`) + Viewing Tokens & PINs
1. Tap **Vault** from the bottom navigation bar.
2. Filter records across **All**, **Tokens & PINs**, **Success**, and **Failed**.
3. Copy or share any **20-digit ZESA token** or **16-digit PIN voucher** offline, or tap **Check Status** to re-verify any transaction via `/query/transaction/{AgentReference}`.

### 2.8 Dynamic All-Products HOT V3 Explorer (`GET /products/0`)
1. From the **Home Dashboard**, tap **All Live HOT V3 Products (Dynamic Explorer)**.
2. Filter across all **4 StockAccounts** or search by Product ID (`100`, `200`, `41`, `40`, `42`, `15`, `47`, `111`, `35`) to auto-generate input fields from live `requiredOptions` & `metaData`.

---

## 3. National Pilot Quality & Verification Summary

| Suite / Pillar | Target / Command | Current Verified Status |
| :--- | :--- | :--- |
| **Backend TypeScript & Unit Tests** | `cd server && npx tsc --noEmit && npm test` | `0` TS errors · **`17/17` tests passed** |
| **Mobile TypeScript & Web Bundle** | `cd mobile && npx tsc --noEmit && npm run build:web` | `0` TS errors · **`868` modules bundled** |
| **Production Web & Permanent QR Hub** | `https://hot-recharge-zimbabwe.vercel.app/download.html` | Live (`HTTP 200 OK`) |
| **National Pilot Hardening (`PILOT-01..07`)** | See [`09_NATIONAL_PILOT_QUALITY_AND_SCALABILITY_BLUEPRINT.md`](./09_NATIONAL_PILOT_QUALITY_AND_SCALABILITY_BLUEPRINT.md) | Sprints 1–3 Scheduled (`10–18 Dec 2026`) |
