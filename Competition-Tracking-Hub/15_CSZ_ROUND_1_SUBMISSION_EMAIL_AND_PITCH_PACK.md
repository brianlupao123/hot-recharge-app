# CSZ HOT Recharge App Hackathon — Round 1 Submission Email, Demo Script & Executive Pitch Pack

- **Candidate:** Brian Lupao (Africa University — `lupaob@africau.edu` / `lupaobrian98@gmail.com` / `+263 78 452 9134`)
- **Recipient:** Takudzwa Gatsi, CSZ Secretariat (`takudzwa@csz.org.zw`), Computer Society of Zimbabwe, 6 Baines Avenue, Harare
- **Competition Window:** `08 December 2026` – `18 January 2027`
- **Verified Code & Config Baseline on `main`:** `3bb1d15dff9f2f3e76b968b6b5477cfd8e8aded1`
- **Latest Signed Android APK Build:** `ea4a5180-5560-4723-a642-50dd7d72070a` (`expires 2027-01-01T11:55:45.254Z`; rebuild again in mid-January 2027 before deadline)
- **Companion Guides:** `14_ROUND_1_SUBMISSION_AND_PILOT_PACK.md` & `16_ENVIRONMENT_VARIABLES_SECRETS_AND_CLOUD_CONFIG_GUIDE.md`

---

## 0. Optional Early Progress Check-In Email (Send Now to Put Your Work on CSZ's Radar)

> Use this shorter email right away (`18 Dec 2026`) if you want CSZ Secretariat to know your HOT V3 integration and live links are active while you complete phone testing and January refreshes.

```text
To: Takudzwa Gatsi <takudzwa@csz.org.zw>
Subject: HOT Recharge App Hackathon | Round 1 Progress Update & Submission Inquiry — Brian Lupao

Dear Takudzwa,

Thank you again for the Round 1 registration and HOT Recharge V3 integration brief. I am writing to share a brief progress update and confirm the expected final submission process ahead of the 18 January 2027 deadline.

I have completed my HOT Recharge master API registration and built an initial end-to-end Round 1 version using React Native (Expo 55, Android API 24+) with strict MVVM architecture and a PostgreSQL-backed HOT V3 gateway covering:
- 30-minute Bearer JWT auto-refresh and dynamic HOT V3 product discovery (including ProductID 100 USD pinless airtime, all Zimbabwean MNOs, TelOne, ZESA/ZETDC, and Nyaradzo)
- All 4 regulatory StockAccounts (ZiG, ZiG Utility, USD, USD Utility) with IMTT / 0% VAT utility segregation
- Transaction verification, 20-digit token & PIN Offline Vault, and hot.co.zw/register-aligned onboarding with rate limiting and anti-bot controls

Early preview links (live for initial inspection while I continue physical device testing and refinements through January):
- Permanent Android APK Download Hub & QR: https://hot-recharge-zimbabwe.vercel.app/download.html
- Live Web Preview: https://hot-recharge-zimbabwe.vercel.app/
- Gateway Readiness: https://hot-recharge-v3-gateway.onrender.com/api/ready
- Repository & CI: https://github.com/brianlupao123/hot-recharge-app

Could you kindly confirm whether final Round 1 submissions (APK, repository, and demo) should be emailed directly to this address or uploaded via a dedicated CSZ portal before 18 January 2027?

Kind regards,
Brian Lupao
Africa University
Tel / WhatsApp: +263 78 452 9134
Email: lupaob@africau.edu | lupaobrian98@gmail.com
```

---

## 1. Ready-to-Send Official Round 1 Submission Email

> **[PRE-SEND REMINDER — REMOVE THESE TWO LINES BEFORE SENDING]:**
> Before clicking **Send** in January 2027, complete the **60-Second Pre-Send Checklist (Section 4)** — specifically: (1) refresh the EAS Preview APK before `01 Jan 2027` expiry (`ea4a5180-5560-4723-a642-50dd7d72070a`) and update `/download.html`, and (2) renew or upgrade the Render Free PostgreSQL database before `~12 Jan 2027` expiry. Remove every `[PRE-SEND NOTE: ...]` line inside the email body below before emailing.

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
  https://expo.dev/accounts/lupao/projects/hot-recharge-app/builds/ea4a5180-5560-4723-a642-50dd7d72070a
  [PRE-SEND NOTE: Update build link here after refreshing the Jan 2027 EAS preview APK]
- Live Cross-Platform Web PWA (Instant Browser Evaluation & Guest Preview):
  https://hot-recharge-zimbabwe.vercel.app/
- Live HTTPS HOT V3 Gateway & Dependency Readiness Probes:
  Health: https://hot-recharge-v3-gateway.onrender.com/api/health
  Readiness (PostgreSQL): https://hot-recharge-v3-gateway.onrender.com/api/ready
  Payment Methods Status: https://hot-recharge-v3-gateway.onrender.com/api/v3/payments/methods
  (Note: The free-tier gateway may take ~30-50 seconds to wake on the first cold request.)
- Source Code Repository (main branch, verified baseline 3bb1d15+):
  https://github.com/brianlupao123/hot-recharge-app
  Server CI (PostgreSQL 16 + Docker): https://github.com/brianlupao123/hot-recharge-app/actions/runs/50038761066
  Mobile CI (MVVM + WCAG + Behavior): https://github.com/brianlupao123/hot-recharge-app/actions/runs/50038761128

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
   - **CI & Automated Gates:** `76/76` server tests + `26/26` mobile tests (`102` total tests, `0` TS errors), green `Server CI` (`#50038761066`) and `Mobile CI` (`#50038761128`).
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
- [ ] **Fresh Non-Expired EAS APK:** Confirm a fresh `eas build -p android --profile preview` was built in January 2027 (replacing the `01 Jan 2027` expiry build `ea4a5180-5560-4723-a642-50dd7d72070a`), updated in `mobile/public/download.html`, rebuilt into `mobile/dist` with Render `EXPO_PUBLIC_*` env vars, deployed to Vercel, and updated inside Section 1's email body above.
- [ ] **Physical Android API 24 Device Check:** Confirm QR install, cold start, keyboard avoidance, Dark/Sunlight modes, and degraded-network behavior were verified on a real `<2 GB` Android phone (Checklist in Doc `14`, Section 4).
- [ ] **Zero Secrets & Clean Incognito Link Check:** Open every URL in Section 1 in a fresh incognito tab, confirm zero credentials or `server/.env` values appear in the email, remove the `[PRE-SEND]` bracketed notes, and send to `takudzwa@csz.org.zw`.

---

## 5. Candidate Master Action Checklist (`18 Dec 2026 – 18 Jan 2027`)

### A. Now (`18 – 23 December 2026`)
- [ ] **1. Send the Early Progress Check-In email to CSZ:** Copy Section 0 above and email `takudzwa@csz.org.zw` so CSZ knows you are actively integrated and confirms whether final Round 1 submission goes via email or a portal.
- [ ] **2. Verify Render Dashboard secret allowlists:** Open `https://dashboard.render.com` -> `hot-recharge-v3-gateway` -> **Environment**, and confirm `HOT_LIVE_OPERATOR_USER_IDS` and `RECONCILIATION_USER_IDS` include your operator/admin account ID(s).
- [ ] **3. Verify your HOT Recharge portal account (`https://www.hot.co.zw/users`):** Confirm your master API user (and any team logins if applicable) is active, and fund a small USD float for live ProductID `100` testing.
- [ ] **4. Test the APK on a real Android phone:** Open `https://hot-recharge-zimbabwe.vercel.app/download.html`, install the APK (`ea4a5180-5560-4723-a642-50dd7d72070a`), and complete the 8-item checklist in Section 4 of `14_ROUND_1_SUBMISSION_AND_PILOT_PACK.md` (ideally on a clean `<2 GB` RAM / Android 7.0+ `API 24` phone).
- [ ] **5. Run 1 controlled live `ProductID 100` airtime test:** Follow Section 5 of `14_ROUND_1_SUBMISSION_AND_PILOT_PACK.md` for one minimum-value USD pinless airtime recharge (`ProductID 100`) and confirm the transaction shows up in `https://www.hot.co.zw/users` reporting.
- [ ] **6. Free up disk space on laptop drive `C:`:** Run Windows Disk Cleanup / Storage Sense to clear stale files in `AppData\Local\Temp` before January builds.

### B. Early–Mid January (`05 – 14 January 2027`) — *Critical Expiry Refresh*
- [ ] **7. `05 – 10 Jan 2027` — Renew or upgrade Render PostgreSQL:** `hot-recharge-ledger-db` (created `13 Dec 2026`) expires around **`12 January 2027`**. Back up if needed, renew/upgrade in `https://dashboard.render.com`, link `DATABASE_URL`, apply migrations if fresh, and verify `https://hot-recharge-v3-gateway.onrender.com/api/ready` returns `200 OK`.
- [ ] **8. `10 – 14 Jan 2027` — Rebuild fresh signed Android APK & update Vercel:** Rebuild `eas build -p android --profile preview` (replacing `ea4a5180-5560-4723-a642-50dd7d72070a`, which expires `01 Jan 2027`), update `mobile/public/download.html`, copy/export `mobile/dist` with Render production env vars, and redeploy to Vercel.

### C. Final Submission (`14 – 17 January 2027` — Deadline `18 January 2027`)
- [ ] **9. Complete Pre-Send Check & Submit to CSZ:** Update Section 1's email above with your fresh January 2027 APK build URL, remove `[PRE-SEND]` bracketed notes, verify every link in an Incognito browser (warming up Render `/api/health`), and send to `takudzwa@csz.org.zw` (or the confirmed portal).
- [ ] **10. Rehearse your 5-minute live judge demo & Q&A:** Walk through Sections 2 and 3 above once on your phone and laptop before judging.
