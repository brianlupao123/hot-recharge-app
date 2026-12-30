# HOT Recharge Zimbabwe: System Document (as built)

**Written:** 25 December 2026, updated 29 December 2026 for unified handover.
**Branch state:** `feat/antigravity-unified-handover` on top of `origin/main` (`bd85dbe`, PRs #1–#4), consolidating the narrow-phone PIN-stacking fix, Codex Checkpoint 19 isolated Vercel preview + explicit routing, server pool-wakeup & `disabledAt` enforcement, and the 401 session-ended notice.
**How to read this document:** every claim carries a status.

| Mark | Meaning |
| :--- | :--- |
| **Verified** | Checked in this repository or in a running browser during the handover pass, with the method named. |
| **Per docs** | Stated by the repository's own README, architecture notes or CI files. Not re-checked against source in this pass. |
| **Not verified** | Believed true, never checked in this pass. |
| **Not built** | Does not exist today. |

Older documents in `docs/` were written during the competition build. Where they disagree with this file, this file wins. Section 11 lists what is out of date in them.

---

## 1. Summary in plain words

HOT Recharge is a phone and web app for Zimbabwe. A person can buy ZESA electricity tokens, airtime and data bundles, and pay TelOne and Nyaradzo. Their tokens, PINs and receipts are kept on the phone so they still work without data. A gateway service sits between the app and the HOT Recharge provider.

**Where it stands today**

- The app and the public web build work and pass their automated checks. **Verified**
- **Real-money purchases are locked by default in reviewed `main` (`HOT_PILOT_ENABLED=false`)**, allowing only an approved, prefunded wallet pilot. **Verified in source** (`server/src/modules/recharges/pilot.ts`). **Live caveat (`29 Dec 2026`):** the currently deployed Render service (`hot-recharge-v3-gateway.onrender.com`) still runs an older pre-Checkpoint-7 build (`L-18 FAIL` in `LIVE_UAT_AND_RELEASE_GATES.md`) and must be redeployed from reviewed `main` and pass `verify-locked-gateway.cjs` before any frontend promotion.
- The app has not been tested on a physical phone in this pass, and no iOS build exists. **Not verified / Not built**
- Read-only live probes checked Render `/api/health`, `/api/ready`, and `/api/v3/payments/methods` (zero purchases). Live provider settlement was **not verified**.

---

## 2. What is in the repository

| Part | Where | Status |
| :--- | :--- | :--- |
| Mobile and web app | `mobile/` (Expo 55, React Native 0.83, React 19.2, TypeScript 5.9) | **Verified** (`package.json`) |
| Gateway service | `server/` (Node.js and TypeScript, PostgreSQL 16 + JSON fallback, append-only double-entry journal, `disabledAt` account checks, `HOT_PILOT_ENABLED` lock) | **Verified** (source audited 29 Dec 2026; live Render deploy stale per `L-18`) |
| Continuous integration | `.github/workflows/mobile-ci.yml`, `server-ci.yml` and capacity workflows | **Verified** (files read) |
| Web hosting config | `mobile/vercel.json` | **Verified** (file read) |
| Gateway hosting config | `render.yaml`: service `hot-recharge-v3-gateway`, free plan, manual deploys, PostgreSQL database | **Verified** (file read) |
| Documents | `docs/`, plus the competition tracking folder | Mixed. See section 11. |

**Where it runs (checked 29 December 2026).** The web app is served from Vercel (project `hot-recharge-zimbabwe`). The gateway runs on Render (`hot-recharge-v3-gateway.onrender.com`): `/api/health` and `/api/ready` both returned 200 with a Render response header and no Fly.io header, and `/api/ready` reported PostgreSQL working. **Verified** (live requests). The owner recalled Fly.io for the backend and Render for the web app. Nothing in the repository, the documents or the live responses mentions Fly.io. See decision D-06.

---

## 3. Architecture of the app

### 3.1 Layers (MVVM)

```
Screen (what you see)  ->  ViewModel (what it does)  ->  Repository / Service  ->  Gateway
       screens/              viewmodels/                  data/, domain/
```

- **15 screens** in `mobile/src/screens/`. **20 view-model and hook files** in `mobile/src/viewmodels/`. **19 UI components** in `mobile/src/components/ui/`. **Verified** (file counts).
- An automated guard test fails the build if a screen (other than the public landing page) does not use its view model, or if a screen talks to the network or storage directly. **Verified** (`mvvmArchitectureGuard`).
- Business wording lives in one place, `mobile/src/copy/plainWords.ts`. The offline manual text lives in `mobile/src/copy/manualContent.ts`. **Verified**

### 3.2 Screens

| Screen | Purpose |
| :--- | :--- |
| Landing | Public page: what the app does, sign in, create account, APK QR code |
| Login | Sign in, and a three-step create-account flow with a review step |
| Dashboard (Home) | Wallet balance, role quick actions, services, recent purchases |
| ZESA | Check a meter, estimate units, buy a token |
| Airtime | Airtime, data bundles and PIN vouchers |
| Vault | Saved tokens, PINs and receipts, with a status summary |
| More | Menu for everything else |
| Wallet | Four balances and top-ups |
| TelOne and Nyaradzo | Pay a TelOne account or a funeral policy |
| Multi-meter fleet | Buy for several meters at once |
| Reports | Spending summary, signed receipts, read-only CSV export |
| Reseller POS | Float and commission |
| All products | Browse every provider product |
| User manual | Offline guides and plain-words glossary |
| Settings | Appearance, account details, install QR code, sign out |

### 3.3 Navigation and web addresses

- Phones show five bottom tabs: Home, ZESA, Airtime, Vault, More. **Verified**
- On the web at 1024 px wide and above, a fixed 248 px sidebar lists every destination, with Sign out at the bottom. **Verified** (browser, 1280 px)
- Sign out asks for confirmation. **Verified**
- Each page has its own web address (for example `/home`, `/zesa`, `/vault`, `/reports`), so refresh keeps you on the page and the browser Back button works. **Verified** (see section 8 for how). The map is in `mobile/src/navigation/linkingConfig.ts`.
- A signed-out visitor who opens an app address is shown the public page. A signed-in user who opens the public address goes to Home. **Verified** (see section 8).
- A web address grants nothing. The gateway decides what an account may do. **Per docs**

### 3.4 Offline behaviour

- The app keeps tokens, PINs and receipts in an on-device vault, and queues orders in an outbox when there is no connection. **Per docs**, with the screens that show it **Verified**: a banner explains the offline state and how many orders are waiting.
- Every payment result explains "What happens next". Results where money may already have moved say "Do not pay again". **Verified** (`phase4UiGuard`).

### 3.5 Payment outcomes

The classifier has **10 outcome kinds**: Draft, Paused, Queued or uncertain, Awaiting provider, Reserved, Delivered, Fulfilment pending, Declined, Refund pending, Refunded. Each has a plain-words next step and a tone. **Verified** (`purchaseOutcome.ts`, `plainWords.ts`).

A purchase is two stages: the order is reserved, then completed after the payment is confirmed. **Per docs** (`ARCHITECTURE.md`). The mobile client calls `/recharge/reserve` and `completeRecharge`. **Verified** (client code).

### 3.6 Wallets and tax

Four separate balances: USD, USD Utility, ZiG and ZiG Utility. The Utility balances show 0% VAT and standard balances show 15% VAT. **Verified** (labels in the app). Which products draw on which balance is **Per docs** (`ARCHITECTURE.md`).

---

## 4. Design system

- **Colour.** Accent blue for links, focus and selected states. Crimson only for the logotype and one primary button per screen. Danger has its own tokens. **Verified** (guard test blocks crimson text outside the logotype).
- **Themes.** Dark, Sunlight (bright, for outdoor use) and Match device. **Verified**
- **Contrast.** Text and button pairs meet 4.5:1 in both themes. Primary button label on crimson is 5.88:1. Badge minimums are 8.65:1 (Dark) and 6.73:1 (Sunlight). **Verified** (computed by `phase1ColourAndTypeGuard`).
- **Type.** Nothing below 14 px. Touch targets are at least 48 dp. **Verified** (guards).
- **Icons.** One stroke icon set. No emoji anywhere in the interface. **Verified** (guard).
- **Colours live in `theme/` only.** A guard fails on raw hex or rgba values elsewhere. **Verified**
- **Words.** No developer jargon or personal details in the screens. Technical detail sits behind "?" help buttons. **Verified** (guards).

Ideas taken from the separate Orac-IOS project (read-only reference): reports as cards and tables, compact navigation on an 8 px grid, layouts that must not overlap at phone and tablet widths, rules enforced by the server and never only in the interface, and a document set with a manual, roles, deployment checklist and acceptance plan. `ORAC_IOS_REVIEW_AND_LEARNINGS.md` lists exactly what was read, what was taken and what was not.

---

## 5. Public web

| Item | Status |
| :--- | :--- |
| Hosting config: single-page fallback, security headers, long cache for hashed files | **Verified** in the repository (`vercel.json`, guard test). **Not in effect on the live site** (see the last row). |
| Page template with title, description, theme colour and a no-JavaScript message | **Verified** (`public/index.html`) |
| Web app manifest | Present. **Not verified** as installable: needs a browser install test. |
| Public pages free of horizontal overflow at 360, 600, 768, 1024 and 1440 px | **Verified** (section 8) |
| APK download page and QR code | `public/download.html`, `public/apk-qr.png` present. The APK file itself is **Not verified**. |
| Live site `hot-recharge-zimbabwe.vercel.app` | **Out of date.** Checked 29 December 2026 in Chrome: it serves an older build. No page template or manifest, `/vault` and `/manifest.webmanifest` return 404, none of the new security headers appear, and the old public-page wording ("Zero Delays", "Live Recharge Flow") is still live. Recorded as L-01 to L-04 in `LIVE_UAT_AND_RELEASE_GATES.md`. |

---

## 6. Roles

The app offers four account types at sign-up: Individuals, Retail, Corporates and API Users. Home highlights quick actions that suit the type, and every screen stays reachable. **Verified** (app). On the gateway (`server/src/router.ts`, `modules/admin/routes.ts`, `modules/recharges/pilot.ts`), access is enforced by operational mode and explicit user-ID allowlists (`HOT_LIVE_OPERATOR_USER_IDS` for wallet pilot orders, `RECONCILIATION_USER_IDS` for `/v3/admin/*` and `/v3/database/*`), and every authenticated request re-fetches the user from the store and rejects `disabledAt` accounts immediately (`authenticate.ts`). `accountType` is currently informational on the server. **Verified** (direct server source audit, 29 Dec 2026).

---

## 7. Quality gates

| Check | Result | Status |
| :--- | :--- | :--- |
| Mobile type check (`npx tsc --noEmit`) | Clean | **Verified** |
| Mobile tests (`npm test` in `mobile/`) | 84 pass, 0 fail (`npm run maintain` clean) | **Verified** (29 Dec 2026) |
| Server type check (`npx tsc --noEmit`) | Clean (src + tests) | **Verified** (29 Dec 2026) |
| Server tests (`npm test` in `server/`) | 246 pass, 0 fail across 2 consecutive parallel runs (`492/492`, 0 PG timeouts) | **Verified** (29 Dec 2026) |
| Web export (`npm run build:web` + `verify-web-origin`) | Succeeds (`dist/download.html` & `dist/apk-qr.png` verified) | **Verified** (29 Dec 2026) |
| Server & Mobile CI | Pass on PRs #1–#4 and `main` | **Verified** (GitHub Actions) |
| CP17 WAL measurement + PG pool wakeup | Statement-scoped WAL + `PostgresCheckout` `pool.on('remove')` wakeup + `PG_POOL_MAX=10` local suite default | **Verified** (29 Dec 2026) |

Commands:

```powershell
cd mobile
npx tsc --noEmit
npm test
npx expo export -p web

# or all of the local gate in one command (type check, tests, whitespace check)
npm run maintain
```

```powershell
cd server
npx tsc --noEmit
npm test
```

---

## 8. What was checked in a browser during handover

Method: the web build was served locally and opened in Chromium. The app's own "Open demo preview" opened a fictional demo account, so no real credentials were used. A script measured every element for horizontal overflow and text under 14 px.

| What was checked | Widths (px) | Result |
| :--- | :--- | :--- |
| Public Landing page | 360, 600, 768, 1024, 1440 | No sideways overflow, no text under 14 px |
| All 13 signed-in pages, each opened directly by its web address | 360 | Right page and title every time. No overflow, no small text, no broken text such as "NaN" or "undefined". |
| The same 13 pages, moved between inside the app | 480, 768, 1024, 1280, 1440 | No overflow, no small text, no broken text. Sidebar present from 1024 px up and absent below. |
| Sign out, then open `/vault` | 1280 | Confirmation dialog appears. After signing out, `/vault` shows the public page and the address resets to `/`. |
| Signed in, open `/vault` directly | 360 and 1280 | Lands on Vault, not Home |
| Settings page in Sunlight mode | 1280 | Readable, sidebar highlights the current page |

**Problems found and fixed during the check**

1. Opening an app address while signed in landed on Home. Cause: the address was read before the saved session loaded. Fixed by waiting for the session first.
2. The "Batch total" box on the fleet page ran past the screen edge at 360 px. Fixed by letting it wrap.
3. The public page claimed "Service is running", "20-second delivery", "Zero Delays" and EcoCash and OneMoney payments, and showed a sample purchase labelled "Live" and "Verified". None of these is backed by the app. They were reworded, and the sample is now labelled "Example" with a placeholder token.
4. Several screens still carried developer wording ("Product 100", "IDEMPOTENT BATCH RESUME", "SETTLEMENT-VERIFIED COMMISSIONS"). Replaced with plain words, and a test blocks them.

**Limits of this check.** The local preview had no gateway, so balances, purchases and live data were not exercised. Only the demo account was used.

---

## 9. Not verified, and not built

| Item | Status |
| :--- | :--- |
| Physical Android phone: cold start, memory, Sunlight mode outdoors, screen reader | **Not verified.** Needs a connected phone and a signed APK. |
| Installing the signed APK and its signature | **Not verified** |
| iOS build and App Store release | **Not built** (bundle identifier is set; no build exists) |
| Real-money purchases | **Not open** by design. See section 1. |
| Live website serves the latest code | **Out of date.** See section 5. |
| Live gateway and provider calls from this pass | Only `/api/health` and `/api/ready` were called (both 200). Purchases and provider calls were **not verified**. |
| Database backups and a restore drill | **Not verified.** The operations runbook says the free Render PostgreSQL plan has no backups. |
| Secret rotation drill (signing secret, database credential) | **Not verified** |
| Capacity and recovery numbers quoted in older documents | **Not re-run** in this pass |
| Web app install ("Add to Home Screen") | **Not verified** |
| `*180#` and SMS fallback | **Not verified** |
| Support phone or email on the public page | **Not built.** Needs a real contact from the owner. |
| Full accessibility audit with a screen reader | **Not verified** |

---

## 10. Decisions for the owner

Open decisions carry an ID and stay open until the owner records an answer. Nothing here is inferred.

- **D-01 Support contact.** The public footer no longer shows a personal phone number. Provide the real support phone or email.
- **D-02 "CSZ Hackathon" referral option.** Kept in sign-up because it matches the competition onboarding. Remove it when the competition ends.
- **D-03 Real-money pilot.** Needs an approved merchant path and spending limits before it opens. **Per docs**
- **D-04 Server documentation.** **Audited 29 December 2026** against `server/src/` (`L-19`): `authenticate.ts` re-fetches accounts and now rejects `disabledAt`; `router.ts`/`admin/routes.ts`/`pilot.ts` enforce mode + allowlists; `assistant/` + `piiAuditLogger.ts` never log raw prompts; `008_balanced_ledger.sql` enforces append-only debits and refunds; `config/index.ts` enforces verified DB TLS in production.
- **D-05 Old branches.** Seventeen other local branches are already merged into `main` and can be removed.
- **D-06 Where the backend and web app run.** **Closed 29 December 2026** (`L-20`): confirmed no Fly.io deployment exists (owner selected local-only testing in Checkpoint 13). Production hosts are strictly Render (gateway + PostgreSQL) and Vercel (web app).
- **D-07 Redeploy the web app.** The live site is out of date (`3bb1d15`, 18 Dec; manual CLI with no linked Git repo). Hold production web promotion until Render deploys reviewed `main` and passes `verify-locked-gateway.cjs` (`L-18`), then decide whether to connect Git (`main`, root `mobile`) or document manual CLI releases and re-run L-01 to L-04.
- **D-08 Backups and secret rotation.** The gateway database is on a free plan with no backups (per the operations runbook) and expires around ~12 Jan 2027. Decide on a plan with backups, then run and record a restore drill and a secret-rotation drill.
- **D-09 Default appearance.** The app starts in Dark. The Orac-IOS portal starts light and uses dark only when the person chooses it. Decide whether new users should start in Match device.
- **D-10 Round 1 judge evaluation mode vs locked production.** In reviewed `main`, `NODE_ENV=production` with `HOT_PILOT_ENABLED=false` locks all purchases (`403 PILOT_LOCKED`), hides `"Open demo preview"`, and returns customer-wallet balances rather than live HOT V3 StockAccounts. Confirm with CSZ / HOT Recharge how judges will evaluate Round 1 on a clean Android 7 phone (judge test account vs direct HOT V3 login) before cutting the final January APK.

---

## 11. Out of date in older documents

| Document | What is out of date |
| :--- | :--- |
| `HOT_RECHARGE_SYSTEM_DOSSIER_AND_USER_MANUAL.md` | Says "11 screens"; there are 15. Describes "Sign Out (top-right)"; sign out is in Settings and the sidebar. Says "17/17 tests" and "868 modules"; neither matches today. Uses emoji and product numbers that the app no longer shows. Presents iOS as ready; no iOS build exists. Describes Airtime tabs by product number. |
| `README.md` | Says mobile tests are "36/36"; the count is higher. Describes "11/11 ViewModels". Badge and "live deployment" claims were not re-checked. |
| `ARCHITECTURE.md` | Lists 11 screens and the old navigation. The server description was not re-checked. |
| `ROUND_1_EXECUTION_REGISTER.md` and the tracking folder | Not read in this pass. Treat as historical. |

---

## 12. How to run and deploy

**Local web preview**

```powershell
cd mobile
npm install
npm run web
```

**Production web build** (hosting runs this from `vercel.json`)

```powershell
npm run build:web
```

Environment variable names used by the build: `EXPO_PUBLIC_APP_ENV`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WS_URL`. A production build refuses a gateway address that is not HTTPS. **Verified** (`core/config/endpoints.ts`, `verify-web-origin.cjs`). Secrets are never written in this repository's documents. The server's environment variables are described in its own environment guide.

---

## 13. Handover checklist

- [ ] Owner reads sections 1, 9 and 10.
- [ ] Answer D-01 to D-09 (section 10), starting with D-06 and D-07.
- [ ] Re-run the live checks in `LIVE_UAT_AND_RELEASE_GATES.md` after the web app is redeployed.
- [ ] Run the quality gates (section 7) on a clean machine.
- [ ] Test the signed APK on a physical Android phone (section 9).
- [ ] Open the live site and confirm it matches this document (section 5).
- [ ] Server owner confirms the gateway rows.
- [ ] Decide when to remove the competition referral option.

---

## 14. Glossary

| Term | Meaning |
| :--- | :--- |
| Vault | The on-phone store of tokens, PINs and receipts. Works offline. |
| Outbox | Orders saved on the phone until the connection returns. |
| Reservation | First stage of a purchase. The order is held, then completed once payment is confirmed. |
| Utility balance | A balance used for electricity and similar bills, shown with 0% VAT. |
| Lifeline | The subsidised first band of electricity, up to 50 kWh. |
| Gateway | The server between the app and the HOT Recharge provider. |
| Sunlight mode | A bright theme that is easier to read outdoors. |
