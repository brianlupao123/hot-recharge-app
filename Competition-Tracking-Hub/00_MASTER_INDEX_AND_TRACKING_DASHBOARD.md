# 🏆 HOT Recharge × CSZ Hackathon — Master Competition Tracking Hub
## Start Here: Complete Document Register, National Pilot Standards & Progress Tracker

**Solo Entrant & Lead Architect:** Brian Lupao (`lupaob@africau.edu` / `lupaobrian98@gmail.com` / `+263784529134`)  
**Institution:** Africa University — College of Engineering & Applied Sciences (Dept. of Computer Science & IT)  
**Competition:** Computer Society of Zimbabwe (CSZ) × HOT Recharge App Hackathon (*"YOUR CODE. THE NEXT RECHARGE."*)  
**Engineering Standard:** **National Commercial Pilot Grade** (ISO/IEC 25010 + OWASP MASVS v2 + RBZ S.I. 80/2020 + POTRAZ CDPA [Cap 12:07] + ZIMRA VAT/IMTT — **Zero Lazy Shortcuts**)  
**Round 1 Build Window:** **08 December 2026 → 18 January 2027** (41 Days)  
**Grand Prize Target:** **\$1,000 USD** + Technical Mentorship & National Deployment with HOT Recharge  
**Last Updated:** 10 December 2026  

---

## 1. Directory Map — Every Document in This Tracking Folder (`00` – `09`)

| # | File / Subfolder in `Competition-Tracking-Hub/` | Purpose |
| :--- | :--- | :--- |
| **`00`** | [`00_MASTER_INDEX_AND_TRACKING_DASHBOARD.md`](./00_MASTER_INDEX_AND_TRACKING_DASHBOARD.md) | **Master Command Center** — Quick checklist, live URLs, account roles, and 3-Sprint National Pilot roadmap. |
| **`01`** | [`01_OFFICIAL_EMAILS_AND_SENTENCE_BY_SENTENCE_BRIEF_DECODE.md`](./01_OFFICIAL_EMAILS_AND_SENTENCE_BY_SENTENCE_BRIEF_DECODE.md) | **Verbatim Archive of Both Official CSZ Emails** (`04 Dec` Selection + `08 Dec` Takudzwa Gatsi Round 1 Brief) + **Deep Sentence-by-Sentence Professional Decode** (BCC proof that you compete **solo/alone**, 4 regulatory StockAccounts, 30-min refresh, and parenthetical API clues). |
| **`02`** | [`02_HONOURABLE_COMPETITION_TIMELINE_NOV2026_TO_FEB2027.md`](./02_HONOURABLE_COMPETITION_TIMELINE_NOV2026_TO_FEB2027.md) | **Honourable Master Timeline of Events** — Full schedule incorporating **Sprints 1–3 National Pilot Hardening (`10–18 Dec`)**, **Android 7.0 `<2GB RAM` & Field Pilot QA (`19–29 Dec`)**, **Early Submission (`15–17 Jan 2027`)**, and **Round 2 Finals**. |
| **`03`** | [`03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md`](./03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md) | **Done vs. Pending Register + Dual Expectation Scorecard** — Tracks Round 1 Basic Criteria (`15/17` Done), What CSZ/HOT Can See (`Transparency Mirror`), and the **7 National Pilot Hardening Upgrades (`PILOT-01`..`PILOT-07`)**. |
| **`04`** | [`04_EXECUTIVE_SYSTEM_DOSSIER_AND_USER_MANUAL.md`](./04_EXECUTIVE_SYSTEM_DOSSIER_AND_USER_MANUAL.md) | **Executive System Dossier & Official User Manual** — Judge-ready PDF dossier with embedded permanent APK QR code, physical Android screenshots, and national pilot readiness overview. |
| **`05`** | [`05_MVVM_AND_SYSTEM_ARCHITECTURE_SPECIFICATION.md`](./05_MVVM_AND_SYSTEM_ARCHITECTURE_SPECIFICATION.md) | **MVVM, V3 Gateway & National Pilot Architecture Blueprint** — 11-ViewModel MVVM, 30-min single-flight JWT refresh mutex, ACID PostgreSQL + atomic fallback, OWASP MASVS Keystore security, and reconciliation architecture. |
| **`06`** | [`06_ROUND_1_JUDGING_RUBRIC_AND_PITCH_SCRIPT.md`](./06_ROUND_1_JUDGING_RUBRIC_AND_PITCH_SCRIPT.md) | **1:1 Grading Rubric, 6-Pillar Fintech Evaluation Matrix & Pitch Script** — Aligns our app to both Takudzwa's 9 Basic Criteria and the 100-point African Fintech National Pilot Rubric. |
| **`07`** | [`07_PRODUCT_REQUIREMENTS_AND_PRD.md`](./07_PRODUCT_REQUIREMENTS_AND_PRD.md) | **Product Requirements Document (PRD) & ISO 25010 SLAs** — Functional requirements, RBZ/POTRAZ/ZIMRA compliance mandates, sunlight/2G UX specs, and `<2GB RAM` Android 7.0 SLAs. |
| **`08`** | [`08_ORIGINAL_CSZ_APPLICATION_RECORD.md`](./08_ORIGINAL_CSZ_APPLICATION_RECORD.md) | **Archived November 2026 Application Submission** — Record of your selected application answers. |
| **`09`** | [`09_NATIONAL_PILOT_QUALITY_AND_SCALABILITY_BLUEPRINT.md`](./09_NATIONAL_PILOT_QUALITY_AND_SCALABILITY_BLUEPRINT.md) | **National Pilot Quality, Security & Scalability Research Study** — Deep research on how national fintech hackathons are won + surgical audit of the 7 production upgrades in our codebase. |
| **`10`** | [`10_ENTERPRISE_CODE_STRUCTURE_AND_AUDITOR_BLUEPRINT.md`](./10_ENTERPRISE_CODE_STRUCTURE_AND_AUDITOR_BLUEPRINT.md) | **Enterprise Fintech Code Structure & `ORAC-IOS` Benchmark Blueprint** — Corporate code-auditor review of `D:\Projects\orac-ios` + locked Clean-MVVM × ORAC modular folder architecture for `hot-recharge-app`. |
| **`10B`** | [`10B_FRONTEND_UX_STYLING_HELPERS_AND_API_LINKING_AUDIT.md`](./10B_FRONTEND_UX_STYLING_HELPERS_AND_API_LINKING_AUDIT.md) | **Deep Frontend UX, Styling, Guided Helpers & API-Linking Audit** — Audited against `ORAC_UI_MOCKUP_v7.html` & `ORAC_DOCSYS_V2`; uncovers 4 critical frontend-to-backend linking bugs + WCAG & Citizen-Helper upgrades for Codex. |
| **`11`** | [`11_ANTIGRAVITY_TO_CODEX_MASTER_SDLC_HANDOVER.md`](./11_ANTIGRAVITY_TO_CODEX_MASTER_SDLC_HANDOVER.md) | **Antigravity → Codex Master SDLC Handover Packet** — Immutable baseline rules (`G1`–`G7`), all 27 remaining tasks (`BATCH-0`..`BATCH-7` / `CDX-001`..`CDX-027`), `orac-job-tracking` contract guards, and copy-paste kickoff prompt. |
| **`11B`** | [`11B_CODEX_SAFE_EXECUTION_PLAYBOOK.md`](./11B_CODEX_SAFE_EXECUTION_PLAYBOOK.md) | **Codex Zero-Breakage 3-Checkpoint Playbook** — Branch isolation (`feat/codex-sdlc-hardening` vs `pre-codex-baseline`), single-command gate ([`verify-codex-gate.ps1`](../scripts/verify-codex-gate.ps1)), 3 safe staged Codex prompts, and 10-second rollback guide. |
| **`12`** | *(To be created by Codex)* `12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md` | **Codex Dedicated SDLC Marking List** — Append-only completion log created by Codex (leaving baseline register `03` untouched for Antigravity piloting audit). |
| **📁** | [`Assets-QR-and-Phone-Proof/`](./Assets-QR-and-Phone-Proof/) | **Visual Evidence Vault** — Branded never-expiring APK QR (`hot-recharge-apk-qr.png`), 3 physical Android phone screenshots, `hot.co.zw/users` active `APIuser` screenshot, and Expo verification proof. |
| **📁** | [`Official-HOT-V3-API-Specs/`](./Official-HOT-V3-API-Specs/) | **Official HOT Recharge V3 OpenAPI Reference Docs** — Offline copies of all 11 official V3 endpoint specs (`login.md`, `refreshing_token.md`, `balances.md`, `available_products.md`, `recharge_product.md`, etc.). |

---

## 2. Official Accounts, Live Deployments & Binary Locations (Zero Secrets Stored Here)

| System / Platform | Account / URL / File Path | Role / Status |
| :--- | :--- | :--- |
| **Live Production Web / PWA** | https://hot-recharge-zimbabwe.vercel.app | ✅ **LIVE (`HTTP 200 OK`)** |
| **Permanent Judge Android APK QR Hub** | https://hot-recharge-zimbabwe.vercel.app/download.html | ✅ **LIVE (Never Expires)** |
| **HOT Recharge Master Portal** | https://www.hot.co.zw (`lupaob@africau.edu`) | ✅ **`SuperAdmin` Active** *(Online reports mirror what HOT sees)* |
| **HOT Recharge V3 API Teller** | https://www.hot.co.zw/users (`lupaobrian98@gmail.com`) | ✅ **`Role: APIuser` Active** *(Credentials stored ONLY in untracked `server/.env`)* |
| **Expo EAS Build Cloud** | https://expo.dev/accounts/lupao/projects/hot-recharge-app | ✅ **Verified (`@lupao`)** |
| **Local Signed Android `.apk` Backup** | `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app\releases\HOT-Recharge-v1.0.0.apk` | ✅ **Saved (`65.48 MB` universal; Sprint 2 shrinks via R8)** |
| **Stateful Cloud Blueprint (`server/`)** | `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app\render.yaml` | ✅ **Ready (Stateful Node Container + Managed PostgreSQL)** |
| **Private GitHub Source Repository** | https://github.com/brianlupao123/hot-recharge-app | 🔒 **Keep PRIVATE** *(Protects your IP from competitors)* |
| **CSZ Secretariat Coordinator** | Takudzwa Gatsi (`takudzwa@csz.org.zw` / `+263778068942`) | 📞 **Official Contact** |

---

## 3. Master Progress Checklist (Hackathon Baseline + National Pilot Hardening)

- [x] **Nov 2026:** Applied to CSZ × HOT Recharge App Competition with working prototype & dossier.
- [x] **04 Dec 2026:** Selected into Round 1 cohort; sent professional confirmation reply to CSZ Secretariat.
- [x] **08 Dec 2026:** Registered `SuperAdmin` (`lupaob@africau.edu`) on `hot.co.zw/register` and `APIuser` (`lupaobrian98@gmail.com`) on `hot.co.zw/users`.
- [x] **08–09 Dec 2026:** Live-tested HOT V3 JWT login, 30-min `/identity/refresh`, 4 StockAccounts, 27 live products (`/products/0`), and 55 live Econet bundles.
- [x] **09 Dec 2026:** Completed all 9 Round 1 baseline features (`ProductID 100`, 4 StockAccounts, Econet/NetOne/Telecel, Bundles, 16-digit PINs, ZESA 20-digit tokens, TelOne, Nyaradzo, `SUCCESS`/`FAILED` Vault audit, `hot.co.zw/register` Sign-Up + rate limiting, Dynamic V3 Explorer, **11/11 MVVM ViewModels**, Android safe-areas/keyboard fixes, and permanent `/download.html` QR hub).
- [x] **10 Dec 2026:** Completed ISO/IEC 25010 + OWASP MASVS + RBZ/POTRAZ/ZIMRA National Pilot Research & 7-Point Surgical Codebase Audit (`#09`).
- [ ] **👉 IMMEDIATE NEXT STEP — Sprint 1 (`10–12 Dec 2026` — Backend National-Scale Hardening, `PILOT-02/03/04/07`):** Currency-aware ZiG (`10M`) / USD (`10k`) limits + exact `0% VAT` (`#2/#4` Utility) vs `15% VAT` (`#1/#3` Telecom), single-flight 30-min `/identity/refresh` mutex, catalog TTL cache, timeout auto-reconciliation, full ACID PostgreSQL write-through (`pg`), POTRAZ PII log masking, and `GET /api/v3/admin/reconciliation`.
- [ ] **Sprint 2 (`13–15 Dec 2026` — Mobile OWASP MASVS, API 24 `<2GB RAM` & Field UX, `PILOT-01/05/06`):** Android Keystore `expo-secure-store` session persistence, `expo-local-authentication` fingerprint unlock, `FlatList` memory virtualization, `expo-build-properties` (`minSdkVersion: 24`, R8/ProGuard shrinking, `allowBackup: false`), Outdoor Sunlight High-Contrast Vendor Mode, Offline `*180#` USSD / `SMS 180` Fallback, and Pre-Debit Confirmation Sheet.
- [ ] **Sprint 3 (`16–18 Dec 2026` — Stateful Cloud HTTPS + Managed Postgres & Signed R8 APK `v4`, `PEND-02`):** Push commits when `github.com` is reachable on general mobile data, deploy stateful `server/` container (`render.yaml`) + Managed PostgreSQL over HTTPS, build R8-shrunk `minSdkVersion: 24` `.apk`, and update `/download.html`.
- [ ] **Phase 3 (`19–29 Dec 2026` — Clean Android 7.0 `<2GB RAM` Benchmark & `\$1` Live `ProductID 100` Proof, `PEND-04`):** Measure cold-start (`<2.5s`) & RAM (`<180 MB`) on Android 7.0 (`API 24`, `<2GB RAM`), test Sunlight & `*180#` UX on physical phone, and run 1 real `\$0.50` `ProductID 100` live recharge verified in both Vault and `hot.co.zw` online reports.
- [ ] **Phase 4–5 (`30 Dec 2026 – 17 Jan 2027`, ahead of `18 Jan 2027` deadline):** Record 3-min hardware + architecture demo video, refresh EAS build link, run clean-phone dress rehearsal, and submit complete Round 1 package 24–72h early!
