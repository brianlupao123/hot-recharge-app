# Official Round 1 Brief Exegesis & Honourable Competition Timeline
## Deep Sentence-by-Sentence Decode & Strategic Roadmap to 18 January 2027

**Candidate:** Brian Lupao — Solo Lead Architect (Africa University)  
**Competition:** Computer Society of Zimbabwe (CSZ) × HOT Recharge App Hackathon  
**Official Brief Analyzed:** Takudzwa Gatsi (`takudzwa@csz.org.zw`), 08 December 2026, 09:35 AM  

---

## 1. Crucial Clarity: Solo Entry vs. Competitors (Decoding the Email Address Header)

* **`from: Takudzwa Gatsi <takudzwa@csz.org.zw>` / `to: Takudzwa Gatsi <takuegatsi@gmail.com>`:**
  Takudzwa sent the Round 1 kickoff email using **BCC (Blind Carbon Copy)** for all selected contestants, placing his own secondary Gmail (`takuegatsi@gmail.com`) in the `To:` field so every competitor's identity and email address remains strictly private from rival contestants.
* **Why `"Your team members"` and `"collaborate"` appear in the body:**
  1. Students could apply in November either as a **Solo Candidate** (Brian Lupao) or as a **pre-registered multi-student team** on one form.
  2. HOT Recharge adapted their **corporate commercial partner V3 onboarding guide** (written for companies with both a *"business side"* and *"developers"*).
  3. **Rule for You:** You compete **independently (alone)** as Africa University's solo architect. Never add rival competitors to `https://www.hot.co.zw/users` and never share source code or credentials outside official CSZ/HOT Recharge judging channels.

---

## 2. Key Technical & Regulatory Signals Decoded from the Brief

1. **4 Regulatory `StockAccounts` (RBZ & ZIMRA Tax Segregation):**
   * Called `StockAccounts` (prepaid inventory ledgers) rather than consumer deposit wallets for RBZ regulatory compliance.
   * Split into `#1 ZiG` & `#3 USD` (standard 15% VAT telecom airtime/bundles/TelOne) vs. `#2 ZiG Utility` & `#4 USD Utility` (segregated 0% VAT & IMTT statutory rules for ZETDC electricity and Nyaradzo funeral assurance).
2. **Dynamic Products & Fields (`GET /products/0` + `GET /query/stock/{ProductId}`):**
   * Product availability, `requiredOptions`, `metaData`, and bundle pricing change dynamically; handled by both live bundle queries and `DynamicCatalogScreen.tsx`.
3. **30-Minute Bearer JWT Refresh (`POST /identity/refresh`):**
   * Access tokens expire every 1,800 seconds (30 minutes); `hotRechargeV3.ts` decodes JWT `exp` and rotates automatically via `POST /identity/refresh`.
4. **Recommended First Product (`ProductID 100 – USD Pinless Airtime`):**
   * Highlighted as the primary tab on `AirtimeScreen.tsx`.
5. **Parenthetical Registration Clue (`hot.co.zw/register` + Per-Endpoint Rate Limiting, CAPTCHA & WAF Bot Rejection):**
   * HOT Recharge noted they are developing a mobile-specific registration endpoint requiring per-endpoint rate limiting, CAPTCHA, and bot rejection — mirrored across `LoginScreen.tsx` and `server/src/server.ts`.
6. **Hardware Elimination Test (`Android API 24 / Android 7.0`, `<2GB RAM`, Slow CPU) + React Native MVVM:**
   * React Native (Expo 55) satisfies both Android API 24+ `.apk` delivery and direct portability to iOS/Swift, structured with 100% uniform MVVM ViewModels (`mobile/src/viewmodels/*`).

---

## 3. Honourable Master Competition Timeline (Nov 2026 – Feb 2027)

| Dates | Milestone | Key Deliverables | Status |
| :--- | :--- | :--- | :--- |
| **Nov 2026** | **Phase 0: National Application** | Submitted CSZ application + live PWA preview (`hot-recharge-zimbabwe.vercel.app`) & private repo. | ✅ **DONE** |
| **04 Dec 2026** | **Phase 1A: Official Selection** | Selected by CSZ Secretariat (`info@csz.org.zw`); sent professional acceptance reply. | ✅ **DONE** |
| **08 – 09 Dec 2026** | **Phase 1B/C: V3 Onboarding, 100% MVVM, Native APK & Permanent QR Hub** | Registered `SuperAdmin` + `APIuser` (`lupaobrian98@gmail.com`), verified live V3 API, built all 11 MVVM ViewModels, Dynamic V3 Explorer, signed Android `.apk`, physical phone testing, safe-area/keyboard fixes, and `/download.html` QR hub. | ✅ **DONE** |
| **10 – 15 Dec 2026** | **Phase 2: Cloud HTTPS Backend & Live-Wired APK v3 (`PEND-02`)** | Deploy `server/` to public HTTPS (Render/Railway), set `EXPO_PUBLIC_API_URL`, and rebuild `.apk` (`versionCode: 3`). | ⏳ **NEXT UP** |
| **16 – 29 Dec 2026** | **Phase 3: Android 7.0 (`<2GB RAM`) Benchmark & `$1` Live `ProductID 100` Test (`PEND-04`)** | Benchmark cold-start & RAM on clean Android 7.0 (`API 24`, `<2GB RAM`) and capture 1 real live `ProductID 100` recharge + `/query/transaction` proof. | 📅 **PLANNED** |
| **30 Dec 2026 – 14 Jan 2027** | **Phase 4: 3-Min Judge Demo Video, Fresh Jan EAS Build & Code Freeze** | Record HD hardware walkthrough video, refresh 30-day EAS APK link behind `/download.html`, and run clean-phone dress rehearsal. | 📅 **PLANNED** |
| **15 – 17 Jan 2027** | **Phase 5: Honourable Early Round 1 Submission** *(Deadline: **18 Jan 2027**)* | Submit `.apk`, Permanent Judge QR, Web URL, Dossier PDF, and Android 7.0 benchmark report 24–72h ahead of the 18 Jan 2027 cutoff. | 🎯 **TARGET** |
| **Late Jan – Feb 2027** | **Phase 6: Top-6 Finalist Shortlist & Round 2 Grand Finals** | Live national finals pitch competing for the **$1,000 USD Grand Prize** & HOT Recharge mentorship/career opportunity. | 🏆 **GOAL** |
