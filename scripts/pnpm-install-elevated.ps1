# Run pnpm install with elevation when Windows locks pnpm-lock.yaml (EPERM rename).
# Usage (from repo root, in a normal PowerShell):
#   powershell -ExecutionPolicy Bypass -File .\scripts\pnpm-install-elevated.ps1
$repo = Split-Path $PSScriptRoot -Parent
$inner = @"
Set-Location '$repo'
`$lock = Join-Path '$repo' 'pnpm-lock.yaml'
if (Test-Path `$lock) {
  takeown /f `$lock | Out-Null
  icacls `$lock /grant "`${env:USERNAME}:F" | Out-Null
}
npx --yes pnpm@12.9.1 install
exit `$LASTEXITCODE
"@
$tmp = Join-Path $env:TEMP "zynon-pnpm-elevated.ps1"
Set-Content -Path $tmp -Value $inner -Encoding UTF8
$p = Start-Process -FilePath powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$tmp`"" -Wait -PassThru
exit $p.ExitCode
