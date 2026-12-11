<#
.SYNOPSIS
  Single-command Codex SDLC Batch Gate Verifier for HOT Recharge App.
  Verifies secret safety, TypeScript compilation, automated tests, and Judge QR Hub integrity.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1
  powershell -ExecutionPolicy Bypass -File .\scripts\verify-codex-gate.ps1 -WithWebBuild
#>
param(
  [switch]$WithWebBuild,
  [string]$BaselineRef = "pre-codex-baseline"
)

$ErrorActionPreference = "Stop"
$ROOT = Split-Path -Parent $PSScriptRoot
$SERVER_DIR = Join-Path $ROOT "server"
$MOBILE_DIR = Join-Path $ROOT "mobile"

function Fail($msg) {
  Write-Host "[GATE FAIL] $msg" -ForegroundColor Red
  exit 1
}

function Step($label) {
  Write-Host "`n=== $label ===" -ForegroundColor Cyan
}

Step "1/6 Secret, Baseline Immutability & Hygiene Checks"
Push-Location $ROOT
try {
  $trackedEnv = git ls-files "server/.env"
  if ($trackedEnv) { Fail "server/.env is tracked in Git! Unstage immediately." }

  $stagedFiles = git diff --cached --name-only
  if ($stagedFiles -match "server/\.env") { Fail "server/.env is staged for commit!" }

  $hasBaseline = git rev-parse --verify --quiet $BaselineRef 2>$null
  $protectedDocs = @(
    "Competition-Tracking-Hub/03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md",
    "docs/ROUND_1_EXECUTION_REGISTER.md"
  )
  foreach ($doc in $protectedDocs) {
    if ($hasBaseline) {
      $changedDoc = git diff --name-only $BaselineRef -- $doc
      if ($changedDoc) { Fail "Protected baseline document modified: $doc (Rule G1 violation!)" }
    }
    $uncommittedDoc = git status --porcelain -- $doc
    if ($uncommittedDoc) { Fail "Protected baseline document has local edits: $doc (Rule G1 violation!)" }
  }

  $badHits = Get-ChildItem -Path (Join-Path $SERVER_DIR "src"), (Join-Path $MOBILE_DIR "src") -Recurse -Include *.ts,*.tsx,*.js,*.jsx -ErrorAction SilentlyContinue |
    Select-String -Pattern "brianlupao123|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['""]?0"
  if ($badHits) { Fail "Forbidden credential/email/TLS-bypass string detected in source files!" }

  Write-Host "  [OK] Secrets isolated, protected registers untouched, source hygiene clean." -ForegroundColor Green
} finally {
  Pop-Location
}

Step "2/6 Server TypeScript Check (npx tsc --noEmit)"
Push-Location $SERVER_DIR
try {
  npx tsc --noEmit
  if ($LASTEXITCODE -ne 0) { Fail "server tsc --noEmit failed." }
  Write-Host "  [OK] Server TypeScript clean (0 errors)." -ForegroundColor Green
} finally {
  Pop-Location
}

Step "3/6 Server Automated Test Suite (npm test)"
Push-Location $SERVER_DIR
try {
  npm test
  if ($LASTEXITCODE -ne 0) { Fail "server npm test failed." }
  Write-Host "  [OK] Server test suite passed." -ForegroundColor Green
} finally {
  Pop-Location
}

Step "4/6 Mobile TypeScript Check (npx tsc --noEmit)"
Push-Location $MOBILE_DIR
try {
  npx tsc --noEmit
  if ($LASTEXITCODE -ne 0) { Fail "mobile tsc --noEmit failed." }
  Write-Host "  [OK] Mobile TypeScript clean (0 errors)." -ForegroundColor Green
} finally {
  Pop-Location
}

Step "5/6 Mobile Guard Tests (if configured in mobile/package.json)"
Push-Location $MOBILE_DIR
try {
  $pkg = Get-Content "package.json" -Raw | ConvertFrom-Json
  if ($pkg.scripts.PSObject.Properties.Name -contains "test") {
    npm test
    if ($LASTEXITCODE -ne 0) { Fail "mobile npm test failed." }
    Write-Host "  [OK] Mobile guard tests passed." -ForegroundColor Green
  } else {
    Write-Host "  [SKIP] mobile/package.json has no 'test' script yet (added in CDX-022 / BATCH-7)." -ForegroundColor Yellow
  }
} finally {
  Pop-Location
}

Step "6/6 Mobile Web Bundle & Judge APK QR Hub Integrity"
Push-Location $MOBILE_DIR
try {
  if ($WithWebBuild) {
    npm run build:web
    if ($LASTEXITCODE -ne 0) { Fail "mobile npm run build:web failed." }
  }
  $requiredDist = @("dist/download.html", "dist/apk-qr.png")
  foreach ($f in $requiredDist) {
    if (!(Test-Path $f)) { Fail "Missing critical web hub asset: mobile/$f" }
  }
  Write-Host "  [OK] Judge QR Hub assets verified intact (dist/download.html & dist/apk-qr.png)." -ForegroundColor Green
} finally {
  Pop-Location
}

Write-Host "`n[GATE PASS] All verification checks succeeded cleanly." -ForegroundColor Green
exit 0
