# Verifies a reviewed artifact. Never installs, removes, opens or resets a phone app.
[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$Apk,
  [Parameter(Mandatory)][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$ExpectedSha256,
  [Parameter(Mandatory)][ValidateRange(5, 2100000000)][int]$ExpectedVersionCode,
  [switch]$CheckPhone
)
$ErrorActionPreference = 'Stop'
$package = 'zw.co.hotrecharge.app'
# Signer of both previously distributed APKs. A key rotation needs independent review.
$signer = '0765d8218f13cc2c0756815a4c8c336daf39100940938d66c76ad1905a8ec404'
$path = (Resolve-Path -LiteralPath $Apk).Path
$hash = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash
if ($hash -ne $ExpectedSha256) { throw 'Artifact hash mismatch.' }
$sdk = $env:ANDROID_HOME
if (!$sdk) { $sdk = $env:ANDROID_SDK_ROOT }
if (!$sdk) { throw 'Android SDK location required.' }
$tools = Get-ChildItem -LiteralPath (Join-Path $sdk 'build-tools') -Directory |
  Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' } |
  Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (!$tools) { throw 'Stable Android build tools required.' }
$certs = & (Join-Path $tools.FullName 'apksigner.bat') verify --verbose --print-certs $path
if ($LASTEXITCODE -ne 0) { throw 'Signature verification failed.' }
$digests = @($certs | Where-Object { $_ -match '^Signer #\d+ certificate SHA-256 digest:' })
if ($digests.Count -ne 1 -or $digests[0] -ne "Signer #1 certificate SHA-256 digest: $signer") {
  throw 'Unrecognized signing certificate.'
}
$aapt = Join-Path $tools.FullName 'aapt.exe'
$info = & $aapt dump badging $path
if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect APK.' }
if (!$info[0].StartsWith("package: name='$package' versionCode='$ExpectedVersionCode' ")) {
  throw 'Unexpected package or build number.'
}
if (!($info -match "^launchable-activity: name='zw\.co\.hotrecharge\.app\.MainActivity'") -or
    !($info -match "^targetSdkVersion:'36'") -or !($info -match "^sdkVersion:'24'")) {
  throw 'Unexpected activity or Android SDK levels.'
}
if ($info -match 'application-debuggable|android\.permission\.(SYSTEM_ALERT_WINDOW|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE)') {
  throw 'Debuggable build or excess permissions.'
}
$xml = & $aapt dump xmltree $path AndroidManifest.xml
if ($LASTEXITCODE -ne 0 -or !($xml -match 'android:allowBackup\(.*\)=\(type 0x12\)0x0$') -or
    ($xml -match 'android:(usesCleartextTraffic|debuggable)\(.*\)=\(type 0x12\)0x(?!0$)')) {
  throw 'Check backup, cleartext and debugging flags.'
}
Write-Output "APK verified  versionCode=$ExpectedVersionCode  SHA256=$hash"
if ($CheckPhone) {
  $adb = Join-Path $sdk 'platform-tools\adb.exe'
  function Read-UsbDeviceValue([string[]]$Arguments) {
    $result = & $adb -d shell @Arguments
    if ($LASTEXITCODE -ne 0 -or !$result) { throw 'Connect exactly one authorized USB test phone with the pilot APK installed.' }
    return ($result -join ' ').Trim()
  }
  if ((Read-UsbDeviceValue @('getprop','ro.kernel.qemu','0')) -eq '1') { throw 'Physical phone required.' }
  $api = Read-UsbDeviceValue @('getprop','ro.build.version.sdk')
  if ([int]$api -lt 24) { throw 'Unsupported Android version.' }
  $installed = Read-UsbDeviceValue @('pm','path',$package)
  if ($installed -notmatch '^package:(/[-A-Za-z0-9_./=~+]+/base\.apk)$') { throw 'Expected one standalone APK.' }
  $digest = Read-UsbDeviceValue @('toybox','sha256sum',$Matches[1])
  if (($digest -split '\s+')[0] -ne $hash) { throw 'Installed APK differs from the reviewed file.' }
  Write-Output "Installed APK matches  Android API=$api"
}
