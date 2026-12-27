@echo off
setlocal DisableDelayedExpansion
set "WM_SELF=%~f0"
powershell.exe -NoLogo -NoProfile -Command "$text=[IO.File]::ReadAllText($env:WM_SELF); & ([scriptblock]::Create(($text -split '# BEGIN-WOWMONEY',3)[2]))"
if errorlevel 1 echo Collection failed. Original files were not modified.
pause
exit /b
# BEGIN-WOWMONEY
param([string]$AccountRoot, [string]$Destination, [switch]$NoOpen)
$ErrorActionPreference = 'Stop'
if (!$AccountRoot) {
  $AccountRoot = Join-Path ${env:ProgramFiles(x86)} 'World of Warcraft\_forever_\WTF\Account'
}
if (!(Test-Path -LiteralPath $AccountRoot -PathType Container)) {
  $AccountRoot = (Read-Host 'Paste your WoW _forever_\WTF\Account folder path').Trim('" ')
}
$accounts = @(Get-ChildItem -LiteralPath $AccountRoot -Directory | Where-Object {
  Test-Path -LiteralPath (Join-Path $_.FullName 'SavedVariables') -PathType Container
})
if (!$accounts.Count) { throw 'No account found. Log in and /reload first.' }
$choice = 1
if ($accounts.Count -gt 1) {
  for ($i=0; $i -lt $accounts.Count; $i++) { Write-Host ($i+1) $accounts[$i].Name }
  $choice = [int](Read-Host 'Select ONE account number')
  if ($choice -lt 1 -or $choice -gt $accounts.Count) { throw 'Invalid account.' }
}
$account = $accounts[$choice-1].FullName
$sv = Join-Path $account 'SavedVariables'
$files = [ordered]@{}
foreach ($name in 'Auctionator','DungeonsForeverProf','ProfessionsForever','ForeverLink') {
  $source = Join-Path $sv "$name.lua"
  if (Test-Path -LiteralPath $source -PathType Leaf) { $files["$name.lua"] = $source }
  else { Write-Host "Missing (optional): $name.lua" }
}
if ($files.Contains('ForeverLink.lua')) {
  $n = 0
  foreach ($realm in Get-ChildItem -LiteralPath $account -Directory) {
    if ($realm.Name -eq 'SavedVariables') { continue }
    foreach ($char in Get-ChildItem -LiteralPath $realm.FullName -Directory) {
      $source = Join-Path $char.FullName 'SavedVariables\ForeverLink.lua'
      if (Test-Path -LiteralPath $source -PathType Leaf) {
        $n++
        $files["ForeverLink-$n.lua"] = $source
      }
    }
  }
}
if (!$files.Count) { throw 'No supported .lua files. Backups are skipped.' }
if (!$Destination) { $Destination = Join-Path $env:USERPROFILE 'WowMoney' }
$folder = Join-Path $Destination (Get-Date -Format 'yyyyMMdd-HHmmss-fff')
New-Item -ItemType Directory -Path $folder | Out-Null
foreach ($entry in $files.GetEnumerator()) {
  Copy-Item -LiteralPath $entry.Value -Destination (Join-Path $folder $entry.Key)
  Write-Host "Copied" $entry.Key
}
Write-Host "Select all files in: $folder"
if (!$NoOpen) { Start-Process explorer.exe -ArgumentList ('"' + $folder + '"') }
