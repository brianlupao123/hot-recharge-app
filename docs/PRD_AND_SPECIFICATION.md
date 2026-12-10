# Product Requirements Document (PRD) & Technical Specification

**Project Name:** HOT Recharge Next-Generation Cross-Platform Application & Gateway  
**Competition:** Computer Society of Zimbabwe (CSZ) × HOT Recharge App Hackathon (Round 1: 08 Dec 2026 – 18 Jan 2027)  
**Sponsor:** HOT Recharge  
**Lead Architect & Author:** Brian Lupao (Africa University)  
**Target Platforms:** Android (API 24+ / Android 7.0 `<2GB RAM`), iOS, and Web PWA (React Native 0.83 + Expo 55)  
**API Specification:** Official HOT Recharge V3 OpenAPI (`https://ssl.hot.co.zw/api/v3/`)  

---

## 1. Executive Summary

Electronic recharge applications in Zimbabwe operate across demanding conditions: intermittent cellular connectivity, power load-shedding, low-memory smartphones (`<2GB RAM`), and segregated regulatory settlement rules across **USD** and **Zimbabwe Gold (ZiG)** (including 0% VAT / IMTT utility rules).

This platform delivers an MVVM-architected, offline-resilient mobile and web system integrating the **HOT Recharge V3 API**:
1. **Four Regulatory StockAccounts:** Segregated balances across `#1 ZiG`, `#2 ZiG Utility`, `#3 USD`, and `#4 USD Utility` (`GET /account/balance/{AccountTypeId}`).
2. **30-Minute Bearer + Refresh Token Continuity:** Automated JWT expiry tracking and seamless token renewal via `POST /identity/refresh`.
3. **Universal & MNO Airtime, Dynamic Bundles, and 16-Digit PINs:** Recommended **ProductID 100** (USD Pinless), **110** (ZiG Pinless), Econet (`101/7/111/16`), NetOne (`102/35` PIN EVD), and Telecel (`103/6`) with dynamic package lookups (`GET /query/stock/{ProductId}`).
4. **Utilities & Account Payments:** ZETDC Prepaid Electricity (`41` USD / `24` ZiG), **TelOne** Fixed/Broadband/LTE (`30/31/40`), and **Nyaradzo Funeral Services** policy payments (`15`) with live account verification (`GET /query/customer/{ProductId}/{AccountNumber}`) and `NotifyNumber` SMS delivery.
5. **Transactions, Tokens & PINs Vault:** Local persistence of **20-digit ZESA tokens** and **16-digit recharge PINs**, tracking both **`SUCCESS` and `FAILED`** outcomes with live status re-checks (`GET /query/transaction/{AgentReference}`).

---

## 2. Functional Requirements

### 2.1 Authentication, Onboarding & Security
* **FR-1.1 Registration Parity (`hot.co.zw/register`):** Supports Account Type selection (`Individuals`, `Retail`, `Corporates`, `API Users`), Account Name, National ID, Mobile Number, Email, Referred By, 4-digit PIN confirmation, anti-bot verification, and Terms acceptance.
* **FR-1.2 Strict Credential Validation:** Custom registered accounts strictly enforce their registered PIN (rejecting fallback/default credentials) and hash PINs on the server using PBKDF2-SHA256 (10,000 iterations + random salt).
* **FR-1.3 Per-Endpoint Rate Limiting & Bot Guard:** Enforces sliding-window IP limits (`register`: 8/min, `login`: 15/min, `recharge`: 45/min, `global`: 120/min) and blocks automated scanner User-Agents.

### 2.2 Four StockAccounts & Treasury
* **FR-2.1 Multi-Wallet Visibility:** Displays live balances and tax/regulatory rules for StockAccounts `1` (`ZiG`), `2` (`ZiG Utility`), `3` (`USD`), and `4` (`USD Utility`).
* **FR-2.2 Segregated Deduction:** Utility recharges (ZETDC, Nyaradzo) debit Utility StockAccounts (`2` / `4`), while airtime, bundles, PIN vouchers, and TelOne debit standard StockAccounts (`1` / `3`).

### 2.3 Telecoms: Airtime, Bundles & PIN Vouchers
* **FR-3.1 Universal Pinless (`ProductID 100` & `110`):** Direct pinless airtime top-ups across Zimbabwean networks.
* **FR-3.2 Carrier Auto-Detection:** Recognizes `077/078` (Econet), `071` (NetOne), and `073` (Telecel).
* **FR-3.3 Dynamic Stock & PIN Vouchers:** Queries `/query/stock/{ProductId}` to render data bundles (`111`/`16`) and 16-digit scratch-card PIN denominations (`35`).

### 2.4 ZETDC, TelOne & Nyaradzo Payments
* **FR-4.1 Customer & Meter Verification:** Validates ZETDC 11-digit meters, TelOne landlines/accounts, and Nyaradzo policy numbers prior to payment.
* **FR-4.2 Stepped Lifeline Tariff Estimator:** Calculates estimated kWh across ZETDC Tier 1/2/3 slabs.
* **FR-4.3 Two-Stage Reserved Recharge:** Supports `MakeReservation` (`POST /products/recharge`) and settlement/cancellation (`POST /products/recharge/complete`).

### 2.5 Transactions, Tokens & PINs Vault
* **FR-5.1 Offline Token & PIN Access:** Stores 20-digit ZETDC tokens and 16-digit voucher PINs locally for zero-connectivity access.
* **FR-5.2 Success & Failure Auditing:** Filters history by `All`, `Tokens & PINs`, `Success`, and `Failed`, with 1-tap `Check Status` querying `/query/transaction/{AgentReference}`.

---

## 3. Non-Functional Requirements, ISO/IEC 25010 SLAs & Zimbabwe Regulatory Compliance

### 3.1 Hardware & Performance SLAs (`Android API 24 / Android 7.0`, `<2GB RAM`, Slow CPU)
* **NFR-1.1 Minimum OS & Architecture:** Android 7.0 Nougat (`minSdkVersion: 24`) via React Native 0.83 / Expo 55 New Architecture + Hermes bytecode engine, with direct cross-compilation to iOS (Swift/Objective-C) and Web PWA.
* **NFR-1.2 Binary & Memory Footprint:** R8/ProGuard minified release `.apk` target `<35 MB` (saving rural mobile data); runtime PSS memory ceiling `<180 MB` using virtualized `FlatList` rendering; cold-start to interactive `<2.5 seconds`.
* **NFR-1.3 Maintainability:** 100% uniform **MVVM** separation (`11` screens paired 1:1 with `11` ViewModels in `mobile/src/viewmodels/`), `0` TypeScript errors, and automated backend test suite.

### 3.2 Concurrency, Scalability & Fault Tolerance
* **NFR-2.1 Single-Flight Token Rotation:** Coalesces concurrent upstream requests during 30-minute JWT expiry into a single `POST /identity/refresh` call.
* **NFR-2.2 Dual-Mode ACID Persistence:** Horizontally scalable PostgreSQL ledger (`UNIQUE(agent_reference)`) for cloud production (`render.yaml`) with zero-dependency atomic JSON fallback for offline evaluation.
* **NFR-2.3 Dual-Currency & Timeout Safety:** Supports `USD` (`\$0.10 – \$10,000`) and `ZiG` (`5 – 10,000,000 ZiG`) per live V3 product metadata, auto-reconciling upstream utility timeouts via `GET /query/transaction/{AgentReference}`.

### 3.3 OWASP MASVS Security & Zimbabwe Regulatory Alignment
* **NFR-3.1 OWASP MASVS-STORAGE & AUTH:** Hardware-backed Android Keystore session storage (`expo-secure-store`), `android:allowBackup="false"`, hardware biometric unlock (`expo-local-authentication`), 100k-iteration PBKDF2-SHA256 with `crypto.timingSafeEqual`, and per-endpoint rate limiting + WAF bot guard.
* **NFR-3.2 RBZ, POTRAZ & ZIMRA Compliance:**
  * **RBZ NPS & S.I. 80 of 2020:** Real-time audit logging and `GET /api/v3/admin/reconciliation` comparing gateway ledger totals to live `GET /account/balance/0` StockAccounts.
  * **POTRAZ Cyber and Data Protection Act [Chapter 12:07]:** Explicit onboarding consent, PII masking (`078****134`) in operational logs, and complete local session/cache wipe on Sign-Out.
  * **ZIMRA Statutory Tax Rules:** Enforces `0% VAT` and segregated IMTT rules on Utility StockAccounts (`#2` ZiG Utility & `#4` USD Utility for ZETDC `41/24` & Nyaradzo `15/42`) vs standard `15% VAT` on Telecom StockAccounts (`#1` & `#3`).

### 3.4 Contextual Zimbabwean Field UX & Accessibility
* **NFR-4.1 Outdoor Sunlight Readability:** High-Contrast Daylight Vendor Mode (`>= 7:1` WCAG AAA contrast) for street agents operating under direct sunlight on `250-nit` budget LCD handsets.
* **NFR-4.2 Zero-Data GSM Continuity:** Live offline state detection with 1-tap launcher for HOT Recharge's national **`*180#` USSD / `SMS 180`** shortcodes alongside the Offline Token & PIN Vault.
* **NFR-4.3 Pre-Debit Trust & Ergonomics:** Pre-debit confirmation sheet showing verified `/query/customer` holder name and debited StockAccount, `>= 48dp` touch targets, screen-reader labels, and dynamic Android safe-area + soft-keyboard scroll clearance.
