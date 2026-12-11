# Deep Frontend UX, Styling, Helpers & API-Linking Audit
## Design System, Pages, Colors, Guided Helpers, NFRs & `ORAC_UI_MOCKUP_v7` + `ORAC_DOCSYS_V2` Benchmark

**Audited Codebase:** `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app\mobile\src\`  
**Benchmark Artifacts Analyzed:** `D:\Downloads\ORAC_UI_MOCKUP_v7.html` & `D:\Downloads\ORAC_DOCSYS_V2_20261206 (3).zip`  
**Audience:** Brian Lupao (System Owner), Codex (`BATCH-4..7` Implementation), & UI/UX Evaluators  

---

## 1. CRITICAL FRONTEND-TO-BACKEND API-LINKING BUGS FOUND IN AUDIT

Inspecting the actual runtime code in `mobile/src/` against `server/src/server.ts` & `mobile/.env.example` uncovered **4 real linking flaws** that would break live server wiring if left unfixed:

### Bug #1 — Auth Endpoints Hit Double Path `/api/v3/api/auth/*` (`404 Not Found`)
* **Where Found:** [`mobile/.env.example`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/mobile/.env.example#L5) vs. [`mobile/src/services/auth.ts`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/mobile/src/services/auth.ts#L99-L101) & [`L186-L188`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/mobile/src/services/auth.ts#L186-L188).
* **Exact Bug:** `.env` sets `EXPO_PUBLIC_API_URL=http://localhost:5000/api/v3`. `api.ts` appends `/products` (`.../api/v3/products` ✅), **but `auth.ts` reads the exact same variable and appends `/api/auth/login` and `/api/auth/register`**, producing **`http://localhost:5000/api/v3/api/auth/login` (`HTTP 404`)**!
* **Fix Required in `CDX-014`:** Build a single `core/config/endpoints.ts` URL normalizer deriving `SERVER_ROOT_URL = rawUrl.replace(/\/api\/v3\/?$/, '').replace(/\/+$/, '')`, `API_V3_BASE_URL = `${SERVER_ROOT_URL}/api/v3``, and `AUTH_BASE_URL = `${SERVER_ROOT_URL}/api/auth``.

### Bug #2 — `auth.ts` Silently Ignores Server `401 / 403 / 429` Rejections
* **Where Found:** [`mobile/src/services/auth.ts`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/mobile/src/services/auth.ts#L105-L114) & [`L200-L209`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/mobile/src/services/auth.ts#L200-L209).
* **Exact Bug:** Both `login()` and `register()` only return on `if (res.ok)`. If the backend returns `401` (wrong PIN), `403` (WAF bot/CAPTCHA rejection), or `429` (rate limit exceeded), the code silently falls through to offline local storage — masking the server's security rejection!
* **Fix Required in `CDX-015`:** Parse JSON error payloads for any `res.status >= 400 && res.status < 500` and **throw the exact server error message cleanly to the user**. Trigger local offline fallback **only** on genuine network/transport exceptions (`Failed to fetch` / `Network request failed`).

### Bug #3 — `PaymentStateMachineModal` Bypasses Backend API With `setTimeout` + `Math.random()` Tokens
* **Where Found:** [`mobile/src/components/PaymentStateMachineModal.tsx`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/mobile/src/components/PaymentStateMachineModal.tsx#L31-L58), used by **both** [`ZesaScreen.tsx`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/mobile/src/screens/ZesaScreen.tsx) & [`DashboardScreen.tsx`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/mobile/src/screens/DashboardScreen.tsx).
* **Exact Bug:** While `AirtimeScreen`, `UtilitiesScreen`, `DynamicCatalogScreen`, and `MeterFleetScreen` call real `POST /api/v3/recharge`, **`PaymentStateMachineModal` runs 4 hardcoded `setTimeout` steps and calls `Math.random()` to fabricate a ZESA token without ever calling `ApiService.recharge` or `/recharge/reserve` + `/recharge/complete`!**
* **Fix Required in `CDX-014`:** Wire `PaymentStateMachineModal` directly to real **`IRechargeRepository`** (`initiateMobilePayment` $\rightarrow$ `reserveRecharge` $\rightarrow$ `completeReservedRecharge`, or `executeRecharge` for Airtime), surfacing real backend/V3 receipts, `AgentReference`, and genuine error states on `FAILED`!

### Bug #4 — `WalletScreen` Top-Up & `getAnalytics()` Still Use Hardcoded Values Instead of Live Backend Links
* **Where Found:** [`WalletScreen.tsx`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/mobile/src/screens/WalletScreen.tsx#L27-L35) (`useWalletViewModel.ts`) & [`api.ts`](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/mobile/src/services/api.ts#L582-L603).
* **Exact Bug:** Deposit uses a `setTimeout` instead of calling `/payments/initiate` (`ApiService.initiateMobilePayment`), `useWalletViewModel.ts` updates local state without syncing `/api/v3/account/balance`, and `getAnalytics()` hardcodes `totalSpentZig: 1450.00` and `monthlySavingsLifeline: 18.50` even when real `ZiG` or `ZESA` transactions exist!
* **Fix Required in `CDX-014`:** Wire Deposit through real `/payments/initiate`, sync `WalletContext` with `getStockAccounts()`, and compute `totalSpentUsd`, `totalSpentZig`, `teloneTotal`, and `nyaradzoTotal` dynamically from real vault/server transactions.

---

## 2. Benchmark Lessons From Your Early ORAC Artifacts (`ORAC_UI_MOCKUP_v7.html` & `ORAC_DOCSYS_V2`)

Inspecting your ORAC design mockups and documentation toolkit reveals **6 high-craft UX & system patterns** we should bring into `hot-recharge-app`:

| Artifact Pattern Inspected | What Makes It Exceptional in Your ORAC Work | How We Apply It to `hot-recharge-app` |
| :--- | :--- | :--- |
| **`ORAC_UI_MOCKUP_v7.html` — Live Dual-Theme (`Light` & `Dark`) + Contrast Tokens** | Top stage bar switches seamlessly between crisp Light daylight and OLED Dark while preserving >=4.5:1 text contrast and visible focus rings (`focus-visible`). | Add `ThemeContext` (`dark` $\leftrightarrow$ `sunlight` daylight vendor mode) + WCAG `>= 4.5:1` / `>= 7.0:1` token validation (`CDX-019`, `CDX-022`). |
| **`ORAC_UI_MOCKUP_v7.html` — `44px+` Touch Targets & Zero-Noise Dimming (`is-zero`)** | Interactive chips/menu buttons enforce `min-height: 44px`; zero-count rows dim smoothly (`v7-row.is-zero`) so attention locks immediately onto active alerts/balances. | Enforce `minHeight: 48dp` on interactive controls; visually highlight active funded StockAccounts (`#1..#4`) and clear `FAILED` alert rows while keeping `0.00` / idle items calm. |
| **`ORAC_UI_MOCKUP_v7.html` — Built-in Offline State Indicator & Progressive Disclosure (`v7more`)** | Users immediately see `Offline` mode banner + pending sync queue cleanly separated from primary workflows (`v7more` collapses secondary complexity). | Add `ConnectivityBanner` showing live gateway status, pending outbox items, and 1-tap **`*180#` USSD / `SMS 180`** fallback (`CDX-020`), plus progressive disclosure for advanced V3 telemetry on customer screens! |
| **`ORAC_UI_MOCKUP_v7.html` — Interactive Pre-Flight Controls & Plain-Words Clarity** | Every button and status card uses plain human language (`"Waiting to send"`, `"Needs attention"`) instead of cryptic database column names. | Replace raw API path strings in user-facing labels with friendly helpers while keeping clean V3 badges subtle for technical judges! |
| **`ORAC_DOCSYS_V2` (`03_design`, `04_contracts`, `07_FINDINGS`, `09_implementation`)** | Separates design templates (`orac-print.css`), JSON DTO contracts (`04_contracts/*.json`), verification scripts (`verify_v2.py`), and evidence screenshots (`05_evidence/`). | Pair our React Native UI with shared **DTO contracts** (`domain/entities`), printable **ZIMRA/HOT Receipt HTML/share layout**, and automated **WCAG contrast + MVVM guard suites** (`CDX-022`). |

---

## 3. Page-by-Page Design, Color, Helper & Non-Functional UX Audit

### 3.1 Color Contrast & Typography Audit (`mobile/src/theme/tokens.ts`)
* **Brand Core (`#E51937` HOT Red, `#F5A623` Gold, `#10B981` ZESA Green, `#07090E` / `#0F1420` Dark):** Strong Zimbabwean fintech identity that tested great visually on Brian's Samsung phone.
* **Accessibility Contrast Defect Caught:** `Tokens.colors.textMuted` is currently **`#64748B`**. On `#0F1420` surface cards, `#64748B` yields **`~3.85:1` contrast** — **below WCAG AA (`4.5:1`)** and hard to read outdoors or on cheap TN LCD Android 7.0 screens!
  * *Fix (`CDX-019` & `CDX-022`):* Brighten Dark-mode `textMuted` to **`#94A3B8`** (`~6.2:1`) and `textSecondary` to **`#CBD5E1`** (`~11.0:1`). In **Sunlight Daylight Mode**, use `#FFFFFF` cards, `#F1F5F9` canvas, `#090D16` primary ink (`18:1`), `#334155` secondary ink (`9.5:1`), and `#475569` muted labels (`6.5:1`) — verified mathematically by `wcagContrastAndSafeAreaGuard.test.mjs`!

### 3.2 User Helpers Audit ("Users Must Be Helped Professionally")
Currently, helpful guidance is missing or uses developer jargon in several user-facing spots:
1. **`Input.tsx` & `HelperBanner` / `InlineHint` Primitive:** [Input.tsx](file:///C:/Users/BRIAN%20LUPAO/Desktop/hot-recharge-app/mobile/src/components/ui/Input.tsx) already supports `helperText` and `error` props, **but almost no screen passes `helperText`!**
   * Add clear `helperText` + 1-tap sample/format chips where users hesitate:
     * **ZESA Meter Input:** `"Enter 11-digit meter (no spaces). Example: 04192837461"` + 1-tap `Try Sample Meter`.
     * **Airtime Phone Input:** `"Econet (077/078), NetOne (071), Telecel (073). Product #100 works on ALL networks."`
     * **Utilities (`TelOne` / `Nyaradzo`):** Change technical label `"NotifyNumber (Required Option SMS)"` $\rightarrow$ **`"SMS Receipt Phone Number"`** with `helperText="Mobile number that receives instant payment confirmation SMS"`! And change technical `"(/query/stock/40)"` subtitles to friendly copy (`"Select Your TelOne Broadband or LTE Package"` with a subtle `HOT V3` pill).
     * **Vault (`VaultScreen`):** Explain clearly in an info helper banner: `"All 20-digit ZESA tokens & 16-digit PINs stay saved here offline—even with zero data or during power cuts. Tap 'Check Status' on pending/failed items to verify settlement."`
     * **Sign-Up (`LoginScreen`):** Explain `Account Type` (`Individuals` = Personal, `Retail` = Shop/Vendor, `Corporates` = Company/School, `API Users` = Developer/System) and National ID format (`e.g. 63-2019482-F-42`) inline so first-time users never fail validation!

### 3.3 Shared Landing Page vs. Signed-In Shell Experience
1. **Issue Found on `LandingScreen`:** Right now, opening the app starts on `MainTabs` (auto-signed in for preview), whereas visiting `Landing` shows promotional marketing CTAs (`Sign In to Account`, `Create Account`, `📲 Scan QR for Android APK`) that all funnel to `Login` — and `LandingServiceGrid` only highlights 3 services (missing **TelOne** & **Nyaradzo**!).
2. **Improvements for `CDX-014`–`CDX-021`:**
   * Keep the Landing page rich and accurate across **all 6 services** (ZETDC, Multi-Carrier Airtime + `Product #100`, TelOne Broadband, Nyaradzo Funeral Policy, 4 Regulatory StockAccounts, Offline Vault) + **1-Tap Live Demo Preview / Enter App** button so judges on Web PWA can either test Sign-Up/Sign-In OR jump straight into the Workspace cleanly!
   * Add the **Theme (`☀️ Sunlight / 🌙 Dark`)** toggle pill consistently across **LandingNavbar**, **DashboardHeader**, and **Wallet Profile**.

### 3.4 Non-Functional Requirements Matrix (UX, Performance, Security, Reliability, Accessibility)
| NFR Category | Current State | Target Required in `BATCH-4..7` |
| :--- | :--- | :--- |
| **Usability / Helpers** | Few `helperText` hints; developer jargon (`NotifyNumber`, `/query/stock/...`) visible to consumers | Friendly citizen wording + contextual `helperText` + 1-tap format examples + Pre-Debit Confirmation Sheet (`CDX-021`) |
| **Accessibility (WCAG)** | `textMuted: #64748B` (`~3.85:1` fail); minimal `accessibilityRole`/`accessibilityLabel` | All pairs `>= 4.5:1` Dark / `>= 7.0:1` Sunlight; `>= 48dp` targets; full screen-reader labels + CI contrast test (`CDX-022`) |
| **Portability & Ergonomics** | Fixed Android safe areas & `KeyboardSafeScroll` in `versionCode: 3` commit | Keep `KeyboardSafeScroll`, add `FlatList` header safety in `VaultScreen`, preserve clean tablet/mobile/web responsiveness |
| **Offline Resilience** | `AsyncStorage` vault + sequential outbox | Single-flight `inflight` outbox (`ORAC` pattern) + live `ConnectivityBanner` + `*180#` USSD / `SMS 180` GSM continuity (`CDX-020`) |
| **Security (OWASP MASVS)** | Native Android auth stored only in RAM (`memoryUser`), plaintext PINs, ignores server `4xx` | Hardware Keystore / encrypted persistent storage, salted SHA-256 PINs, `4xx` error surfacing, `allowBackup: false`, 5-try lockout (`CDX-015`–`018`) |
| **Performance (`<2GB RAM`)** | `.map()` rendering in Vault/Bundles | Virtualized `FlatList` (`windowSize={5}`, `removeClippedSubviews`), Hermes bytecode, `<180 MB` RAM target (`CDX-017`) |

---

## 4. Deep Exploration Findings From `D:\Projects\orac-ios` (Forms, Auth Backdrop, Databases, Client Role Flows & Deterministic AI Copilot)

Inspecting `AuthShell.jsx`, `BrandPanel.jsx`, `Field.jsx`, `authFormModel.js`, `postgresStore.js`, `002_procurement_subsystem.sql`, `aiController.js`, `AIAssistantPanel.jsx`, and `index.css` in `D:\Projects\orac-ios` adds **5 flagship capabilities** tailored directly to HOT Recharge Zimbabwe:

| # | ORAC Pattern Inspected | Gap Found in `hot-recharge-app` | High-Impact Upgrade for Codex (`CDX-008`, `CDX-026`, `CDX-027`) |
| :---: | :--- | :--- | :--- |
| **1** | **`AuthShell.jsx` & `BrandPanel.jsx` — Atmospheric Energy Backdrop + Centered Auth Card** | `LoginScreen` currently uses flat solid dark containers with no architectural depth or atmospheric energy aesthetic. | Build an ultra-lightweight layered **Energy-Grid & Horizon Vignette Backdrop** (SVG/layered vector contour arcs `#07090E` + `#091322` + crimson/gold glow — zero heavy multi-MB bitmaps so `<2GB RAM` Android 7.0 loads in `<5ms`) anchoring the centered Sign-In / Sign-Up card and *"Powered by HOT V3 • Africa University"* trust footer (`CDX-026`). |
| **2** | **`Field.jsx` + `authFormModel.js` — Pure Per-Field Validation Models & Inline Recovery Hints** | `LoginScreen` dumps one generic `signUpError` text line at the bottom of a 9-field Sign-Up form instead of highlighting exact fields with `(required)` tags & format hints. | Extract pure side-effect-free validation models (`domain/validation/authFormModel.ts` & `rechargeFormModel.ts`) using `problemFor(errors, field)` so `Input` renders `(required)`, inline format hints, and inline red alert icon + actionable message directly beneath each field (`CDX-026`). |
| **3** | **`server/src/db/schema.sql` vs. `orac-backend/migrations/` + `postgresStore.js`** | Auditing `server/src/db/schema.sql` revealed `wallets` has `UNIQUE(user_id, currency)` (supporting only 2 currencies instead of **4 regulatory StockAccounts `#1..#4`**!) and `transactions` lacks `pin`, `pin_serial`, `account_type_id`, and `vat_rate`. | Upgrade `server/migrations/001_initial_fintech_ledger.sql` to store `stock_accounts (account_type_id 1..4)` + `pin` + `pin_serial` + `account_type_id` + `vat_rate`, paired with ORAC's `SET LOCAL lock_timeout = '5s'; SET LOCAL statement_timeout = '10s'; SELECT ... FOR UPDATE` transaction guards (`CDX-008`). |
| **4** | **`AIAssistantPanel.jsx` (`ORAC` Role Flows) — Adaptive Role-Based Client Experience** | `hot.co.zw/register` captures `Account Type` (`Individuals`, `Retail`, `Corporates`, `API Users`), yet every user sees the exact same static dashboard tiles regardless of role. | Adapt Dashboard quick-actions and default highlights cleanly by `accountType` (`Individuals` $\rightarrow$ Personal ZESA/Airtime/Bundles/Vault; `Retail` $\rightarrow$ Walk-in POS Till + Outdoor Sunlight Mode + Commission Tracker; `Corporates` $\rightarrow$ Multi-Meter Fleet + ZIMRA Fiscal Invoices + Reconciliation; `API Users` $\rightarrow$ Dynamic V3 Explorer + 4 StockAccounts + Audit Health) (`CDX-027`). |
| **5** | **`aiController.js` + `AIAssistantPanel.jsx` — 100% Providerless Deterministic AI Copilot** | No interactive guided help/assistant exists inside the app for first-time citizens, street vendors, or judges evaluating complex features. | Add a **100% Providerless, Read-Only HOT Recharge Copilot** (`GET /api/v3/assistant/ask` + in-app `💡 Copilot` drawer): runs deterministically at **`\$0` API cost**, **`<5ms` latency**, **zero external LLM calls**, and **zero write mutations** — answering *"Which StockAccount pays ZESA?"*, *"Why did my last recharge fail?"*, *"Calculate ZESA kWh for \$10"*, and *"Which product works on 071 NetOne PIN?"* using live verified Vault, Tariff, and `/products/0` data with deep navigation links (`CDX-027`). |

---

## 5. Production Anti-Breakage Safeguards Adopted From `D:\Projects\orac job tracking\orac-job-tracking`

Inspecting `orac-job-tracking` (`tests/wiring.test.ts`, `src/db/pool.ts`, `migrations/001_init.sql`, `web/src/api.ts`, `src/services/authService.ts`, and `web/src/styles.css`) adds **5 system-stability safeguards** so multi-batch refactoring never introduces silent breakage:

| # | Safeguard Pattern | Concrete Implementation Target |
| :---: | :--- | :--- |
| **1** | **API-to-UI Route Contract Guard (`wiring.test.ts`)** | Static test verifying every endpoint path called by `mobile/src/` (`core/config/endpoints.ts` + `data/datasources/`) matches a real route in `server/src/modules/*/routes.ts` (prevents drift when splitting `api.ts`). Mapped to **`CDX-013` / `CDX-022`**. |
| **2** | **PostgreSQL Immutable Trigger & `Africa/Harare` Pool Safety (`001_init.sql` & `pool.ts`)** | Add `BEFORE UPDATE OR DELETE` trigger on `audit_logs` raising `restrict_violation` (append-only financial integrity), lock PG session `-c timezone=Africa/Harare` + `pool.on('error', ...)` so idle network drops never crash Node, and guard `ROLLBACK` inside `try/catch`. Mapped to **`CDX-008`**. |
| **3** | **WAF-Safe Non-JSON Response Parsing (`web/src/api.ts`)** | Read raw response text before parsing JSON (`res.text()` $\rightarrow$ `JSON.parse()` fallback) + intercept `response.status === 401` so Cloudflare WAF HTML blocks or bodyless posts never cause raw JSON parser crashes. Mapped to **`CDX-014`**. |
| **4** | **Session-Switch Route Reset & Enumeration-Safe Lockout (`authService.ts` & `README.md` Bug #2)** | On Sign-Out or `'auth-expired'`, always reset navigation stack to `Landing`/`Login` so switching accounts never leaks the prior user's Wallet/Vault view; return identical `401 Invalid credentials` errors with `429` lockout to prevent phone/email enumeration. Mapped to **`CDX-015`**. |
| **5** | **`375px` Phone / `768px` Tablet Layout & `>= 44dp` Tap-Target Discipline (`styles.css`)** | Verify nav headers wrap cleanly without clipping at `375px` width, primary buttons maintain `>= 44px–48dp` height, and inputs use `>= 16px` font to prevent mobile browser auto-zoom. Mapped to **`CDX-019` / `CDX-022`**. |
