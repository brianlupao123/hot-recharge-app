# CSZ × HOT Recharge App Hackathon — Round 1 Execution Register
## Official Status Ledger: Completed (Done) vs. Pending (Not Yet Done)

**Candidate:** Brian Lupao (`lupaob@africau.edu` / `lupaobrian98@gmail.com`)  
**Institution:** Africa University — Dept. of Computer Science & Information Technology  
**Round 1 Window:** **08 December 2026 → 18 January 2027** (41 Days)  
**Last Audited:** 09 December 2026  
**Project Root:** `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app`  
**Live Web Preview:** `https://hot-recharge-zimbabwe.vercel.app` (`HTTP 200 OK`)  
**Permanent Judge Android APK Hub:** `https://hot-recharge-zimbabwe.vercel.app/download.html`  

---

## 1. ONBOARDING & ACCOUNT SETUP (100% DONE ✅)

| ID | Task | Where / Action | Status |
| :--- | :--- | :--- | :--- |
| **TODO-01** | **Register Master API Account** | Registered & verified as **`lupaob@africau.edu` (`SuperAdmin`)** on `https://www.hot.co.zw`. | ✅ **DONE** |
| **TODO-02** | **Enable API Access on Teller & Check 4 StockAccounts** | Dedicated API teller **`Brian Lupao API` (`lupaobrian98@gmail.com`)** created with **`Role: APIuser`** and **`Status: Active`** on `https://www.hot.co.zw/users`. | ✅ **DONE** |
| **TODO-03** | **Expo Account Login & Signed Cloud APK** | Logged in as **`@lupao`** (`lupaobrian98@gmail.com` verified), linked EAS project `5bf69ecb-87ef-4ed6-baaa-5e3ab8881b54`, built signed `.apk`, and verified on physical Android phone. | ✅ **DONE** |

---

## 2. REGISTER OF ALL COMPLETED ITEMS (DONE ✅)

| ID | Round 1 Criterion / Engineering Scope | Exact Files Implemented | Verification Evidence | Status |
| :--- | :--- | :--- | :--- | :--- |
| **DONE-01** | **Official V3 OpenAPI Endpoints Fixed & Live-Tested** (`POST /identity/login`, `POST /identity/refresh`, `GET /account/balance/{AccountTypeId}`, `GET /products/0`, `GET /query/stock/{ProductId}`, `GET /query/customer/{ProductId}/{AccountNumber}`, `POST /products/recharge`, `POST /products/recharge/complete`, `GET /query/transaction/{AgentReference}`) | `server/src/adapters/hotRechargeV3.ts`, `server/src/routes/api.ts`, `docs/api-specs/*.md` | Live-verified against `https://ssl.hot.co.zw/api/v3/` (`27` products, `55` Econet bundles, `4` StockAccounts) + `17/17` server tests | ✅ **DONE** |
| **DONE-02** | **30-Minute Bearer + Refresh Token Rotation** (decodes JWT `exp`, defaults to 30-min TTL, auto-calls `POST /identity/refresh` on expiry or HTTP `401`) | `server/src/adapters/hotRechargeV3.ts` (`parseJwtExpiryMs`, `refreshAccessToken`, `withBearerRetry`) | Verified against live 30-min HOT V3 JWT + unit suite | ✅ **DONE** |
| **DONE-03** | **4 Regulatory StockAccounts (Wallets)** (`#1 ZiG`, `#2 ZiG Utility 0% VAT/IMTT`, `#3 USD`, `#4 USD Utility 0% VAT/IMTT`) | `mobile/src/context/WalletContext.tsx`, `mobile/src/components/dashboard/WalletBalanceBanner.tsx`, `mobile/src/components/wallet/WalletBalanceGrid.tsx` | Verified on physical Android phone (`phone-1-home-4-stockaccounts.jpg`) & live V3 API | ✅ **DONE** |
| **DONE-04** | **ProductID 100 (USD Pinless Airtime) & 200 (ZWG Pinless)** dedicated UI tab & backend route | `mobile/src/screens/AirtimeScreen.tsx`, `mobile/src/viewmodels/useAirtimeViewModel.ts`, `server/src/services/mockData.ts` | Server test `ProductID 100 Recommended Integration` PASS | ✅ **DONE** |
| **DONE-05** | **All MNO Networks & Data Bundles** (Econet `101/7/111/16/47`, NetOne `102/8/35`, Telecel `103/6` with prefix auto-detection & `/query/stock/{ProductId}`) | `mobile/src/screens/AirtimeScreen.tsx`, `mobile/src/components/airtime/*`, `mobile/src/services/api.ts` | Live V3 `/query/stock/111` (`55` bundles) + carrier prefix tests PASS | ✅ **DONE** |
| **DONE-06** | **TelOne (`40` USD / `30..33` ZiG) & Nyaradzo Funeral Policy (`15` ZiG & `42` USD)** with `/query/customer` verification & `NotifyNumber` option | `mobile/src/screens/UtilitiesScreen.tsx`, `mobile/src/viewmodels/useUtilitiesViewModel.ts`, `mobile/src/components/dashboard/ServiceGrid.tsx` | Verified customer query & segregated StockAccount deduction | ✅ **DONE** |
| **DONE-07** | **ZESA / ZETDC Prepaid Electricity (`ProductId: 41` USD & `24` ZiG)** with meter verification, stepped Lifeline tariff kWh calculator, and 20-digit token formatting | `mobile/src/screens/ZesaScreen.tsx`, `mobile/src/viewmodels/useZesaViewModel.ts` | Server Lifeline tariff & 20-digit token tests PASS | ✅ **DONE** |
| **DONE-08** | **Show Both 20-Digit Tokens AND 16-Digit Recharge PINs** (`ProductId: 35` PIN stock + serial number + 1-tap copy/share) | `mobile/src/screens/AirtimeScreen.tsx`, `mobile/src/components/vault/VaultTokenCard.tsx` | Server PIN test PASS + 16-digit PIN dispensed & archived | ✅ **DONE** |
| **DONE-09** | **Check Last Transactions for Success AND Failure** (`All`, `Tokens & PINs`, `Success`, `Failed` filters + `Check Status` button calling `/transactions/{AgentReference}`) | `mobile/src/screens/VaultScreen.tsx`, `mobile/src/viewmodels/useVaultViewModel.ts` | Server failure audit test PASS | ✅ **DONE** |
| **DONE-10** | **Sign-Up Aligned with `hot.co.zw/register` + Strict PIN Enforcement** (`Account Type`, `Account Name`, `National ID`, `Mobile`, `Email`, `Referred By`, `PIN`, anti-bot verification, `Terms`) | `mobile/src/screens/LoginScreen.tsx`, `mobile/src/viewmodels/useAuthViewModel.ts`, `mobile/src/services/auth.ts` | Mobile-first form layout + strict PIN enforcement verified | ✅ **DONE** |
| **DONE-11** | **Per-Endpoint Sliding-Window Rate Limiting & WAF Bot Guard** (`register`: 8/min, `login`: 15/min, `recharge`: 45/min, `global`: 120/min + scanner User-Agent block + OWASP headers) | `server/src/server.ts`, `server/src/routes/auth.ts` | Compiled & verified with `17/17` server test suite | ✅ **DONE** |
| **DONE-12** | **100% Uniform MVVM Across All 11 Screens** (`PEND-06` Complete) | `mobile/src/viewmodels/use{Dashboard,Airtime,Zesa,Utilities,DynamicCatalog,Vault,Wallet,Auth,MeterFleet,Analytics,Agent}ViewModel.ts` | `0` TypeScript errors across all screens & ViewModels | ✅ **DONE** |
| **DONE-13** | **Generic Dynamic V3 Product & `requiredOptions` Explorer** (`PEND-05` Complete) | `mobile/src/screens/DynamicCatalogScreen.tsx`, `mobile/src/viewmodels/useDynamicCatalogViewModel.ts` | Dynamically renders `requiredOptions`, `metaData`, `/query/stock/{ProductId}` & `/query/customer` for any V3 product | ✅ **DONE** |
| **DONE-14** | **Physical Android Safe-Area, Keyboard Avoidance & Permanent Judge QR Hub** | `mobile/src/components/ui/KeyboardSafeScroll.tsx`, `mobile/src/navigation/AppNavigator.tsx`, `mobile/src/components/landing/LandingNavbar.tsx`, `mobile/src/components/ApkDownloadQrModal.tsx`, `mobile/public/download.html`, `docs/assets/*` | Fixes Android status-bar top inset, bottom `||| O <` nav overlap, soft-keyboard input overlap (`softwareKeyboardLayoutMode: "resize"`), and hosts permanent `/download.html` QR hub | ✅ **DONE** |
| **DONE-15** | **Two-Stage Idempotency, Offline Outbox Queue, Multi-Meter Fleet & ZIMRA S.I. 127 Fiscal Receipts** | `server/src/services/database.ts`, `server/src/services/zimraFiscal.ts`, `mobile/src/screens/MeterFleetScreen.tsx` | Server idempotency & ZIMRA 15% VAT signature tests PASS | ✅ **DONE** |

---

## 3. REMAINING ITEMS BEFORE 18 JANUARY 2027 (ONLY 2 FINAL MILESTONES!)

| ID | Pending Item | Action Plan | Owner | Target Milestone | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **PEND-02** | **Deploy `server/` Gateway to Public Cloud HTTPS & Rebuild Updated Android `.apk`** | Deploy `server/` to Render / Railway / Fly.io with `HOT_RECHARGE_ACCESS_CODE` & `HOT_RECHARGE_PASSWORD`, set `EXPO_PUBLIC_API_URL=https://<cloud-host>/api/v3`, and run `eas build -p android --profile preview` (versionCode 3) so physical phones hit live `ssl.hot.co.zw` AND receive the new safe-area/keyboard polish + Dynamic V3 Explorer! | Brian + AI | Next Step (Week 1) | ⏳ **READY TO DEPLOY** |
| **PEND-04** | **Benchmark on Clean Android API 24 (Android 7.0, `<2GB RAM`) + Optional $1 USD Live `ProductID 100` Test** | Verify cold-start & `<2GB RAM` memory budget on Android 7.0 (`API 24`), and optionally top up $1 USD on `hot.co.zw` Self Topup to record one real live `ProductID 100` debit + `/query/transaction/{AgentReference}` proof screenshot. | Brian + AI | Week 2 (Before 18 Jan 2027) | ⏳ **PLANNED** |
