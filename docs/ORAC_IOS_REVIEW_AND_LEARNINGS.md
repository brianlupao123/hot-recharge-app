# Orac-IOS Review: What Was Read, What Was Taken, What Was Not

**Written:** 29 December 2026.
**Source:** the owner's `Desktop\orac-ios` workspace, opened **read-only**. Nothing there was changed. Its `.env` file was not opened.
**Why it matters here:** Orac-IOS is a separate product (an operations portal for a mining-services company) written by the same owner. It has a more mature documentation and release practice than HOT Recharge. This file records what was learned from it, honestly, including the limits of the review.

## 1. What was read

| Read | How much |
| :--- | :--- |
| Workspace `README.md`, `USER_ROLES_AND_PERMISSIONS.md`, `BUSINESS_WORKFLOW_RULES.md`, `TESTING_AND_ACCEPTANCE_PLAN.md`, `DEPLOYMENT_READINESS_CHECKLIST.md`, `UI_BRAND_CONTENT_GUIDE.md` | Whole files |
| `ORAC_IOS_PROFESSIONAL_RESTRUCTURE_AND_UI_IMPLEMENTATION_ROADMAP.md`, `ORAC_IOS_UI_RELIABILITY_IMPLEMENTATION_ROADMAP.md`, `ORAC_IOS_SYSTEM_PITCH_AND_WIREFRAME_DOCUMENT.md`, `ORAC_IOS_USER_MANUAL.md` | The first 130 to 180 lines of each, which covers their main sections |
| `docs/`: system handover, frontend and backend guardrails, QA acceptance packet, governed AI assistant plan, release and rollback runbook, backup, restore and secret-rotation runbook, stage 1 owner decisions | Whole or the first 70 to 200 lines |
| Frontend source: `PageHeaderBanner`, `StatusBadge`, `PageStates`, `SessionExpiredBanner`, `IconStatCard`, `ScopeTrail`, `AIAssistantPanel` (top), `PortalLayout`, `accessPolicy`, `index.css`, `api/client.js` (first 150 lines), `ReportsPage` (first 150 lines), `DashboardPage` (first 110 lines), `LandingPage` (first 90 lines) | As listed |
| Backend source: `middleware/auth.js`, `middleware/clientScope.js` | Whole files |
| The existing presentation (`Orac-IOS-System-Presentation-for-Supervisor.pptx`) | Slide text only, 12 slides |

## 2. What was not read

The rest of the backend source (`router`, `permissions`, `stateMachine`, controllers, store), its tests, the eight per-role manuals, the knowledge base, `WorksheetsPage`, `ClientPortalPage`, `KioskModePage`, the `backup-*` and `_archive` folders, the zip packs, and the `.env` file. Conclusions below about its server are limited to the two middleware files and what its own documents state.

## 3. What was taken, and where

| # | Lesson from Orac-IOS | Status here |
| :--- | :--- | :--- |
| 1 | **Page banner** with a 4 dp accent rule, plus an eyebrow line, an icon tile and an aside slot | **Applied.** `PageHeader` now has `eyebrow`, `icon` and `aside`. Every screen banner sets an eyebrow and an icon. A test enforces it. |
| 2 | **A figure of zero is never tinted** (their stat card renders zero as neutral) | **Applied.** `KpiCard` ignores the colour override for zero amounts. This fixes the green "Lifeline savings" card that showed `USD 0.00` in green. |
| 3 | **Every status has an explicit label and tone.** Their badge once showed approved and returned worksheets as plain grey because those statuses were missing from the map. | **Applied.** Vault cards now take their badge from the same grouping and wording as the Vault status summary. A test requires every group to have a label, a short label and a tone. |
| 4 | **Report export is unavailable when there is no data** | **Applied.** The Export button is disabled, with an explanation, until there is something to export. |
| 5 | **Honest interface:** no mock AI presented as live, no fake metrics, no buttons for things the server does not support | **Applied.** The public page claims were removed earlier (see the system document). The Copilot drawer now states what it can and cannot do, and a test checks that the drawer has no path to place an order. |
| 6 | **Evidence labels** that separate "source and tests verified" from "live verified" | **Applied.** Used in `LIVE_UAT_AND_RELEASE_GATES.md`. The system document uses the same idea. |
| 7 | **Live UAT log** with role, action, expected, actual, date, status and evidence; **release gates** that confirm the deployed commit before calling anything live; **rollback** steps; **screenshot rules** (local pictures are never captioned as live) | **Applied.** See `LIVE_UAT_AND_RELEASE_GATES.md`. Applying the gate immediately found that the live web app is out of date. |
| 8 | **One command for the local gate** (`npm run maintain`) | **Applied.** `npm run maintain` in `mobile/` runs the type check, the tests and a whitespace check. |
| 9 | **Owner decision register** with IDs, "do not infer answers" | **Applied.** Decisions D-01 to D-09 in the system document. |
| 10 | **Backup, restore and secret-rotation runbook marked "not verified" until a drill is recorded** | **Applied as a status table.** Backups, restore and rotation are listed as NOT RUN. |
| 11 | **Isolated commits and one validation per change** | **Followed.** One pull request per topic, each with its own checks. |

## 4. Already true here

| Lesson | Where it already holds |
| :--- | :--- |
| A `401` ends the session | `core/http/apiClient.ts` expires the stored session on a 401 |
| A web page returned instead of data is detected | The client rejects a non-JSON body with an "unexpected response" error |
| Server decides permissions, not the interface | Stated in the system document. Not re-checked on the server. |
| Layers with no cross-calls | The MVVM guard test fails if a screen calls the network or storage directly |

## 5. Not applied, and why

| Lesson | Why not applied |
| :--- | :--- |
| **Tell the person "Your session has ended" after a 401.** Orac-IOS shows a banner. This app returns quietly to the public page. | It touches the sign-in state, which was outside the front-end-only limit set for this work. Recommended as the next change: show a one-time notice on the public page after an expired session. |
| **Role-filtered navigation** (their `accessPolicy`) | The owner chose to keep every screen reachable and to let the server decide. |
| **A build-time "UAT state" switch** that renders error and empty states without a backend | Useful for visual testing. Not needed for handover. Recommended for later. |
| **First visit loads light mode; dark only by choice** | A product decision. This app starts in Dark. Recorded as D-09. |
| **Role-aware assistant with grounded, deterministic answers and a "flag this answer" button** | The Copilot's server side was not read. Recommended review below. |

## 6. Recommendations for the server owner

These come from Orac-IOS's backend guardrails and QA packet. The HOT gateway source was **not** read, so each is a question to answer, not a finding.

1. **Check the account on every request.** Orac-IOS reloads the active account on each call, so a deactivated user is cut off at once even with a valid token. Does the HOT gateway do the same?
2. **Write down a permission matrix and test it.** Orac-IOS publishes which role may read which collection and tests the denials. A HOT version would list each account type against each endpoint.
3. **Default-deny for new endpoints.** Orac-IOS records that a registry that denies by default is still outstanding for them. Worth deciding up front here.
4. **Never log raw assistant messages.** One of their non-negotiable controls. Confirm the Copilot route does not.
5. **Money records are never edited or deactivated generically.** Orac-IOS has a dedicated, audited "void" with a reason. The HOT ledger already uses append-only triggers (per the repository's tests and notes); confirm refunds follow the same rule.
6. **Database TLS with certificate checks.** `render.yaml` sets `DATABASE_SSL_REJECT_UNAUTHORIZED` to true, which is the right setting. Confirm the live connection string uses full verification without printing it.
7. **Backups and rotation drills before any money pilot.** See `LIVE_UAT_AND_RELEASE_GATES.md`, section 7.

## 7. A note on the earlier "benchmark" requests

An earlier message asked for three "ORAC-iOS" benchmarks: the page banner, a status summary with CSV export, and an offline manual. Those were built from the wording of that message. The real ORAC banner was read afterwards. It matches the pattern (4 dp rule on a white card) and has three extras, now added: eyebrow, icon tile and aside. Orac-IOS has no status summary component and no user manual screen; its CSV export is a plain button on the reports page. The HOT versions go further in two ways: the CSV never contains token digits or PINs and guards against spreadsheet formulas, and the file is dated by the Harare business date (Orac-IOS uses the UTC date).
