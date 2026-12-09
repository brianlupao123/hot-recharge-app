# Honourable Master Competition Timeline of Events (Nov 2026 – Feb 2027)

**Candidate:** Brian Lupao — Solo Lead Architect (Africa University)  
**Competition:** Computer Society of Zimbabwe (CSZ) × HOT Recharge App Hackathon  
**Official Round 1 Build Window:** **08 December 2026 → 18 January 2027** (41 Calendar Days)  

---

## 1. Visual Competition Roadmap

```mermaid
flowchart TD
    P0["Phase 0: National Call & Application (Nov 2026 - DONE)"] --> P1["Phase 1: Selection, V3 Onboarding, 100% MVVM & First APK (04 - 09 Dec 2026 - DONE)"]
    P1 --> P2["Phase 2: Cloud HTTPS Gateway & Live-Connected APK v3 (10 - 15 Dec 2026 - NEXT)"]
    P2 --> P3["Phase 3: Android 7.0 (<2GB RAM) Stress Test & $1 Live Product #100 Proof (16 - 29 Dec 2026)"]
    P3 --> P4["Phase 4: 3-Min Judge Video, Fresh Jan EAS Build & Dress Rehearsal (30 Dec 2026 - 14 Jan 2027)"]
    P4 --> P5["Phase 5: Honourable Early Round 1 Submission (15 - 17 Jan 2027 | Cutoff: 18 Jan 2027)"]
    P5 --> P6["Phase 6: Round 1 Judging -> Top-6 Finalists -> Round 2 National Grand Finals (Late Jan - Feb 2027)"]
```

---

## 2. Week-by-Week Execution Schedule & Checkpoints

### ✅ Phase 0 — National Application & Initial Prototype (Up to 20 Nov 2026) — COMPLETED
- [x] Designed and deployed initial cross-platform prototype (`https://hot-recharge-zimbabwe.vercel.app`).
- [x] Kept GitHub repository (`brianlupao123/hot-recharge-app`) **Private** to protect source code from rival applicants.
- [x] Submitted official CSZ Student Application Form representing **Africa University**.

### ✅ Phase 1 — Official Selection, Live V3 Onboarding & Core Build (04 – 09 Dec 2026) — COMPLETED
- [x] **04 Dec 2026:** Selected by CSZ Secretariat (`info@csz.org.zw`); sent formal acceptance reply.
- [x] **08 Dec 2026:** Received Takudzwa Gatsi's Round 1 technical brief (`08 Dec 2026 – 18 Jan 2027`).
- [x] **08 Dec 2026:** Registered Master Account (`lupaob@africau.edu`, `SuperAdmin`) on `https://www.hot.co.zw/register` and dedicated `APIuser` teller (`lupaobrian98@gmail.com`) on `https://www.hot.co.zw/users`.
- [x] **09 Dec 2026:** Live-verified `POST /identity/login`, 30-min JWT expiry, `GET /account/balance/0` (4 StockAccounts), `GET /products/0` (27 live products), and `GET /query/stock/111` (55 live Econet bundles) against `https://ssl.hot.co.zw/api/v3/`.
- [x] **09 Dec 2026:** Implemented all 9 Round 1 criteria, **11/11 MVVM ViewModels**, `DynamicCatalogScreen.tsx`, signed EAS Android `.apk`, physical Samsung installation, Android safe-area & keyboard scroll fixes, and permanent `/download.html` Judge QR Hub.

### ⏳ Phase 2 — Cloud HTTPS Gateway & Live-Wired Phone APK (`10 – 15 Dec 2026`) — CURRENT FOCUS (`PEND-02`)
- [ ] Push local Git commit (`583ad27`) to private GitHub repo on mobile hotspot.
- [ ] Deploy `server/` gateway to public Cloud HTTPS (Render / Railway) with secret environment variables `HOT_RECHARGE_ACCESS_CODE=lupaobrian98@gmail.com` and `HOT_RECHARGE_PASSWORD`.
- [ ] Update `EXPO_PUBLIC_API_URL` in `mobile/.env` & EAS environment to `https://<cloud-host>/api/v3`.
- [ ] Run `eas build -p android --profile preview` (`versionCode: 3`), update `/download.html`, redeploy Vercel, and install on your physical phone to verify fixed keyboard/safe-areas + live V3 catalog on mobile data!

### 📅 Phase 3 — Android 7.0 (`<2GB RAM`) Hardware Benchmark & Live `ProductID 100` Proof (`16 – 29 Dec 2026`) (`PEND-04`)
- [ ] Sideload `.apk` onto a clean **Android API 24 (Android 7.0), `<2GB RAM`** handset or throttled AVD (`1536MB RAM`, slow CPU).
- [ ] Measure & record cold-start latency (`<2.5s`), peak memory footprint (`<180MB`), and zero ANR/frame-drop stability in a formal 1-page benchmark section of the Dossier.
- [ ] Top up `\$1.00 USD` via `https://www.hot.co.zw` Self Topup and run **1 real live `ProductID 100` (`\$0.10–\$0.50 USD`) USD Pinless Airtime recharge**, capturing the live receipt + `GET /query/transaction/{AgentReference}` verification screenshot.

### 📅 Phase 4 — Championship Polish, 3-Min Demo Video & Dress Rehearsal (`30 Dec 2026 – 14 Jan 2027`)
- [ ] **05–10 Jan 2027:** Trigger a fresh January `eas build -p android --profile preview` and update `/download.html` so Expo's 30-day download link remains active all the way into **February 2027** judging.
- [ ] **08–12 Jan 2027:** Record a crisp **3-minute HD video walkthrough** showing physical phone QR installation, `ProductID 100`, 4 StockAccounts, ZESA 20-digit token, 16-digit PIN voucher, TelOne, Nyaradzo, Failed vs. Success transaction check, Dynamic V3 Explorer, and MVVM codebase tour.
- [ ] **13–14 Jan 2027:** Full clean-phone dress rehearsal (scan QR on a clean phone over mobile data with laptop turned OFF) + **Code Freeze**.

### 🎯 Phase 5 — Honourable Early Round 1 Submission (`15 – 17 Jan 2027` | Official Deadline: `18 Jan 2027`)
- [ ] Submit complete Round 1 deliverables **24–72 hours early** (protecting against last-day power or internet disruptions) via CSZ's official submission instructions:
  1. Direct signed `.apk` binary + **1-Scan Permanent Judge QR (`https://hot-recharge-zimbabwe.vercel.app/download.html`)**
  2. Live Web/PWA URL (`https://hot-recharge-zimbabwe.vercel.app`)
  3. Exported PDF of `04_EXECUTIVE_SYSTEM_DOSSIER_AND_USER_MANUAL.md` + Android 7.0 Benchmark Report
  4. 3-minute demonstration video + private repo judge access (as instructed by CSZ)

### 🏆 Phase 6 — Top-6 Finalist Shortlist & Round 2 National Grand Finals (`Late Jan – Feb 2027`)
- [ ] Advance into the **Top 6 National Finalists**.
- [ ] Deliver live finals pitch with **Slide-1 Judge QR Code** (*"Scan right now to test HOT Recharge v1.0 natively on your own Android phone"*), competing for the **\$1,000 USD Grand Prize**, mentorship, and opportunity to work with HOT Recharge!
