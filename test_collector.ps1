# Run with PowerShell from the project root. No game files are needed.
$ErrorActionPreference = 'Stop'
$root = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
$sv = "$root/Account/Test [1]/SavedVariables"
New-Item -ItemType Directory -Path $sv | Out-Null
foreach ($addon in 'ForeverLink','Auctionator','DungeonsForeverProf','ProfessionsForever','Unknown') {
    Set-Content -LiteralPath "$sv/$addon.lua" -Value $addon
}
Set-Content -LiteralPath "$sv/ForeverLink.lua.bak" -Value 'old'
foreach ($name in 'A','B') {
    $path = "$root/Account/Test [1]/PvE/$name/SavedVariables"
    New-Item -ItemType Directory -Path $path | Out-Null
    Set-Content -LiteralPath "$path/ForeverLink.lua" -Value $name
}
$text = [IO.File]::ReadAllText((Resolve-Path 'Collect-WowMoney.cmd'))
$job = [scriptblock]::Create(($text -split '# BEGIN-WOWMONEY',3)[2])
foreach ($run in 1,2) {
    & $job -AccountRoot "$root/Account" -Destination "$root/Out" -NoOpen
    $folders = @(Get-ChildItem -LiteralPath "$root/Out" -Directory)
    if ($folders.Count -ne $run) { throw 'Snapshot reused' }
    $out = @(Get-ChildItem -LiteralPath $folders[0].FullName)
    if ($out.Count -ne 6 -or !(Test-Path -LiteralPath "$sv/ForeverLink.lua")) { throw 'Unexpected file count' }
    if ((Get-Content -LiteralPath $out.FullName | Sort-Object) -join ',' -ne 'A,Auctionator,B,DungeonsForeverProf,ForeverLink,ProfessionsForever') {
        throw 'Unexpected contents'
    }
    Start-Sleep -Milliseconds 50
}
