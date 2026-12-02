# Builds the one AZAD MOVE APK (passenger + driver modes), signed with the release key.
#   powershell -File apps/passenger/scripts/build-apk.ps1 [-ApiUrl https://...]
# Needs:
#   - the release key in ~/.azadmove-signing/signing.properties (never in Git)
#   - google-services.json in apps/passenger (Firebase phone verification)
#   - on Windows: long paths switched on (LongPathsEnabled = 1) and the Android
#     SDK's CMake 3.31.6 (see plugins/withShortNativeBuildDir.js)
# Output: apps/passenger/dist/azad-move.apk
param([string]$ApiUrl = 'https://azadmove-production.up.railway.app')
$ErrorActionPreference = 'Stop'
$app = Split-Path $PSScriptRoot -Parent
Set-Location $app

if (-not $ApiUrl.StartsWith('https://')) { throw 'The release APK only talks to an HTTPS server.' }
$signing = if ($env:AZADMOVE_SIGNING_PROPERTIES) { $env:AZADMOVE_SIGNING_PROPERTIES } else { "$env:USERPROFILE\.azadmove-signing\signing.properties" }
if (-not (Test-Path $signing)) { throw "Release signing file not found: $signing" }
$long = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name LongPathsEnabled -ErrorAction SilentlyContinue).LongPathsEnabled
if ($long -ne 1) { throw 'Windows long paths are off. In an administrator PowerShell run: New-ItemProperty -Path HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force' }

$env:AZAD_RELEASE = '1'
$env:EXPO_PUBLIC_API_URL = $ApiUrl   # takes precedence over .env
$env:NODE_ENV = 'production'

npx expo prebuild --platform android --clean --no-install
if ($LASTEXITCODE -ne 0) { throw 'expo prebuild failed' }

Push-Location android
try {
  # real phones (arm64, older armv7) and the x86_64 emulator; 32-bit x86 is left out
  .\gradlew.bat assembleRelease --no-daemon '-PreactNativeArchitectures=armeabi-v7a,arm64-v8a,x86_64'
  if ($LASTEXITCODE -ne 0) { throw 'gradle assembleRelease failed' }
} finally { Pop-Location }

New-Item -ItemType Directory -Force dist | Out-Null
Copy-Item android\app\build\outputs\apk\release\app-release.apk dist\azad-move.apk -Force
Get-Item dist\azad-move.apk | Select-Object FullName, Length
