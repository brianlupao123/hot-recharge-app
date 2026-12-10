# System Architecture & Technical Design

**Project:** HOT Recharge Next-Gen Mobile Application & API Gateway  
**Competition:** Computer Society of Zimbabwe (CSZ) × HOT Recharge App Hackathon (Round 1: 08 Dec 2026 – 18 Jan 2027)  
**Architect:** Brian Lupao (Africa University)  

---

## 1. High-Level MVVM & Gateway Architecture

```mermaid
flowchart TD
    subgraph ClientViews ["Presentation Views (React Native / Expo 55 — Android API 24+, iOS & Web)"]
        SCREENS["11 MVVM Screens (Dashboard, ZESA, Airtime, Utilities, DynamicCatalog, Vault, Wallet, Fleet, Analytics, Agent, Login)"]
        UI["Atomic UI Primitives (Container, Card, Badge, Button, Tabs, Input, KpiCard, PageHeader, KeyboardSafeScroll)"]
        NAV["AppNavigator (Safe-Area Bottom Tabs & Native Stack)"]
    end

    subgraph ViewModelLayer ["100% Uniform MVVM ViewModel & Context State Layer"]
        VMS["11 ViewModels (use{Dashboard,Airtime,Zesa,Utilities,DynamicCatalog,Vault,Wallet,Auth,MeterFleet,Analytics,Agent}ViewModel)"]
        CTX["Contexts (AuthContext, WalletContext — 4 Regulatory StockAccounts)"]
    end

    subgraph OfflineResilience ["Offline-First Resilience & Persistence Layer"]
        VAULT[("Encrypted Local Vault (@hot_recharge_offline_vault — Tokens, PINs & Status)")]
        OUTBOX[("Store-and-Forward Outbox (@hot_recharge_offline_outbox)")]
        STOCKCACHE[("StockAccounts Cache (@hot_recharge_stock_accounts)")]
    end

    subgraph GatewayLayer ["Security & Ingress API Gateway (Node.js / Express / WebSockets)"]
        WAF["OWASP Headers, Bot User-Agent Guard & Per-Endpoint Rate Limiters"]
        AUTH["PBKDF2-SHA256 Auth & HMAC Session Validator (/api/auth/*)"]
        IDEM["Idempotency & Atomic Ledger Engine (hot_recharge_ledger.json)"]
        ZIMRA["ZIMRA S.I. 127 Fiscal 15% VAT & Signature Service"]
    end

    subgraph AdapterLayer ["HOT Recharge V3 OpenAPI Adapter (hotRechargeV3.ts)"]
        JWT["30-Min Bearer Token & Auto /identity/refresh Lifecycle"]
        LIVE["Official HOT API V3 REST Client (https://ssl.hot.co.zw/api/v3/)"]
        SANDBOX["High-Resilience Sandbox Fallback Driver"]
    end

    subgraph ExternalProviders ["HOT Recharge V3 Ecosystem & Regulatory Wallets"]
        STOCK4["4 StockAccounts (#1 ZiG, #2 ZiG Utility, #3 USD, #4 USD Utility)"]
        MNO["Airtime, Bundles & PINs (Product #100, Econet, NetOne, Telecel)"]
        UTIL["Utilities & Policies (ZETDC #41/#24, TelOne #30/#31/#40, Nyaradzo #15)"]
    end

    SCREENS --> UI
    SCREENS --> NAV
    SCREENS <--> VMS
    VMS <--> CTX
    VMS <--> VAULT
    VMS <--> OUTBOX
    CTX <--> STOCKCACHE

    VMS <== "HTTPS REST / WSS" ==> WAF
    WAF --> AUTH
    WAF --> IDEM
    IDEM --> ZIMRA
    IDEM --> JWT
    JWT --> LIVE
    JWT --> SANDBOX

    LIVE --> STOCK4
    LIVE --> MNO
    LIVE --> UTIL
```

---

## 2. 30-Minute Bearer + Refresh Token Lifecycle

Per the official HOT Recharge V3 specification (`refreshing_token.md`), API JWTs expire every **30 minutes**. `HotRechargeV3Adapter` manages token continuity automatically without dropping in-flight customer requests:

1. **Initial Authentication:** `POST /identity/login` with `{ AccessCode, Password }` returns `{ token, refreshToken }`.
2. **JWT Expiry Decoding:** `parseJwtExpiryMs(token)` decodes the JWT `exp` claim (defaulting to a `30 * 60 * 1000` ms TTL if opaque) and applies a 60-second safety buffer.
3. **Proactive & Reactive Refresh:** When `Date.now() + 60000 >= tokenExpiresAt` or any V3 request returns `HTTP 401`, `refreshAccessToken()` invokes `POST /identity/refresh` with `{ token, refreshToken }`.
4. **Graceful Re-Login Fallback:** Only if the refresh token itself is rejected (`400`/`401`) does the adapter fall back to `POST /identity/login`.

---

## 3. Two-Stage "Reserved Recharge" Sequence (`MakeReservation`)

The adapter implements the exact HOT Recharge V3 OpenAPI endpoints (`/products/recharge` and `/products/recharge/complete`) to prevent double-billing during mobile money USSD delays:

```mermaid
sequenceDiagram
    autonumber
    actor User as Customer / Mobile App
    participant App as Mobile Client (MVVM)
    participant GW as Node.js API Gateway
    participant Hot as HOT Recharge V3 API
    participant Eco as EcoCash / OneMoney Rail

    User->>App: Enters Meter 04192837461 & $20 USD
    App->>GW: GET /api/v3/customer/41/04192837461
    GW->>Hot: GET /query/customer/41/04192837461
    Hot-->>GW: Return { details: { AccountName, CurrentBalance, Currency } }
    GW-->>App: Display Verified Customer Card

    User->>App: Confirms Payment
    App->>GW: POST /api/v3/recharge/reserve
    GW->>Hot: POST /products/recharge (RechargeOptions: MakeReservation=true)
    Hot-->>GW: Status RESERVED (30-minute hold)
    GW-->>App: Display "Awaiting Payment Settlement..."

    GW->>Eco: Push USSD Prompt to Handset
    User->>Eco: Approves Mobile Money Prompt
    Eco-->>GW: Webhook Settlement Confirmed

    GW->>Hot: POST /products/recharge/complete (OriginalReference, Confirmed: true)
    Hot-->>GW: { successful: true, rechargeData: { Token, Units } }
    GW-->>App: Return 20-Digit ZESA Token & Receipt
    App->>App: Persist Token & Status to @hot_recharge_offline_vault
```

---

## 4. Four Regulatory StockAccounts (Wallets)

To comply with Zimbabwean IMTT and ZIMRA VAT rules, balances are segregated across 4 StockAccounts queried via `GET /account/balance/{AccountTypeId}`:

| `AccountTypeId` | StockAccount Name | Currency | Regulatory & Tax Rule | Funded Products |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **ZiG** | `ZiG` | Standard 15% VAT wallet | Universal ZWG Airtime (`200`), Econet/NetOne/Telecel ZWG (`7`/`8`/`6`), Econet ZWG Data (`16`), TelOne ZWG (`30`/`31`/`32`/`33`) |
| **2** | **ZiG Utility** | `ZiG` | 0% VAT / IMTT utility rules | ZETDC ZWG Prepaid (`24`), Nyaradzo Funeral Policy ZWG (`15`) |
| **3** | **USD** | `USD` | Standard 15% VAT wallet | Universal USD Pinless (`100`), Econet/NetOne/Telecel USD (`101`/`102`/`103`), Bundles (`111`/`47`), NetOne PIN/Bundles (`35`), TelOne USD (`40`) |
| **4** | **USD Utility** | `USD` | 0% VAT / IMTT utility rules | ZETDC USD Prepaid (`41`), Nyaradzo Funeral Policy USD (`42`) |

---

## 5. Security, Rate Limiting & Offline Resilience

### 5.1 Idempotency & Deterministic Agent References
* Every direct recharge generates a unique reference (`APP-<Timestamp>-<Random4>`) and reservations use `RES-<Timestamp>-<Random4>`.
* `POST /api/v3/recharge` checks `Database.getTransactionByReference(agentReference)` before calling the upstream carrier, returning the cached result (`idempotent: true`) if a retry occurs.
* Both `SUCCESS` and `FAILED` transactions are persisted to the atomic ledger (`hot_recharge_ledger.json`) and can be re-queried via `GET /api/v3/transactions/:reference` $\rightarrow$ `GET /query/transaction/{AgentReference}`.

### 5.2 Per-Endpoint Sliding-Window Rate Limiting & Bot Guard
Implemented in `server/src/server.ts`:
* `/api/auth/register`: **8 requests/min per IP** + automated scanner User-Agent block (`sqlmap`, `nikto`, `masscan`, empty UA)
* `/api/auth/login`: **15 requests/min per IP**
* `/api/v3/recharge`: **45 requests/min per IP**
* Global API fallback: **120 requests/min per IP**
* Strict OWASP headers (`nosniff`, `DENY`, `1; mode=block`, `Strict-Transport-Security`) and PBKDF2-SHA256 (10,000 iterations, per-user random salt) PIN hashing.

### 5.3 Low-Memory Android API 24 (`<2GB RAM`) Optimization
* Built on **Expo SDK 55 / React Native 0.83** (Hermes bytecode engine, baseline `minSdkVersion: 24`).
* Minimal native permission footprint (`INTERNET`, `ACCESS_NETWORK_STATE`, `VIBRATE`), OLED dark palette (`#07090E` / `#0F1420`) + high-contrast outdoor vendor daylight mode, `FlatList` memory virtualization, R8/ProGuard code & resource shrinking (`expo-build-properties`), and `allowBackup: false`.

---

## 6. National Commercial Pilot Hardening Architecture (ISO/IEC 25010 + OWASP MASVS v2 + Zimbabwe Regulators)

To support national commercial piloting across millions of Zimbabwean subscribers and tens of thousands of street/retail agents, the system enforces seven production-grade architectural invariants (`PILOT-01`..`PILOT-07`):

1. **Single-Flight 30-Minute JWT Refresh Mutex (`PILOT-03`):** Coalesces concurrent requests arriving at token expiry (`30:00`) behind a single in-flight `Promise<string>` lock so only one `POST /identity/refresh` request hits `ssl.hot.co.zw`, eliminating refresh-token invalidation stampedes during month-end ZETDC spikes.
2. **Horizontally Scalable ACID PostgreSQL + Atomic Local Fallback (`PILOT-04`):** `DatabaseService` writes through to Managed PostgreSQL (`DATABASE_URL` via `render.yaml`) with `UNIQUE(agent_reference)` constraints and indexed user/timestamp queries while preserving zero-config atomic JSON fallback for offline judging.
3. **Dual-Currency Ceilings & Statutory Tax Segregation (`PILOT-02`):** Validates `USD` (`<= \$10,000`) and `ZiG` (`<= 10,000,000 ZiG`) against live HOT V3 `MinimumRecharge`/`MaxRecharge` metadata, applying `0% VAT` on Utility StockAccounts (`#2` ZiG Utility & `#4` USD Utility for ZETDC `41/24` and Nyaradzo `15/42`) and `15% VAT` on Telecom StockAccounts (`#1` & `#3`).
4. **OWASP MASVS-STORAGE & Hardware Biometrics (`PILOT-01`):** Stores native session credentials in Android Keystore (`expo-secure-store`) with `android:allowBackup="false"`, `crypto.timingSafeEqual` (100k PBKDF2-SHA256 iterations), hardware fingerprint unlock (`expo-local-authentication`), and complete cache wipe on Sign-Out.
5. **Zimbabwe Field Continuity (`PILOT-06`):** Combines an Outdoor Sunlight High-Contrast Vendor Theme (`>= 7:1` WCAG AAA contrast for `250-nit` budget LCDs), a Pre-Debit Confirmation Sheet (showing `/query/customer` verified name & target StockAccount), and a 1-tap **`*180#` USSD / `SMS 180`** GSM fallback when mobile data drops completely.
6. **Regulatory & Financial Observability (`PILOT-07`):** Enforces **POTRAZ Cyber and Data Protection Act [Chapter 12:07]** PII masking in logs (`078****134`), `X-Correlation-Id` tracing, and `GET /api/v3/admin/reconciliation` comparing gateway ledger totals against live `GET /account/balance/0` StockAccount balances (supporting **RBZ NPS S.I. 80 of 2020** auditability).
