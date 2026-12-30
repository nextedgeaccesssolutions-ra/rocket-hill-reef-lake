# Copies Ether journal files from Chrome's default Downloads folder to Documents\Ether-Journal.
# Run manually: powershell -ExecutionPolicy Bypass -File .\copy-journal.ps1
param(
  [string]$Source = (Join-Path $env:USERPROFILE 'Downloads\Ether-Journal'),
  [string]$Destination = (Join-Path $env:USERPROFILE 'Documents\Ether-Journal')
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $Source)) {
  Write-Host "No journal downloads found in $Source"
  exit 0
}
New-Item -ItemType Directory -Force -Path $Destination | Out-Null
$count = 0
Get-ChildItem -LiteralPath $Source -File | Where-Object { $_.Extension -in '.png', '.json' } | ForEach-Object {
  $target = Join-Path $Destination $_.Name
  if (-not (Test-Path -LiteralPath $target)) {
    Copy-Item -LiteralPath $_.FullName -Destination $target
    $count++
  }
}
Write-Host "Copied $count journal files to $Destination"
