# HOT Recharge App Hackathon — Round 1 Submission & Pilot Pack

- **Workspace:** `C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app`
- **Repository:** `https://github.com/brianlupao123/hot-recharge-app`
- **Release reviewed on 19 December 2026** — `main` at `f66e29e56652e4122ce48ee0f6670b0d052836c7`. The APK was built from `3bb1d15dff9f2f3e76b968b6b5477cfd8e8aded1`. Earlier CI and benchmark evidence retains its own revision below.
- **Round 1 Deadline:** `18 January 2027`

---

## 1. Verified Live URLs & Judge Artifacts

| Component | Target / Identifier | Verified State |
|---|---|---|
| **Render API Gateway** | `https://hot-recharge-v3-gateway.onrender.com` | Live HTTPS (`TLS` enabled) |
| Health Probe | `GET /api/health` | `200 OK` (`status: "HEALTHY"`) |
| Dependency Readiness | `GET /api/ready` | `200 OK` (`status: "READY"`, PostgreSQL `latencyMs: 1.85`) |
| Payment Rails Discovery | `GET /api/v3/payments/methods` | `200 OK` (`mode: "LIVE_HOT_V3"`, `Wallet` available, uncredentialed external rails honestly disabled) |
| **Vercel Web PWA** | `https://hot-recharge-zimbabwe.vercel.app/` | `200 OK` (`dpl_CRbZArK2LATrKYKZcLxCRrKU5krm`, bundle `index-9959ee4101d0dc8d55720e31792fe20b.js` baked with Render `HTTPS`/`WSS` endpoints, zero `localhost:5000`) |
| **Permanent Judge APK Hub** | `https://hot-recharge-zimbabwe.vercel.app/download.html` | `200 OK` (links directly to Checkpoint-4 EAS build below) |
| **Judge QR Image** | `https://hot-recharge-zimbabwe.vercel.app/apk-qr.png` | `200 OK` (`image/png`, `3,810` bytes) |
| **Signed Android Preview APK (EAS)** | Build ID `ea4a5180-5560-4723-a642-50dd7d72070a` | `FINISHED` · app `1.0.0` · remote Android build `4` · package `zw.co.hotrecharge.app` |
| EAS Build Status Page | [Open the 18 December build](https://expo.dev/accounts/lupao/projects/hot-recharge-app/builds/ea4a5180-5560-4723-a642-50dd7d72070a) | Artifact expires `2027-01-01T11:55:45.254Z` (13:55 Harare) |
| Judge installation link | [Open the permanent download hub](https://hot-recharge-zimbabwe.vercel.app/download.html) | Share the hub. Confirm the linked artifact still downloads and installs before judging. |

### Commit Lineage (Post-Checkpoint 3 through Release)
- **Pre-Checkpoint-4 `main` baseline:** `a645cd9f4f92801a2154da66533e0f769a1568d7`
- **Checkpoint 4 batches (`feat/antigravity-production-readiness`, fast-forward merged to `main`):**
  - `BATCH-8`: `e8aac2ea2b74c5fe1a5d9be880cb0263202d2e0d`
  - `BATCH-9`: `7b83404820060745bd6245b7c36f502c72195011`
  - `BATCH-10`: `764cbd91dfb5e5d68f8ba8ddf1f58c74ced76164`
  - `BATCH-11`: `39b1774aea411f49e7cc37dca45d78cfb951c273`
  - `BATCH-12`: `d73f8daad3f8e9e0bce1afa4bdf17dda6c73cebd`
  - Ledger 13 closure: `e00dca8a0f196df9d60da1bd900aa3a8118c6eb5`
- **APK version bump (`mobile/app.json` `versionCode: 5` & `ApkDownloadQrModal.tsx`):** `270c81694af60e3042892ca59b550e8838f69120`
- **CI per-test PostgreSQL isolation + Judge Hub APK update (`tempPostgres.ts` & `download.html`):** `056f41eef11b0ebd4a2ff4653758d6da68eb2736`

---

## 2. Verified CI, Quality Gate & PostgreSQL 16 Benchmark Evidence

### Continuous Integration (GitHub Actions on `056f41e`)
- **Server CI (`https://github.com/brianlupao123/hot-recharge-app/actions/runs/49765056603`):** `completed` / `success`
  - Passed TypeScript check, full server test suite (`76` tests against `postgres:16-alpine` service container with per-test isolated databases via `TEST_POSTGRES_URL`), production Docker image build, and Docker Compose validation.
- **Mobile CI (`https://github.com/brianlupao123/hot-recharge-app/actions/runs/49765056556`):** `completed` / `success`

### Local Verification & Scale Measurements
- **Full Gate (`.\scripts\verify-codex-gate.ps1` on `056f41e`):** `6/6` checks passed
  - Secret & baseline immutability: `PASS`
  - Server TypeScript (`npx tsc --noEmit`): `0` errors
  - Server test suite: `76/76` passed (`0` failed, `0` skipped)
  - Mobile TypeScript (`npx tsc --noEmit`): `0` errors
  - Mobile guard & behavioral suite: `26/26` passed (`0` failed, `0` skipped)
  - Judge QR Hub assets (`dist/download.html` & `dist/apk-qr.png`): verified intact
- **Local Concurrent `TEST_POSTGRES_URL` Reproduction (`--test-concurrency=4`):**
  - `76/76` tests passed across `5` suites in `80,844.3 ms` against isolated PG16; post-run inspection confirmed only `hot_ci_test` and `postgres` remained (zero leaked per-test databases).
- **Disaster Recovery & Migration Rollback Verification (`batch10` / `batch12`):**
  - Executed real `pg_dump` / `psql` restoration rehearsal and verified `.down.sql` rollbacks for migrations `003` and `004`.
- **Isolated PostgreSQL 16 Synthetic National-Scale Benchmark (`scaleBenchmark.ts`):**
  - **Tier 1 (`10k` users / `100k` transactions, `97.92 MB`)**
  - **Tier 2 (`100k` users / `1M` transactions, `870.19 MB`)**
  - **Tier 3 (`1,000,001` users / `10,000,002` transactions, `7,925.08 MB`):**
    - Auth lookup latency: `2.24 ms`
    - Single reference lookup: `1.83 ms`
    - Indexed pagination: `14.08 ms`
    - Full-history analytics aggregation: `410.03 ms`
    - The 24 workers completed 52.06 mixed HTTP operations per second across 120 simulated recharge requests and 120 history reads. The reported 0% error rate counts non-200 HTTP responses. See `server/tests/perf/scaleBenchmark.ts` lines 545–588 and 656–668.
    - Idempotency duplicate storm integrity: `$20 = $20` exact balance preservation

---

## 3. Critical Pre-Deadline Expiry & Operational Warnings (`Before 18 Jan 2027`)

> [!WARNING]
> **Warning 1 — Render Free PostgreSQL 30-Day Expiration (`~12 Jan 2027`):**
> Based on the reported 13 December 2026 creation date, the database would become inaccessible around **12 January 2027** if it stays on Free. [Render documents](https://render.com/docs/free) a 14-day upgrade window after expiry before deletion. Free PostgreSQL has no managed backups. Free web services can sleep after 15 minutes, interrupting the in-process recovery worker.
>
> **Action Required Between `05 Jan 2027` and `10 Jan 2027`:**
> 1. Protect existing records now. Verify an isolated restore and reconcile balances and pending orders before any cutover.
> 2. Confirm the actual expiry in Render. Upgrade before expiry or migrate a verified backup to a persistent database. Validate migrations `001` through `004`, certificate verification and recovery before switching traffic.
> 3. Re-verify `https://hot-recharge-v3-gateway.onrender.com/api/ready` returns `200 OK` (`database.ok === true`).
> 4. Warm up `/api/health` immediately before any live judge walkthrough.

> [!WARNING]
> **Warning 2 — Preview APK expires 1 January 2027**
> The EAS artifact for `ea4a5180-5560-4723-a642-50dd7d72070a` expires at `2027-01-01T11:55:45.254Z`, ahead of the 18 January deadline. The download hub remains online when its target expires.
>
> **Maintain continuous access through judging**
> 1. By 31 December, publish and test a replacement or an approved durable copy of the signed APK. If using expiring EAS artifacts, repeat on 10–14 January before the replacement expires. Confirm coverage through judging. Keep [EAS remote versioning](https://docs.expo.dev/build-reference/app-versions/). Verify the remote counter and increment it for each release. Local `versionCode: 5` did not advance the remote build beyond `4`.
> 2. For a new build, run `eas build -p android --profile preview` from `mobile`. Verify the resulting build number and expiry. Update `mobile/public/download.html`, the submission links and the configuration guide together.
> 3. Rebuild `mobile/dist` **explicitly passing Render production environment variables** (`EXPO_PUBLIC_API_URL=https://hot-recharge-v3-gateway.onrender.com`, `EXPO_PUBLIC_WS_URL=wss://hot-recharge-v3-gateway.onrender.com`, `EXPO_PUBLIC_APP_ENV=production`) — never pass `-WithWebBuild` to `verify-codex-gate.ps1` blindly, because `mobile/.env` contains `http://localhost:5000/api/v3`.
> 4. Deploy `mobile/dist` cleanly to Vercel project `hot-recharge-zimbabwe` and verify `https://hot-recharge-zimbabwe.vercel.app/download.html` returns `200 OK`.

---

## 4. Physical Android API 24 (`<2 GB` RAM) Device Checklist

Complete these checks on a physical clean Android phone (`Android 7.0 / API 24` or constrained `<2 GB` RAM device) prior to submission:

- [ ] **QR Install Flow:** Scan QR code / open `https://hot-recharge-zimbabwe.vercel.app/download.html`, install APK cleanly (`package: zw.co.hotrecharge.app`) on the physical device without ADB hacks.
- [ ] **Cold Start & Responsiveness:** Launch from cold state on slow CPU / `<2 GB` RAM; verify zero OOM crashes or UI freezes.
- [ ] **Sign Up & Sign In Ergonomics (`hot.co.zw/register` format):** Verify keyboard avoidance never hides inputs or submit buttons; verify CAPTCHA / Terms checkbox / bot-rejection behavior end-to-end against Render gateway.
- [ ] **Theme Contrast Modes:** Test both **Dark mode** and **Sunlight (high-contrast outdoor) mode** across Recharge, Utility, Agent POS, and History screens.
- [ ] **Four Regulatory `StockAccount`s:** Verify live/authenticated balances load distinctly for `ZiG`, `USD`, `ZiG Utility`, and `USD Utility`.
- [ ] **Dynamic Products & Meter Verification:** Confirm dynamically fetched products (ProductID `100`, Econet, NetOne, Telecel, TelOne, ZESA/ZETDC, Nyaradzo) load cleanly and target/currency edits invalidate stale ZETDC meter confirmations.
- [ ] **Token & PIN Vault + Shared-Device Isolation:** Confirm ZESA 20-digit token (`5x4` grouping) / PIN voucher storage binds strictly per authenticated account, clears/isolates across Sign Out -> Sign In as another user -> Guest Preview, and degrades gracefully if device storage fails.
- [ ] **Degraded GSM / 3G Network Behavior:** Toggle airplane/poor connectivity mid-checkout; confirm pending `agentReference` stability, zero duplicate debit on retry (`HTTP 409` idempotent reconciliation), and explicit `SERVER_VERIFIED` vs `LOCAL_CACHE` transaction status badges.

---

## 5. Controlled Live ProductID `100` Pilot SOP (Smallest USD Pinless Airtime)

**Hold the live proof.** On 19 December, isolated JSON and PostgreSQL tests at `f66e29e` reproduced a wallet debit without an order after a simulated order-write failure. Recovery found no work. Both that retry and a separate retry after a purchase pause returned HTTP 409. Require atomic debit and order creation, tested recovery, safe same-reference retries, a verified restore and verified database TLS before proceeding. Use synthetic tests in the meantime.

The same review simulated a deposit callback interrupted after receipt but before credit. The retry returned HTTP 200 as a duplicate while the balance stayed unchanged. Keep external collections disabled until replay completes the missing credit exactly once.

After the Wallet checks pass, obtain explicit authorization for one allowlisted operator and one owned recipient. The live-proof checklist in Document 15 remains on hold until then.

1. **Pre-Flight Check:**
   - Query `GET https://hot-recharge-v3-gateway.onrender.com/api/ready` -> confirm `200 OK` and `database.ok === true`.
   - Check `GET /api/v3/payments/methods`. A listed Wallet does not establish funding or live carrier connectivity. Keep external methods unavailable until their collection and settlement paths pass provider integration tests.
2. **Minimum Float & Recipient:**
   - Verify the local USD wallet and upstream HOT USD float separately. The operator balance view shows upstream stock. Checkout also checks the local wallet. Confirm the funding policy and record both opening balances.
   - Select **ProductID `100` (`USD Pinless Airtime`)** for an owned test MSISDN at the minimum allowed denomination (e.g., `$0.50` / minimum catalog bound).
3. **Execution & Settlement Verification:**
   - Capture the client `agentReference` before tapping Pay.
   - Submit once and confirm `Wallet` settlement, exact `USD` StockAccount debit delta, and refreshed transaction history row marked `SERVER_VERIFIED`.
   - Re-verify the transaction ID/reference via `https://www.hot.co.zw/users` casual reporting and (if authorized under `RECONCILIATION_USER_IDS`) the server reconciliation summary (`/api/v3/admin/reconciliation`).
   - Never modify or expose `server/.env`.

---

## 6. Honest Readiness Assessment

| Stage | Status | Notes & Dependencies |
|---|---|---|
| **Round 1 Competition Demo** | **Use preview only** | Verify the APK on a physical device and check link availability through judging. |
| **Controlled Sandbox Testing** | **Ready for further tests** | Use isolated data and simulated providers. Add the failure cases in Section 5 to the regression suite. |
| **Limited Real-Money Pilot (Wallet / Operator Float)** | **On hold** | Resolve the debit, recovery and retry failures in Section 5 before any live purchase. |
| **Public Production Launch (External Payment Rails)** | **Blocked** | Implement actual collection requests, durable callback processing and reconciliation. Verify provider agreements, fiscal requirements, device behavior and persistent hosting. |
| **National-Scale Deployment (`1M+` Accounts)** | **Architecture & DB Benchmarked; Infra Pending** | Scoped PostgreSQL 16 queries benchmarked up to `1,000,001` accounts / `10,000,002` rows (`0%` concurrent error rate); production deployment still requires managed HA PostgreSQL, horizontal stateless compute behind TLS load balancing, external payment-rail contracts, and monitoring/alerting. |

---

## 7. Copy-Pasteable Codex Verification Handback Prompt

```text
Resume review and final verification in C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app on branch `main`.

Strict rules:
- Never read, print, modify, or stage `server/.env`.
- Never modify `render.yaml`, `Competition-Tracking-Hub/00` through `12`, or `docs/ROUND_1_EXECUTION_REGISTER.md`.
- Never pass `-WithWebBuild` to `verify-codex-gate.ps1` without overriding `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_WS_URL` to `https://hot-recharge-v3-gateway.onrender.com` / `wss://hot-recharge-v3-gateway.onrender.com`.

Tasks:
1. Inspect `git status -sb` and `git log -n 5 --oneline`.
2. Read `Competition-Tracking-Hub/13_ANTIGRAVITY_PRODUCTION_READINESS_LEDGER.md` and `Competition-Tracking-Hub/14_ROUND_1_SUBMISSION_AND_PILOT_PACK.md`.
3. Inspect `server/tests/helpers/tempPostgres.ts` to confirm per-test database isolation under `TEST_POSTGRES_URL`.
4. Run `powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1` (without `-WithWebBuild`).
5. Check live endpoints without mutating production data:
   - `GET https://hot-recharge-v3-gateway.onrender.com/api/health`
   - `GET https://hot-recharge-v3-gateway.onrender.com/api/ready`
   - `GET https://hot-recharge-zimbabwe.vercel.app/download.html`
6. Confirm continuous APK access before 1 Jan 2027 and through judging, PostgreSQL continuity before approximately 12 Jan, physical Android API 24 results and closure of the Section 5 hold. Do not initiate a live recharge during the review.
```
