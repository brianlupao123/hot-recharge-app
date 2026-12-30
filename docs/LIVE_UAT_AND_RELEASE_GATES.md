# HOT Recharge: Live Checks and Release Gates

**Purpose.** One place that separates what was proven on the **live** system from what was only proven on a developer machine, and the steps to release and roll back. Modelled on the Orac-IOS QA acceptance packet and release runbook.

**Rule.** Something is not called live-verified until it has been observed on the deployed system. A local result is never described as a live one, and a local screenshot is never captioned as live.

## 1. Evidence labels

| Label | Meaning |
| :--- | :--- |
| **LIVE-VERIFIED** | Observed on the deployed system. Date and method recorded. |
| **SOURCE + AUTOMATED VERIFIED** | The code was read and the automated tests pass. Not yet observed live. |
| **LIVE-UNVERIFIED** | Believed to work. Never observed on the deployed system. |
| **FAIL** | Observed on the deployed system and wrong. |
| **NOT IMPLEMENTED** | Does not exist. |
| **NOT RUN** | A check that has not been performed. |

## 2. Where it runs

| Part | Host | Evidence (29 December 2026) |
| :--- | :--- | :--- |
| Web app | Vercel, project `hot-recharge-zimbabwe`, address `hot-recharge-zimbabwe.vercel.app` | Address loads. Project exists in the owner's Vercel account. `mobile/vercel.json` in the repository. |
| Gateway | Render, service `hot-recharge-v3-gateway`, address `hot-recharge-v3-gateway.onrender.com` | `render.yaml` in the repository. `/api/health` and `/api/ready` returned 200 with a Render header. `/api/ready` reported PostgreSQL working. |
| Fly.io | Nothing found | Not in the repository, the documents or the live responses. See decision D-06 in the system document. |

## 3. Live check log

Environment is **LIVE** unless marked **LOCAL**. Status uses the labels in section 1.

| ID | Check | Environment | Expected | Result and date | Status | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| L-01 | The live web app serves the latest `main` | LIVE | New page template, new wording | Older build. No description or manifest link. Old Landing wording ("Zero Delays", "Live Recharge Flow") still shown. 29 Dec 2026. | **FAIL** | Page source fetched in Chrome |
| L-02 | Opening `/vault` directly | LIVE | Signed out: public page. Signed in: Vault. | HTTP 404. 29 Dec 2026. | **FAIL** | Request to `/vault` |
| L-03 | Security headers on the home page | LIVE | `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` | None of the four present. Only `cache-control: public, max-age=0, must-revalidate`. 29 Dec 2026. | **FAIL** | Response headers read in Chrome |
| L-04 | `/manifest.webmanifest` | LIVE | 200 with the manifest | HTTP 404. 29 Dec 2026. | **FAIL** | Request to the path |
| L-05 | Gateway `/api/health` | LIVE | 200 | 200, Render response header. 29 Dec 2026. | **LIVE-VERIFIED** | Request and headers |
| L-06 | Gateway `/api/ready` database | LIVE | 200, database ok | 200, PostgreSQL ok, 2 ms. 29 Dec 2026. | **LIVE-VERIFIED** | Response body |
| L-07 | Gateway runs the approved commit | LIVE | Deployed commit equals the approved SHA | Needs the Render dashboard. | **NOT RUN** | |
| L-08 | Web app production branch, root directory and latest deployment | LIVE | `main`, `mobile`, successful, recent | Needs the Vercel project settings. Chrome stopped responding before it was read. | **NOT RUN** | |
| L-09 | Public page and all 13 signed-in pages: no overflow, no small text | LOCAL | None | Public page clean at 360, 600, 768, 1024 and 1440 px. The 13 signed-in pages clean at 360, 480, 768, 1024, 1280 and 1440 px. Demo account, no gateway. 25 Dec 2026. | **SOURCE + AUTOMATED VERIFIED** (local browser) | Browser script |
| L-10 | Sign out, then open an app address | LOCAL | Public page shown | Public page shown, address reset to `/`. 25 Dec 2026. | **SOURCE + AUTOMATED VERIFIED** (local browser) | Browser check |
| L-11 | Purchase, offline queue and send, refunds | LIVE | Works with a test account | Needs a gateway pilot account and an approved pilot. | **NOT RUN** | |
| L-12 | Physical Android phone: cold start, memory | Device | Within the targets the owner sets | No device connected. | **NOT RUN** | |
| L-13 | Signed APK installs and the signature verifies | Device | Installs | No signed APK in this pass. | **NOT RUN** | |
| L-14 | Sunlight mode readable outdoors | Device | Readable | Needs a phone. | **NOT RUN** | |
| L-15 | Screen reader pass | Device | Every control reachable and named | Needs a phone or a screen reader. | **NOT RUN** | |
| L-16 | Database backup exists and a restore drill succeeds | LIVE | Restore report recorded | The operations runbook says the free Render PostgreSQL plan has no backups. | **NOT RUN** | |
| L-17 | Signing-secret rotation drill | LIVE | Old sessions fail, new sign-ins work | Not performed. | **NOT RUN** | |
| L-18 | Live gateway locked-release probe (`verify-locked-gateway.cjs`) | LIVE | `release.revision === <sha>`, `RESTRICTED`, `paymentRails: []`, `pilotEnabled: false`, `/v3/*` requires auth | Returned `HOLD /api/health missing or mismatched revision`. Live Render (`2026-12-29T07:11:45Z`) still serves pre-Checkpoint-7 build (`environment: "production"`, 5 payment rails, unauthenticated `GET /api/v3/payments/methods` returning `mode: "LIVE_HOT_V3"` with `Wallet` available and external rails `UNCONFIGURED`). Keep production web on HOLD until Render deploys reviewed `main`. 29 Dec 2026. | **FAIL** | Read-only HTTPS probe (`verify-locked-gateway.cjs`, zero purchases) |
| L-19 | Server source audit of ORAC-iOS backend guardrails (`R6` / `D-04`) | LOCAL | Account re-check, permissions, assistant logging, immutable ledger, TLS | Verified directly in `server/src/`: `authenticate.ts` re-fetches user and now blocks `disabledAt` accounts immediately; `router.ts`/`admin/routes.ts`/`pilot.ts` enforce mode + allowlists (`accountType` informational); `assistant/` + `piiAuditLogger.ts` never log raw prompts; `008_balanced_ledger.sql` triggers enforce append-only debits/refunds; `config/index.ts` fails closed on invalid TLS in production; `PostgresCheckout` now wakes waiters on async `pg-pool` `remove`. 29 Dec 2026. | **SOURCE + AUTOMATED VERIFIED** | Direct source audit + unit/integration suite |
| L-20 | Fly.io host confirmation (`R10` / `D-06`) | LOCAL | Confirm whether any Fly.io service exists | Confirmed no Fly.io deployment exists: owner selected local testing only in Checkpoint 13 (`25_CODEX_CHECKPOINT_13_LOCAL_ENDURANCE.md`). Production hosts are Render (gateway + PostgreSQL) and Vercel (web app) only. 29 Dec 2026. | **SOURCE + AUTOMATED VERIFIED** | Repo docs + live Render/Vercel probes |
| L-21 | Sign-up Step 2 PIN stacking & 401 session-ended notice (`360x800` & `1280x860`) | LOCAL | Zero overlap at `360 px`; 2-column at `1280 px`; `Show` inside border; 401 notice wired | Fixed `LoginScreen.tsx` (`flex: 0` collapse removed); verified `pinRow` height `234 px` with `8 px` vertical gap at `360x800` and side-by-side at `1280x860` (`0` console errors). Added one-time `"Your session has ended"` notice on Landing & Sign In. 29 Dec 2026. | **SOURCE + AUTOMATED VERIFIED** (local browser) | Browser measurements + mobile guards |
| L-22 | Vercel routing configuration settled (`R2`) | LOCAL | Explicit SPA routes return `200`, `/download.html` redirects `308`, missing assets return `404` | Adopted Codex's `cleanUrls: true` + explicit 14-route rewrite to `/` in `mobile/vercel.json`, backed by `phase6WebArchitectureGuard` and `verify-vercel-preview.cjs`. Full hosted 37-check pass still pending Share-link review (`R3`) and Render lock (`L-18`). 29 Dec 2026. | **SOURCE + AUTOMATED VERIFIED** | `mobile/vercel.json` + local preview fixture (37/37) |
| L-23 | Repeated full 6-stage release gate after `PostgresCheckout` wakeup + `PG_POOL_MAX=10` (`R5`) | LOCAL | Zero PG 30s timeouts across consecutive parallel runs; all server, mobile & web build checks green | Passed 6/6 stages (`246/246` server tests + `84/84` mobile tests + production web export) plus second consecutive parallel server run (`246/246`, `0` failures, `0` skips). 29 Dec 2026. | **SOURCE + AUTOMATED VERIFIED** | `verify-codex-gate.ps1 -WithWebBuild` + repeat `server/npm test` |

Add a row for every new live check. Never overwrite a FAIL: add a new row when it is fixed and re-checked.

## 4. Release gates

Run these in order before each release. Stop at the first failure.

1. **Local gate.** In `mobile/`: `npm run maintain` (type check, tests, whitespace check). In `server/`: `npx tsc --noEmit` then `npm test`.
2. **Web build.** In `mobile/`: `npm run build:web`. It must finish and pass `verify-web-origin`.
3. **CI.** Mobile CI and Server CI are green on the exact commit to release.
4. **Record the commit.** Write down the full commit SHA being released.
5. **Deploy.** Deploy that commit to Vercel (web) and, if the server changed, to Render (gateway).
6. **Confirm what is live.** The deployed commit shown by Vercel and Render must equal the recorded SHA. If a service shows an older commit, mark the release **LIVE-UNVERIFIED** and stop. This is the check that would have caught the stale web app found on 29 December.
7. **Live checks.** Re-run L-01 to L-06. Add the results to section 3.
8. **Only then** describe the release as live in any document or deck.

## 5. Rollback

1. Identify the last deployment that passed the live checks, in Vercel and in Render.
2. Roll back only the service that is failing, unless both changed together.
3. After a rollback, re-run L-01 to L-06 and a sign-in with a test account.
4. Record the reason, the commit rolled back from, the commit rolled back to, and the result of the checks.

## 6. Screenshots and the deck

- Capture screenshots only after step 6 of the release gates confirms what is live.
- Name files with the environment and date, for example `home-LIVE-2026-12-29.png`.
- Never include passwords, tokens, request headers or real customer data.
- A caption says the role or account, the environment, and which control the picture proves.
- Local screenshots are development evidence. They are never captioned as live.

## 7. Backup, restore and secret rotation

| Control | Status |
| :--- | :--- |
| Database backups | **NOT RUN.** The free plan has no backups, per the operations runbook. |
| Restore drill | **NOT RUN** |
| Signing-secret rotation drill | **NOT RUN** |
| Database credential rotation drill | **NOT RUN** |
| Incident owner named | **Pending.** The owner must assign one. |

Do not mark any of these complete until a drill has been performed and a short report recorded. A report is not a database dump, and secrets never go into the repository, screenshots or chat.
