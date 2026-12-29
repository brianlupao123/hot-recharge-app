# Checkpoint 19 · HOT Recharge web preview

**Hold production and live payments.** No production settings, Git connections, DNS, gateway services or real transactions were changed. The preview deliberately uses an unreachable gateway. Never promote it directly.

| Item | Evidence |
| --- | --- |
| Branch | `feat/codex-checkpoint-19-vercel-preview` |
| Reviewed base | `d31d04b7b5fa43c11bef22cfb725c24d61865fd6` plus local changes |
| Existing production | `3bb1d15dff9f2f3e76b968b6b5477cfd8e8aded1` |
| Final preview | [Protected preview](https://hot-recharge-zimbabwe-navibgq89-brianlupao123s-projects.vercel.app) · [Build record](https://vercel.com/brianlupao123s-projects/hot-recharge-zimbabwe/Aom9HAqgt1cM5mTWvF2yuAj9L4Zq) |
| Deployment | `dpl_Aom9HAqgt1cM5mTWvF2yuAj9L4Zq` |
| Entry | `index-226e87e861f2fa4831bffbc09513642d.js` |

## Findings and repairs

Vercel reported no linked Git repository, configured production branch or root directory. GitHub merges alone could not update this project. Production served an earlier revision with 404s on `/vault` and `/manifest.webmanifest` and missing security headers.

The configuration sends known app routes to `/` under clean URLs. Guards compare them against navigation paths. Missing scripts and images stay outside the fallback. The first preview upload omitted Expo resources in nested package directories. The generated staging ignore file includes these assets explicitly. The second upload matched all 24 files. The final preview omits both APK QR copies and replaces the old APK download with a notice. Release files retain the QR hub. Use only the final preview for review.

The static preview uses a reserved `.invalid` gateway, restricts connections to the preview origin and warns against entering personal data. Source builds also default to isolation unless Vercel explicitly identifies the production target. The hosted test used a pre-exported directory. Direct cloud builds from Git remain untested.

## Verification

| Check | Result |
| --- | --- |
| First full gate | 6/6 stages, 244/244 server, 73/73 mobile, zero skips |
| Repeat gate | Interrupted during server tests. Seven PostgreSQL payment tests failed after about 30 seconds each. Root cause unconfirmed |
| Fresh Checkpoint 15 rerun | 15/15 including all seven PostgreSQL cases and the JSON suite, zero skips |
| Final mobile checks | TypeScript passed, 76/76 mobile tests, zero skips |
| Final local release web export | Passed. Verified gateway in `index-3cb55294bd331f76ff117fa7af9d8cdc.js`. Release download page and QR image present |
| Capacity harness | 18/18 |
| Simulated provider responses | 6/6 |
| Mobile payment round trips | JSON 5/5 and PostgreSQL 5/5 |
| Restore and replay | 60/60 per store, 17 PostgreSQL tables, zero discrepancies or outstanding orders |
| Simulated concurrency | 108 orders and 154 journal entries per store, zero order mismatches or journal discrepancies |
| TLS rehearsal | Two locked boots, 5/5 readiness reports, TLS 1.3 |
| Local browser | 360, 600, 768, 1024 and 1440 px. 13 signed-in screens with synthetic data, back, sign-out and signed-out reload. No external calls or page errors. A shutdown timeout cleared on rerun |
| Android | Local export and release validation only. No physical installation or new EAS build |
| Docker | Unavailable on this workstation |

Vercel reported READY. All 22 staged file hashes matched the deployment inventory. With private temporary access, `/download.html` redirected to `/download` with 308, the removed QR and two missing assets returned 404, and `/`, `/sign-in`, `/home` and `/zesa` returned 200. The HTML comparison stopped on a difference at the root. The verifier now sends [Vercel's test header](https://vercel.com/docs/vercel-toolbar/managing-toolbar) to exclude toolbar injection. The cause of the difference still requires confirmation.

All 37 checks passed on a **local fixture**. Negative checks rejected a missing policy, changed Vault page and production target. The hosted run is incomplete. The temporary link was requested with a 600-second TTL. Vercel later reported an existing link and refused its replacement. Its expiry was not independently verified. Check the deployment's Share settings before another verification session. No access URL or credentials are included here.

## Reproduction and release conditions

From the repository root with dependencies installed, use a clean checkout for any direct source build.

```powershell
$env:TEMP = 'D:\Temp'
$env:TMP = 'D:\Temp'
$env:HOT_PILOT_ENABLED = 'false'
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:EXPO_NO_DOTENV = '1'
$env:HOT_TEST_SERIAL = '1'
$env:PG_BIN_DIR = 'D:\ORAC-Test\PostgreSQL16\bin'
$env:EXPO_PUBLIC_APP_ENV = 'production'
$env:EXPO_PUBLIC_API_URL = 'https://hot-recharge-v3-gateway.onrender.com'
$env:EXPO_PUBLIC_WS_URL = 'wss://hot-recharge-v3-gateway.onrender.com'
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild
node mobile/scripts/build-vercel-preview.cjs
```

1. Require a complete green gate and authenticated checks on all 15 pages, 18 files, the redirect and three missing resources. For this deployment compare against the original export at `D:\Temp\hot-web-preview-Aapp5M`. The verifier exports `verifyPreview(origin, directory, request)` for a scoped, authenticated request adapter. Keep redirects manual and pin the origin.
2. The existing gateway returned `HOLD /api/health missing or mismatched revision`. It advertised five payment methods and did not attest to a disabled pilot. This does not establish that payments would settle. Require `node scripts/verify-locked-gateway.cjs <reviewed-server-sha>` to confirm the intended server, restricted mode, empty rails, pilot disabled, PostgreSQL readiness and CORS.
3. Review and commit separately. Any Git connection, source root change to `mobile`, production branch or release action needs separate authorization. Test the source build and validate the old APK destination before release.
4. To abandon this preview, leave production on its recorded deployment. After any future authorized rollout, restore the last approved deployment if checks fail, keep payments locked and repeat the health and routing checks. The older site has known deep-link defects.
