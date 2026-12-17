# CSZ HOT Recharge App Hackathon — Round 1 Submission Email, Demo Script & Executive Pitch Pack

- **Candidate:** Brian Lupao (Africa University — `lupaob@africau.edu` / `lupaobrian98@gmail.com` / `+263 78 452 9134`)
- **Recipient:** Takudzwa Gatsi, CSZ Secretariat (`takudzwa@csz.org.zw`), Computer Society of Zimbabwe, 6 Baines Avenue, Harare
- **Competition Window:** `08 December 2026` – `18 January 2027`
- **Verified Code Baseline on `main`:** `c8de77ac5bd7b358942e9c10b84b97b438157863`
- **Companion Engineering & Operations Pack:** `Competition-Tracking-Hub/14_ROUND_1_SUBMISSION_AND_PILOT_PACK.md`

---

## 1. Ready-to-Send Official Round 1 Submission Email

> **[PRE-SEND REMINDER — REMOVE THESE TWO LINES BEFORE SENDING]:**
> Before clicking **Send** in January 2027, complete the **60-Second Pre-Send Checklist (Section 4)** — specifically: (1) refresh the EAS Preview APK before `30 Dec 2026` expiry and update `/download.html`, and (2) renew or upgrade the Render Free PostgreSQL database before `~12 Jan 2027` expiry. Remove every `[PRE-SEND NOTE: ...]` line inside the email body below before emailing.

```text
To: Takudzwa Gatsi <takudzwa@csz.org.zw>
Subject: HOT Recharge App Hackathon | Round 1 Submission — Brian Lupao (HOT Recharge V3 Mobile & Web Platform)

Dear Takudzwa and the CSZ / HOT Recharge Evaluation Panel,

Thank you for the opportunity to participate in Round 1 of the HOT Recharge App Hackathon. Please find below my Round 1 submission for the HOT Recharge V3 mobile application, supporting API gateway, automated verification suite, and live demonstration links.

============================================================
1. DIRECT EVALUATION & INSTALLATION LINKS
============================================================
- Permanent Judge Android APK Download Hub & QR Code:
  https://hot-recharge-zimbabwe.vercel.app/download.html
  (QR Image: https://hot-recharge-zimbabwe.vercel.app/apk-qr.png)
- Signed Android APK (Package: zw.co.hotrecharge.app, Expo SDK 55 / Android API 24+):
  https://expo.dev/accounts/lupao/projects/hot-recharge-app/builds/a704916b-259e-4a35-8e61-12c691b43e5b
  [PRE-SEND NOTE: Update build link here after refreshing the Jan 2027 EAS preview APK]
- Live Cross-Platform Web PWA (Instant Browser Evaluation & Guest Preview):
  https://hot-recharge-zimbabwe.vercel.app/
- Live HTTPS HOT V3 Gateway & Dependency Readiness Probes:
  Health: https://hot-recharge-v3-gateway.onrender.com/api/health
  Readiness (PostgreSQL): https://hot-recharge-v3-gateway.onrender.com/api/ready
  Payment Methods Status: https://hot-recharge-v3-gateway.onrender.com/api/v3/payments/methods
  (Note: The free-tier gateway may take ~30-50 seconds to wake on the first cold request.)
- Source Code Repository (main branch, verified code baseline c8de77a):
  https://github.com/brianlupao123/hot-recharge-app
  Server CI (PostgreSQL 16 + Docker): https://github.com/brianlupao123/hot-recharge-app/actions/runs/49765056603
  Mobile CI (MVVM + WCAG + Behavior): https://github.com/brianlupao123/hot-recharge-app/actions/runs/49845462958

============================================================
2. ROUND 1 BASIC CRITERIA COMPLIANCE SUMMARY
============================================================
1. Clean Phone Install (Android API 24 / Android 7.0, <2 GB RAM, Slow CPU):
   - Built as a lightweight, signed installable Android APK (zw.co.hotrecharge.app) installable directly via QR scan from the permanent Judge Download Hub.
   - Engineered for constrained devices with responsive layouts, WCAG AA Dark and Sunlight (high-contrast outdoor vendor) themes, safe-area and keyboard avoidance, and corrupted-storage recovery.

2. Direct HOT Recharge Web-Service v3.0 Integration:
   - Consumes HOT V3 endpoints aligned with the official Swagger UI and ReadMe v3 documentation, including single-flight automatic 30-minute Bearer JWT token refresh using the supplied Refresh Token.
   - Implements ProductID 100 (USD Pinless Airtime) as the primary recommended flow alongside dynamic runtime catalog discovery (GET /products/0) and live stock/bundle retrieval (/query/stock/{ProductId}).

3. All Networks Airtime, Bundles, ZESA & Utility Payments:
   - Supports Econet, NetOne, Telecel, TelOne (fixed/broadband/LTE), ZESA / ZETDC prepaid electricity (with live meter lookup and stepped lifeline tariff calculation), and Nyaradzo funeral policy payments across USD and ZiG.

4. All 4 Regulatory StockAccounts:
   - Tracks and displays all four segregated StockAccounts independently:
     #1 ZiG, #2 ZiG Utility, #3 USD, and #4 USD Utility — enforcing Zimbabwe's IMTT and 0% VAT utility separation vs 15% telecom VAT using exact integer minor-unit Money arithmetic.

5. Transaction History, Success/Failure Verification & Tokens/PINs:
   - Queries and audits recent transactions with explicit SERVER_VERIFIED vs LOCAL_CACHE status classification (never presenting stale cache as fresh settlement).
   - Displays 20-digit ZETDC electricity tokens (5 blocks of 4 digits) and voucher PINs inside an authenticated, per-account encrypted Offline Token Vault (enc:v1:) with strict shared-device isolation across accounts and immediate Sign Out session reset.

6. Sign Up / Registration (hot.co.zw/register Format + Security Controls):
   - Mirrors the https://www.hot.co.zw/register onboarding structure (Individuals, Retail, Corporates, API Users) with per-endpoint rate limiting (carrier-NAT aware), human verification / CAPTCHA validation, Terms acceptance enforcement, and bot/WAF header rejection.

7. Recommended Stack & MVVM Architecture:
   - Built with React Native (Expo + TypeScript) for Android, iOS, and Web portability, paired with a modular Node.js / TypeScript / PostgreSQL 16 API gateway.
   - Strictly enforces MVVM boundaries (Screens -> ViewModels -> Domain/Repositories -> Infrastructure), verified continuously by automated architecture guard tests.

============================================================
3. ENGINEERING HONESTY & PRODUCTION READINESS DISCLOSURE
============================================================
- Automated Verification: 76/76 server tests (including PostgreSQL 16 concurrency, crash recovery, migration rollbacks, and real pg_dump/psql disaster-recovery restore) and 26/26 mobile behavioral, MVVM, and WCAG contrast tests pass with 0 TypeScript errors.
- Isolated National-Scale Benchmark (PostgreSQL 16): Benchmarked progressively up to 1,000,001 registered accounts and 10,000,002 transaction records (7,925.08 MB), achieving 2.24 ms auth lookup, 1.83 ms reference lookup, 14.08 ms indexed pagination, 410.03 ms full-history analytics, and 52.06 TPS across 24 concurrent workers with 0% error rate and exact $20 = $20 idempotency protection.
- Honest Payment Rail Separation: The HOT V3 Wallet / operator-float integration is active under strict allowlisted operator controls. External acquiring rails (EcoCash, OneMoney, InnBucks, ZimSwitch/Card) are implemented with provider interfaces and sandbox contract tests, and intentionally remain marked UNCONFIGURED in live mode until approved merchant credentials and webhook signing secrets are provisioned.

I would welcome the opportunity to walk the panel through a live 5-minute demonstration on a clean Android device and answer technical or business questions.

Kind regards,
Brian Lupao
Candidate — HOT Recharge App Hackathon (Round 1)
Africa University
Phone / WhatsApp: +263 78 452 9134
Email: lupaob@africau.edu | lupaobrian98@gmail.com
```

---

## 2. 5-Minute Live Judge Demo Script (Timed Walkthrough)

### Minute `0:00 – 0:45` | Clean Install, Landing & Sunlight Vendor Mode
1. Show the Judge QR Hub (`https://hot-recharge-zimbabwe.vercel.app/download.html`) and demonstrate scanning the QR code on an Android API 24+ phone (or open `https://hot-recharge-zimbabwe.vercel.app/` in a browser for projection).
2. Highlight the Landing Hero, Services grid (`ZETDC`, `Airtime & Bundles`, `TelOne`, `Nyaradzo`, `Four StockAccounts`, `Offline Vault`), and the in-app **Scan QR for Android APK** modal.
3. Click the **Dark / Sunlight** toggle to show how every view switches to high-contrast outdoor readability for Zimbabwean street vendors and kiosks under direct sun (WCAG AA enforced by automated guard tests).

### Minute `0:45 – 1:45` | Registration (`hot.co.zw/register`) & Anti-Bot Protection
1. Tap **Sign In / Create Account**.
2. Show the **Create Account** tab matching `https://www.hot.co.zw/register` (`Individuals`, `Retail`, `Corporates`, `API Users`), inline validation, crisp `Show`/`Hide` PIN toggle, Terms acceptance, and human-verification challenge backed by server-side rate limiting and WAF bot guards.
3. Return to Landing and tap **Open demo preview** (or sign in with a test account) to enter the main app without exposing live secrets.

### Minute `1:45 – 3:00` | 4 StockAccounts, ProductID `100` & Dynamic HOT V3 Catalog
1. On **Home**, highlight the **4-Wallet Regulatory StockAccounts** banner (`#1 ZiG`, `#2 ZiG Utility`, `#3 USD`, `#4 USD Utility`) showing IMTT & `0%` VAT utility segregation alongside the currency switch (`USD` <-> `ZiG`).
2. Tap **Pinless Airtime (#100)** to demonstrate the primary USD pinless airtime flow and carrier prefix validation (`Econet`, `NetOne`, `Telecel`, `TelOne`).
3. Open **ZESA** to show live meter lookup (automatically invalidated if target/currency edits occur) and the stepped domestic lifeline tariff calculator (`$3.00` USD yields `50 kWh` at Tier 1; `$20.00` spills cleanly into Tier 2).
4. Open **All Live HOT V3 Products (Dynamic Explorer)** to show `21` dynamically discovered V3 products from `GET /products/0`, wallet filter chips (`All Wallets`, `#3 USD`, `#4 USD Utility`, `#1 ZiG`, `#2 ZiG Utility`), schema-driven required option inputs, and the clean header `← Back` control.

### Minute `3:00 – 4:00` | Financial Integrity, Offline Token Vault & Shared-Device Privacy
1. Open the **Offline Token Vault** tab (`Vault`) and explain that ZESA 20-digit tokens (`5x4` grouping) and voucher PINs are stored inside `enc:v1:` per-account encrypted envelopes backed by device SecureStore — never plaintext and never decryptable across accounts.
2. Explain degraded GSM/3G protection: every checkout locks a stable `agentReference` and idempotency key before submission, retries reconcile `HTTP 409` cleanly without double-debiting, pending/uncertain POS sales never award premature commissions, and transaction lookups distinguish `SERVER_VERIFIED` vs `LOCAL_CACHE`.
3. Tap top-right **Sign Out** to show immediate root navigation reset back to the Landing screen with zero residual user balances or tokens left on screen.

### Minute `4:00 – 5:00` | Production Engineering, Disaster Recovery & National Scale
1. Show `/api/ready` (`https://hot-recharge-v3-gateway.onrender.com/api/ready`) returning live PostgreSQL readiness (`200 OK`) and `/api/v3/payments/methods` showing honest separation between live `Wallet` and `UNCONFIGURED` external acquiring rails.
2. Present the verified engineering & scale evidence:
   - **CI & Automated Gates:** `76/76` server tests + `26/26` mobile tests (`102` total tests, `0` TS errors), green `Server CI` (`#49765056603`) and `Mobile CI` (`#49845462958`).
   - **Disaster Recovery:** Real `pg_dump` / `psql` restoration rehearsal, `.down.sql` rollbacks for migrations `003` and `004`, and a purchase-pause kill switch allowing reconciliation and refunds to continue safely.
   - **National-Scale PG16 Benchmark:** Tested progressively up to `1,000,001` accounts and `10,000,002` transactions (`7,925.08 MB`) with `2.24 ms` login, `1.83 ms` reference lookup, `14.08 ms` pagination, `410.03 ms` analytics, `52.06 TPS` across `24` concurrent workers (`0%` error rate), and exact `$20 = $20` duplicate-storm preservation.

---

## 3. Executive Pitch Summary & Tough Judge / Auditor Q&A Prep

### 30-Second Executive Pitch
> "Zimbabwe's national recharge app cannot only work on fast office Wi-Fi — it must protect customer funds on `<2 GB` Android 7 phones over congested 3G during load-shedding. We built a strict MVVM React Native app and PostgreSQL 16 HOT V3 gateway where every cent uses integer minor-unit arithmetic across all four regulatory StockAccounts, every electricity token and PIN survives blackouts inside a per-account encrypted Offline Vault, and every timed-out purchase reconciles idempotently without double-debiting — backed by `102` automated tests and a measured `1M`-account / `10M`-transaction PostgreSQL benchmark."

### Anticipated Auditor & Business Judge Questions

| Tough Question | Crisp, Verified Answer |
|---|---|
| **Why React Native instead of native Kotlin/Swift or Flutter?** | React Native is explicitly recommended in the hackathon brief, builds an installable Android API 24+ APK (`zw.co.hotrecharge.app`) while giving iOS and Web PWA reach from one TypeScript codebase, and lets CI enforce strict MVVM boundaries programmatically (`mvvmArchitectureGuard.test.mjs`). |
| **How do you prove MVVM isn't just folder naming?** | Automated architecture guards inspect `src/screens`, `src/viewmodels`, and `src/domain` on every commit — blocking screens from importing HTTP/storage directly, enforcing `use*ViewModel` bindings across domain screens, and keeping `domain/` independent of React Native and storage libraries. |
| **How do you prevent double charges on flaky Econet/NetOne 3G networks?** | Clients lock a stable `agentReference` and idempotency key before network submission. Retries reuse the same reference; the server enforces PostgreSQL uniqueness + row-level balance locking, reconciles `HTTP 409` replays cleanly, and runs pending reconciliation and expiry-refund workers without fabricating success. |
| **How are Zimbabwe's IMTT & 0% VAT utility rules enforced?** | Monetary values run in integer minor units (`Money` value object — zero float rounding drift). `#2 ZiG Utility` and `#4 USD Utility` apply `0%` VAT, while telecom accounts (`#1 ZiG`, `#3 USD`) extract statutory `15%` VAT from gross cents and segregate balances across all 4 `StockAccount`s. |
| **Are EcoCash, OneMoney, InnBucks, and Card live today?** | No — and we intentionally never fake them. We implemented the provider interfaces, webhook signature verification, duplicate replay protection, and sandbox contract tests while keeping live external acquiring disabled (`UNCONFIGURED`) until approved production merchant credentials and webhook secrets are supplied. |
| **Is Render Free hosting ready for public national production?** | No — Render Free is strictly for the Round 1 demo (its free PostgreSQL expires after 30 days, tracked explicitly in our operations pack). For pilot and national scale, the stateless gateway containers and migrations (`001`–`004`) are ready for managed HA PostgreSQL with automated backups, horizontal replicas behind TLS load balancing, and operational monitoring. |

---

## 4. 60-Second Pre-Send Verification Checklist (Before `18 January 2027`)

- [ ] **Render PostgreSQL Active:** Confirm `hot-recharge-ledger-db` has been renewed or upgraded prior to `~12 Jan 2027` and `GET https://hot-recharge-v3-gateway.onrender.com/api/ready` returns `200 OK` (`database.ok === true`).
- [ ] **Fresh Non-Expired EAS APK:** Confirm a fresh `eas build -p android --profile preview` was built before `30 Dec 2026` expiry, updated in `mobile/public/download.html`, rebuilt into `mobile/dist` with Render `EXPO_PUBLIC_*` env vars, deployed to Vercel, and updated inside Section 1's email body above.
- [ ] **Physical Android API 24 Device Check:** Confirm QR install, cold start, keyboard avoidance, Dark/Sunlight modes, and degraded-network behavior were verified on a real `<2 GB` Android phone (Checklist in Doc `14`, Section 4).
- [ ] **Zero Secrets & Clean Incognito Link Check:** Open every URL in Section 1 in a fresh incognito tab, confirm zero credentials or `server/.env` values appear in the email, remove the `[PRE-SEND]` bracketed notes, and send to `takudzwa@csz.org.zw`.
