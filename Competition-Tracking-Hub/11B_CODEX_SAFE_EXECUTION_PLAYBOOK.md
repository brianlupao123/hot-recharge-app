# Codex Zero-Breakage Execution Playbook
## Safe 3-Checkpoint Procedure & Easy Step-by-Step Operating Guide

**Purpose:** Prevent system breakage, protect the working pre-Codex app (`main` / `pre-codex-baseline`), and make execution dead-simple for Codex with zero guesswork.

---

## 1. Why This Procedure Protects the Working System

1. **Isolated Feature Branch + Locked Recovery Baseline:**
   - Git tag `pre-codex-baseline` marks the verified green `main` commit before Codex begins (`server`: `17/17` tests pass, `0` TS errors; `mobile`: `0` TS errors; `mobile/dist/download.html` & `apk-qr.png` present).
   - Codex works **strictly on branch `feat/codex-sdlc-hardening`**. Your working `main` branch is **never mutated** until Codex passes all gates and Antigravity verifies the diff.
2. **One-Command Safety Gate After Every Batch:**
   - Instead of Codex guessing how to test everything, it runs one command after every batch:
     ```powershell
     powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1
     ```
   - This automatically blocks progression if: `server/.env` is staged/tracked, `03_...` baseline register is modified, banned strings (`brianlupao123`, `NODE_TLS_REJECT_UNAUTHORIZED=0`) appear, `server` or `mobile` TypeScript fails, any server/mobile test fails, or `mobile/dist/{download.html,apk-qr.png}` go missing.
3. **Strangler-Fig Compatibility (Never Break Live Consumers Mid-Refactor):**
   - Original `server/src/__tests__/suite.test.ts` stays active alongside new `server/tests/**/*.test.ts` suites.
   - `routeWiring.test.ts` verifies every endpoint called in `mobile/src/` exists in `server/src/modules/*/routes.ts`.
   - `mobile/src/services/api.ts` and `auth.ts` keep thin re-export shims during migration so screens/subcomponents never fail to compile between batches.
4. **3 Clean Checkpoints (Don't Let Any Agent Run 27 Tasks Unchecked):**
   - Splitting Codex's run into **3 clear checkpoints** keeps context sharp, lets you verify test counts at every milestone, and makes rollback trivial.

---

## 2. How to Run Codex Safely (Copy & Paste These 3 Prompts in Order)

Open Codex inside **`C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app`** with your top reasoning/coding model selected:

### Checkpoint 1 — Setup Branch + Complete Backend (`BATCH-0` → `BATCH-3`, `CDX-001`–`CDX-013`)
```text
You are executing Checkpoint 1 (BATCH-0 through BATCH-3, Tasks CDX-001 to CDX-013) on C:\Users\BRIAN LUPAO\Desktop\hot-recharge-app.

FIRST: Read Competition-Tracking-Hub/11_ANTIGRAVITY_TO_CODEX_MASTER_SDLC_HANDOVER.md, 11B_CODEX_SAFE_EXECUTION_PLAYBOOK.md, 00, 01, 03, 09, 10, 10B, Official-HOT-V3-API-Specs, and render.yaml.

EXECUTION RULES:
1. Run `git checkout -b feat/codex-sdlc-hardening` from `main` (leave `main` and tag `pre-codex-baseline` untouched).
2. Create Competition-Tracking-Hub/12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md without touching 00..11B or docs/ROUND_1_EXECUTION_REGISTER.md.
3. Never read, print, modify, or stage server/.env, never disable TLS, and preserve all 5 live HOT V3 API quirks (Rule G4).
4. Execute BATCH-0, BATCH-1, BATCH-2, and BATCH-3 in strict order, keeping suite.test.ts (17/17) passing and adding routeWiring.test.ts + 35+ server tests.
5. After EACH batch, run `powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1`, fix any failures before committing, commit atomically per batch, and update 12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md.

STOP after BATCH-3 completes and passes the gate script, then report exact commit SHAs and test pass counts.
```

*(Quick sanity check before Checkpoint 2: confirm Codex created branch `feat/codex-sdlc-hardening`, reports `[GATE PASS]` + `35+` server tests passing, and left `03_...` untouched.)*

---

### Checkpoint 2 — Complete Mobile Clean-MVVM, API-Linking Fixes & Pilot UX (`BATCH-4` → `BATCH-6`, `CDX-014`–`CDX-021`, `CDX-026`–`CDX-027`)
```text
Continue on branch `feat/codex-sdlc-hardening` for Checkpoint 2 (BATCH-4 through BATCH-6: CDX-014..CDX-021 and CDX-026..CDX-027) per 11_ANTIGRAVITY_TO_CODEX_MASTER_SDLC_HANDOVER.md and 10B_FRONTEND_UX_STYLING_HELPERS_AND_API_LINKING_AUDIT.md.

REMINDERS:
- Preserve backward compatibility with thin re-export shims in mobile/src/services/api.ts and auth.ts while moving logic into core/, domain/, and data/.
- Fix all 4 critical linking flaws in 10B (normalized endpoints, surface 4xx server errors instead of swallowing, real PaymentStateMachineModal settlement, real Wallet deposit & analytics totals), WAF-safe res.text() parsing, and navigation reset on Sign-Out / 401.
- Implement Sunlight mode + WCAG dark fix (#94A3B8), *180# / SMS 180 banner, Pre-Debit confirmation sheet, pure per-field form validation + lightweight vector AuthBackdrop (CDX-026), and role-tailored flows + deterministic zero-cost Copilot (CDX-027).
- Do NOT add uninstalled Expo plugins to mobile/app.json if offline.
- Run `powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1` after EACH batch, commit atomically, and update 12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md.

STOP after BATCH-6 passes the gate script and report exact commit SHAs and changed files.
```

---

### Checkpoint 3 — Guard Tests, Docker/CI Hardening & Final Gate (`BATCH-7`, `CDX-022`–`CDX-025`)
```text
Continue on branch `feat/codex-sdlc-hardening` for Checkpoint 3 (BATCH-7: CDX-022 through CDX-025) per 11_ANTIGRAVITY_TO_CODEX_MASTER_SDLC_HANDOVER.md.

TASKS:
1. Add mobile/tests/guards/ (mvvmArchitectureGuard.test.mjs & wcagContrastAndSafeAreaGuard.test.mjs) and wire `"test"` in mobile/package.json.
2. Inspect and upgrade server/Dockerfile, root docker-compose.yml (keep existing gateway conventions + add Postgres 16 + mobile-web cleanly), and .github/workflows/{server-ci.yml,mobile-ci.yml}.
3. Run full end-to-end verification:
   `powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild`
4. Update README.md structure/counts and finalize Competition-Tracking-Hub/12_CODEX_SDLC_IMPLEMENTATION_MARKING_LEDGER.md with all 27 tasks (`CDX-001`..`CDX-027`), commit SHAs, and exact command pass counts. Confirm working tree is clean (`git status -s`) with server/.env untracked.

Stop and summarize Handback Readiness for Antigravity piloting.
```

---

## 3. Emergency 10-Second Rollback Procedure (If Anything Ever Breaks)

Because Codex works on `feat/codex-sdlc-hardening` and each batch commits atomically:
* **Undo only the last broken batch (keep earlier passing batches):**
  ```powershell
  git reset --hard HEAD
  ```
* **Return immediately to your untouched working pre-Codex app:**
  ```powershell
  git checkout main
  ```
* **Verify `main` still passes baseline checks:**
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1
  ```

---

## 4. What Antigravity Will Audit Upon Handback

When you return after Checkpoint 3, Antigravity will independently:
1. Re-run `.\scripts\verify-codex-gate.ps1 -WithWebBuild` from scratch (never trusting text summaries alone).
2. Inspect `git diff pre-codex-baseline..feat/codex-sdlc-hardening` for any Rule `G1`–`G7` violations, mock shortcuts, or missing V3 product mappings.
3. Merge `feat/codex-sdlc-hardening` $\rightarrow$ `main` once clean, deploy stateful container + Managed Postgres (`PEND-02`), build the new R8/API-24 `.apk` on EAS, benchmark Android 7.0 (`<2GB RAM`, `PEND-04`), and run the live `\$0.50`/`\$1` `ProductID 100` reconciliation proof.
