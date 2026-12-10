# Honourable Master Competition Timeline of Events (Nov 2026 – Feb 2027)
## Engineered for #1 National Victory & Commercial Zimbabwean Piloting (Zero Shortcuts)

**Candidate:** Brian Lupao — Solo Lead Architect (Africa University)  
**Competition:** Computer Society of Zimbabwe (CSZ) × HOT Recharge App Hackathon  
**Official Round 1 Build Window:** **08 December 2026 → 18 January 2027** (41 Calendar Days)  
**Quality Benchmark:** ISO/IEC 25010 + OWASP MASVS v2 + RBZ S.I. 80/2020 + POTRAZ CDPA [Cap 12:07] + ZIMRA VAT/IMTT  

---

## 1. Visual Competition & National Pilot Roadmap

```mermaid
flowchart TD
    P0["Phase 0: National Call & Application (Nov 2026 - DONE)"] --> P1["Phase 1: Selection, Live V3 Auth, 11/11 MVVM, First APK & Pilot Audit (04 - 10 Dec 2026 - DONE)"]
    P1 --> S1["Phase 2A - Sprint 1: Backend Concurrency, ZiG/Tax Rules, ACID Postgres & Reconciliation (10 - 12 Dec 2026 - NEXT)"]
    S1 --> S2["Phase 2B - Sprint 2: Android Keystore MASVS, R8 API 24, FlatList, Sunlight Mode & *180# Fallback (13 - 15 Dec 2026)"]
    S2 --> S3["Phase 2C - Sprint 3: Stateful Cloud Container + Managed Postgres HTTPS & R8 Signed APK v4 (16 - 18 Dec 2026)"]
    S3 --> P3["Phase 3: Clean Android 7.0 (<2GB RAM) Stress Test, Field UX QA & $1 Live Product #100 Proof (19 - 29 Dec 2026)"]
    P3 --> P4["Phase 4: 3-Min Judge Video, Fresh Jan EAS Build & Clean-Phone Dress Rehearsal (30 Dec 2026 - 14 Jan 2027)"]
    P4 --> P5["Phase 5: Honourable Early Round 1 Submission (15 - 17 Jan 2027 | Official Cutoff: 18 Jan 2027)"]
    P5 --> P6["Phase 6: Top-6 Finalist Shortlist -> Round 2 National Finals -> HOT Recharge National Pilot (Late Jan - Feb 2027)"]
```

---

## 2. Phase-by-Phase Execution Schedule & Quality Gates

### ✅ Phase 0 — National Application & Initial Prototype (Up to 20 Nov 2026) — COMPLETED
- [x] Designed and deployed initial cross-platform prototype (`https://hot-recharge-zimbabwe.vercel.app`).
- [x] Kept GitHub repository (`brianlupao123/hot-recharge-app`) **Private** to protect source code from rival applicants.
- [x] Submitted official CSZ Student Application Form representing **Africa University**.

### ✅ Phase 1 — Official Selection, Live V3 Onboarding, Core MVVM & National Pilot Audit (04 – 10 Dec 2026) — COMPLETED
- [x] **04 Dec 2026:** Selected by CSZ Secretariat (`info@csz.org.zw`); sent formal acceptance reply.
- [x] **08 Dec 2026:** Received Takudzwa Gatsi's Round 1 technical brief (`08 Dec 2026 – 18 Jan 2027`).
- [x] **08 Dec 2026:** Registered Master Account (`lupaob@africau.edu`, `SuperAdmin`) on `https://www.hot.co.zw/register` and dedicated `APIuser` teller (`lupaobrian98@gmail.com`) on `https://www.hot.co.zw/users`.
- [x] **09 Dec 2026:** Live-verified `POST /identity/login`, 30-min JWT expiry, `GET /account/balance/0` (4 StockAccounts), `GET /products/0` (27 live products), and `GET /query/stock/111` (55 live Econet bundles) against `https://ssl.hot.co.zw/api/v3/`.
- [x] **09 Dec 2026:** Built all 9 baseline Round 1 features, **11/11 MVVM ViewModels**, `DynamicCatalogScreen.tsx`, first signed EAS Android `.apk`, physical Samsung testing, safe-area & keyboard scroll fixes, and permanent `/download.html` Judge QR Hub.
- [x] **10 Dec 2026:** Conducted deep research on winning African fintech hackathons & RBZ/POTRAZ/ZIMRA national piloting (`09_NATIONAL_PILOT_QUALITY_AND_SCALABILITY_BLUEPRINT.md`), rejecting stateless serverless shortcuts in favor of stateful ACID production engineering.

---

### ⏳ Phase 2 — Three-Sprint National Pilot Engineering & Stateful Cloud Deployment (`10 – 18 Dec 2026`) — CURRENT FOCUS

#### Sprint 1: Backend National-Scale, Concurrency & Regulatory Hardening (`10 – 12 Dec 2026`)
- [ ] **`PILOT-02` (ZiG/USD Currency Ceilings & ZIMRA Tax Precision):** Replace flat `5,000` cap in `server/src/routes/api.ts` with currency- & V3-metadata-aware limits (`USD <= 10,000`, `ZiG <= 10,000,000`) and enforce exact `0% VAT` on Utility StockAccounts (`#2` ZiG Utility & `#4` USD Utility for ZETDC `41/24` and Nyaradzo `15/42`) vs `15% VAT` on `#1/#3`.
- [ ] **`PILOT-03` (Single-Flight 30-Min JWT Refresh Mutex & Timeout Auto-Reconciliation):** Prevent thundering-herd `/identity/refresh` race conditions under concurrent load, add `2–5 min` TTL caching for `/products/0` & `/query/stock/{id}`, and auto-poll `GET /query/transaction/{AgentReference}` on upstream ZETDC/MNO timeouts.
- [ ] **`PILOT-04` (ACID PostgreSQL Persistence & Cryptographic Hardening):** Wire full ACID PostgreSQL write-through (`pg` + `UNIQUE(agent_reference)` + indexed queries) alongside atomic JSON fallback, upgrade PIN verification to `crypto.timingSafeEqual` + 100k PBKDF2 iterations, and mask PII in logs per **POTRAZ Cyber & Data Protection Act [Chapter 12:07]**.
- [ ] **`PILOT-07` (Finance Reconciliation & Observability API):** Add `X-Correlation-Id` request tracing and `GET /api/v3/admin/reconciliation` comparing gateway ledger totals against live `GET /account/balance/0` StockAccounts + upstream P95 latency metrics.

#### Sprint 2: Mobile OWASP MASVS Security, API 24 (`<2GB RAM`) Efficiency & Field UX (`13 – 15 Dec 2026`)
- [ ] **`PILOT-01` (OWASP MASVS-STORAGE & Hardware Biometrics):** Persist native Android sessions & tokens in **Android Keystore (`expo-secure-store`)** + salted PIN hashes in `AsyncStorage` (fixing native RAM-only persistence in `mobile/src/services/auth.ts`), integrate real fingerprint/face unlock via `expo-local-authentication`, and wipe sensitive caches on Sign-Out.
- [ ] **`PILOT-05` (Android API 24 `<2GB RAM` Memory & Binary Shrinking):** Add `expo-build-properties` (`minSdkVersion: 24`, R8/ProGuard code & resource shrinking to cut `.apk` size by ~40–50%, `allowBackup: false`) and replace `.map()` in `VaultScreen` & `BundlePackageList` with memory-virtualized `FlatList` (`removeClippedSubviews`, `windowSize={5}`).
- [ ] **`PILOT-06` (Zimbabwean Field UX & Zero-Data Continuity):** Add **1-Tap Outdoor Sunlight High-Contrast Vendor Mode** (`>= 7:1` WCAG AAA contrast for street vendors), **Live Offline Network Banner + 1-Tap HOT `*180#` USSD / `SMS 180` GSM Fallback**, and a **Pre-Debit Confirmation Sheet** displaying verified recipient name & exact StockAccount before settlement.

#### Sprint 3: Stateful Cloud Container + Managed Postgres HTTPS & Signed APK `v4` (`16 – 18 Dec 2026`) (`PEND-02`)
- [ ] Push all commits to private GitHub repo over general mobile data / unrestricted Wi-Fi.
- [ ] Deploy stateful `server/` container on **Render** (`render.yaml`) backed by **Managed PostgreSQL (`DATABASE_URL`)** + encrypted `HOT_RECHARGE_ACCESS_CODE` & `HOT_RECHARGE_PASSWORD`.
- [ ] Point `EXPO_PUBLIC_API_URL` to live HTTPS gateway, compile R8-optimized `minSdkVersion: 24` `.apk` (`versionCode: 4`) on Expo EAS, update `/download.html`, and verify live on physical Android hardware.

---

### 📅 Phase 3 — Clean Android 7.0 (`<2GB RAM`) Benchmark, Field Pilot QA & Live `ProductID 100` Proof (`19 – 29 Dec 2026`) (`PEND-04`)
- [ ] Sideload `versionCode: 4` `.apk` onto a clean **Android API 24 (Android 7.0), `<2GB RAM`, slow CPU** device/AVD.
- [ ] Record formal engineering metrics for the Dossier: **APK size (`<35 MB`)**, **Cold-start latency (`<2.5s`)**, **Peak PSS RAM (`<180 MB`)**, **60 FPS `FlatList` scroll**, **Outdoor Sunlight contrast check**, and **App-restart session survival**.
- [ ] Top up `\$1.00 USD` via `https://www.hot.co.zw` Self Topup, execute **1 real live `ProductID 100` (`\$0.50 USD`) USD Pinless Airtime recharge**, and verify matching balances across:
  1. Mobile App Vault & `Check Status` (`GET /query/transaction/{AgentReference}`),
  2. `GET /api/v3/admin/reconciliation`, and
  3. Official `https://www.hot.co.zw` online merchant report!

---

### 📅 Phase 4 — Championship Polish, 3-Min Demo Video & Dress Rehearsal (`30 Dec 2026 – 14 Jan 2027`)
- [ ] **05–10 Jan 2027:** Refresh Expo EAS `.apk` build link behind permanent `/download.html` QR code so the 30-day EAS artifact stays active throughout **February 2027** judging.
- [ ] **08–12 Jan 2027:** Record crisp **3-minute HD hardware + architecture walkthrough video** showcasing physical phone QR install, `ProductID 100`, 4 StockAccounts, ZESA 20-digit token, 16-digit PIN, TelOne, Nyaradzo, Failed-txn audit, Dynamic V3 Explorer, Sunlight Mode, `*180#` fallback, and MVVM + ACID Postgres architecture.
- [ ] **13–14 Jan 2027:** Clean-phone dress rehearsal over mobile data (laptop OFF) + **Final Code Freeze**.

### 🎯 Phase 5 — Honourable Early Round 1 Submission (`15 – 17 Jan 2027` | Official Cutoff: `18 Jan 2027`)
- [ ] Submit complete Round 1 package **24–72 hours early** via CSZ's official submission channel:
  1. Signed R8-optimized `minSdkVersion: 24` `.apk` + **1-Scan Permanent Judge QR (`https://hot-recharge-zimbabwe.vercel.app/download.html`)**
  2. Live Web/PWA URL (`https://hot-recharge-zimbabwe.vercel.app`) & Stateful Cloud Gateway Health/Reconciliation report
  3. Exported PDF of `04_EXECUTIVE_SYSTEM_DOSSIER_AND_USER_MANUAL.md` + `09_NATIONAL_PILOT_QUALITY_AND_SCALABILITY_BLUEPRINT.md` + Android 7.0 Benchmark Report
  4. 3-minute demonstration video + private repo judge read-access (as instructed by CSZ)

### 🏆 Phase 6 — Top-6 Finalist Shortlist, Round 2 Finals & National Pilot (`Late Jan – Feb 2027`)
- [ ] Advance into the **Top 6 National Finalists**, deliver live finals pitch with **Slide-1 Judge QR Code**, win the **\$1,000 USD Grand Prize**, and transition into national commercial piloting with HOT Recharge!
