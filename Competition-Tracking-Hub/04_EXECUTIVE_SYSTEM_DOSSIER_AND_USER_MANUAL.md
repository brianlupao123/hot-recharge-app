# HOT Recharge Next-Gen Mobile & API Gateway
## Executive Project Dossier & Official User Manual (Round 1 Edition)

**Competition:** Computer Society of Zimbabwe (CSZ) Ã— HOT Recharge App Hackathon  
**Round 1 Build Window:** 08 December 2026 â€“ 18 January 2027  
**Theme:** *"YOUR CODE. THE NEXT RECHARGE."*  
**Lead Architect & Developer:** Brian Lupao  
**Institution:** Africa University (College of Engineering and Applied Sciences / Dept. of Computer Science & IT)  
**Live Production Web Preview:** [https://hot-recharge-zimbabwe.vercel.app](https://hot-recharge-zimbabwe.vercel.app)  
**Execution Status Register:** [`docs/ROUND_1_EXECUTION_REGISTER.md`](./03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md)  
**Intellectual Property Status:** Â© 2026 Brian Lupao. Proprietary & Confidential Commercial Submission.  

---

## 1. Executive Summary & Architectural Overview

The **HOT Recharge Next-Gen Mobile Application & Gateway** is a tri-platform (Android API 24+, iOS, and Web PWA) fintech and utility platform built on **React Native (Expo 55) with MVVM Architecture** and an **OWASP-hardened Node.js / TypeScript V3 API Gateway**.

It implements the official **HOT Recharge V3 OpenAPI specification** (`https://ssl.hot.co.zw/api/v3/`), including:
* **30-Minute Bearer + Refresh Token Lifecycle** (`POST /identity/login` & `POST /identity/refresh`).
* **All 4 Regulatory StockAccounts** (`#1 ZiG`, `#2 ZiG Utility`, `#3 USD`, `#4 USD Utility`) segregated for IMTT and 0% VAT compliance.
* **ProductID 100 (USD Pinless Airtime)**, Econet, NetOne, Telecel, dynamic Data Bundles (`/query/stock/{ProductId}`), and **16-digit PIN Vouchers** (`ProductId: 35`).
* **ZETDC Prepaid Electricity** (`41` USD / `24` ZiG), **TelOne Fixed/Broadband/LTE** (`30`/`31`/`40`), and **Nyaradzo Funeral Services** (`15`) policy payments.
* **Offline Tokens, PINs & Transaction Audit Vault** displaying both **`SUCCESS` and `FAILED`** transactions via `GET /query/transaction/{AgentReference}`.

```mermaid
graph TD
    User["End User / Enterprise Admin"] -->|Android API 24+ / iOS / PWA| Views["React Native Screens (Views)"]
    Views <--> VM["MVVM ViewModels (src/viewmodels/*)"]
    VM -->|Zero-Data Fallback| Vault["Local Vault (20-Digit Tokens, 16-Digit PINs & Status)"]
    VM -->|HTTPS REST & WSS| Gateway["Node.js Security & Rate-Limited Gateway"]
    Gateway --> Refresh["30-Min JWT & /identity/refresh Manager"]
    Refresh --> HotV3["Official HOT Recharge V3 API (ssl.hot.co.zw/api/v3)"]
    Gateway --> TaxEngine["ZIMRA S.I. 127 Fiscal 15% VAT Engine"]
```

---

## 2. Official System User Manual

### 2.1 Accessing or Installing the Application (1-Scan Judge QR & Hardware Verification)
1. **Instant Web / Mobile PWA:** Open [https://hot-recharge-zimbabwe.vercel.app](https://hot-recharge-zimbabwe.vercel.app) in Chrome or Safari and select **Add to Home Screen** (or click **ðŸ“² Scan QR for Android APK** right on the landing page).
2. **1-Scan Native Android APK (`zw.co.hotrecharge.app`, Android 7.0 / API 24+, `<2GB RAM`):** Scan the permanent QR code below (or visit [https://hot-recharge-zimbabwe.vercel.app/download.html](https://hot-recharge-zimbabwe.vercel.app/download.html)) to download and install the signed native `.apk` built on Expo EAS Cloud (`20/20` `expo-doctor` checks passing).

| Permanent Judge APK Install QR | Physical Android Hardware: 4 StockAccounts | Physical Android Hardware: 0% VAT Utility Wallet | Physical Android Hardware: Verified CSZ Profile |
| :---: | :---: | :---: | :---: |
| ![APK QR](./Assets-QR-and-Phone-Proof/hot-recharge-apk-qr.png) | ![Home 4 StockAccounts](./Assets-QR-and-Phone-Proof/phone-1-home-4-stockaccounts.jpg) | ![Utility Wallet](./Assets-QR-and-Phone-Proof/phone-2-wallet-utility-topup.jpg) | ![Verified Profile](./Assets-QR-and-Phone-Proof/phone-3-verified-profile.jpg) |

### 2.2 Registration (`hot.co.zw/register` Format) & Sign-In
1. To create a custom account, tap **Sign Out** (top-right) $\rightarrow$ **Sign In** $\rightarrow$ **Create Account**.
2. Select **Account Type** (`Individuals`, `Retail`, `Corporates`, or `API Users`).
3. Enter **Account Name**, **National ID** (e.g., `63-2019482-F-42`), **Mobile Number**, **Email Address**, **Referred By**, and a **4-Digit Security PIN** (+ confirmation).
4. Complete the anti-bot verification check, accept Terms & Conditions, and tap **Create Account**.
5. **Strict PIN Enforcement:** Custom accounts strictly require their registered PIN; default or mismatched PINs are rejected immediately.

### 2.3 Checking All 4 Regulatory StockAccounts
1. On the **Home Dashboard**, inspect the **4-Wallet Regulatory StockAccounts** banner showing live pills for `ZiG`, `ZiG Utility`, `USD`, and `USD Utility`.
2. Tap **Stock Wallets** (or the **Wallet** tab) to view full KPI cards detailing each wallet's tax rule (`Standard 15% VAT` vs. `0% VAT / IMTT Utility`) and top up balances.

### 2.4 Airtime (`ProductID 100`), Data Bundles & 16-Digit PIN Vouchers
1. Tap **Airtime** on the bottom navigation bar to access 4 tabs:
   * **Product #100:** Universal USD Pinless Airtime (`ProductId: 100`, or `110` in ZiG mode) â€” recommended first V3 integration.
   * **By Carrier:** Auto-detects Econet (`077/078`), NetOne (`071`), and Telecel (`073`).
   * **Data Bundles:** Dynamically loads bundle packages via `/query/stock/111`.
   * **PIN Vouchers:** Queries `/query/stock/35` and dispenses a **16-digit recharge voucher PIN** + serial number saved directly to the Vault.

### 2.5 Recharging ZESA Prepaid Electricity (`ProductId: 41` & `24`)
1. Tap **ZESA** from the bottom bar or Home grid.
2. Enter an **11-digit Meter Number** (e.g., `04192837461`) â€” the app automatically verifies the registered holder and address via `/query/customer`.
3. Enter the amount in `USD` or `ZiG` to preview estimated kWh under the stepped Lifeline tariff, choose your payment rail, and execute the 5-stage pipeline to receive your formatted **20-digit token** (`XXXX-XXXX-XXXX-XXXX-XXXX`).

### 2.6 Paying TelOne & Nyaradzo Funeral Policies
1. From the Home Dashboard, tap **TelOne** or **Nyaradzo**.
2. **TelOne (`ProductId: 40` USD / `31` ZiG):** Enter landline/account (e.g., `0242700123`), tap **Verify TelOne Account**, select a dynamic broadband/voice/LTE package, confirm `NotifyNumber`, and pay.
3. **Nyaradzo (`ProductId: 15`):** Switch to **Nyaradzo Funeral Policy**, enter policy number (e.g., `NYR-884920`), tap **Verify Policy Holder**, enter ZiG premium amount and `NotifyNumber`, and submit payment (deducted from `#2 ZiG Utility`).

### 2.7 Auditing Transactions (Success & Failure) + Viewing Tokens & PINs
1. Tap **Vault** from the bottom navigation bar.
2. Filter records across **All**, **Tokens & PINs**, **Success**, and **Failed**.
   * *(QA Tip: Recharging a target number ending in `0000` in sandbox mode simulates an upstream carrier rejection so you can verify `FAILED` transaction logging and error reasons.)*
3. Copy or share any **20-digit ZESA token** or **16-digit PIN voucher** offline, or tap **Check Status** to re-verify any transaction via `/query/transaction/{AgentReference}`.

### 2.8 Dynamic All-Products HOT V3 Explorer (`GET /products/0`)
1. From the **Home Dashboard**, tap **All Live HOT V3 Products (Dynamic Explorer)**.
2. Filter across all **4 StockAccounts** (`#1 ZiG`, `#2 ZiG Utility`, `#3 USD`, `#4 USD Utility`) or search by Product ID (`100`, `200`, `41`, `40`, `42`, `15`, `47`, `111`, `35`).
3. Selecting any product automatically generates input fields from its live `requiredOptions` (`ProductCode`, `NotifyNumber`, etc.), fetches dynamic packages via `/query/stock/{ProductId}`, supports `/query/customer` verification, and executes `POST /products/recharge`.

---

## 3. Technical Verification Summary

| Suite / Tool | Command | Verified Result |
| :--- | :--- | :--- |
| **Backend TypeScript & Unit Tests** | `cd server && npx tsc --noEmit && npm test` | `0` TS errors Â· **`17/17` tests passed** (5 suites) |
| **Mobile TypeScript & Web Bundle** | `cd mobile && npx tsc --noEmit && npm run build:web` | `0` TS errors Â· **`850` modules bundled** |
| **Expo SDK 55 Native Pre-Flight** | `cd mobile && npx expo-doctor` | **`20/20` checks passed** (`0` issues) |
| **Production Web Deployment** | `https://hot-recharge-zimbabwe.vercel.app` | Live (`HTTP 200 OK`) |

*(For remaining live-credential, cloud-backend hosting, and physical Android API 24 benchmark tasks before 18 January 2027, see [`docs/ROUND_1_EXECUTION_REGISTER.md`](./03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md).)*

