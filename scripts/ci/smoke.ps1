# Runs a finished Kindlemark.exe through scripts/ci/smoke.js with its window hidden and checks what it did.
param([string]$Exe = 'dist/Kindlemark.exe')
$ErrorActionPreference = 'Stop'
$out = Join-Path (Resolve-Path dist).Path 'smoke'
Remove-Item -Recurse -Force $out -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$out/data" | Out-Null
# Start with sound off: a hidden run plays nothing anyway, and the game then skips its sound work.
[IO.File]::WriteAllText("$out/data/storage.json", '{"kindlemark.mute":"1","kindlemark.update.auto":"0"}')
$p = Start-Process (Resolve-Path $Exe).Path -ArgumentList '--eval', (Resolve-Path scripts/ci/smoke.js).Path, '--hidden', '--size', '1280x800', '--scale', '1', '--data', "$out/data", '--log', "$out/smoke.log", '--timeout', '240', '--', ($out -replace '\\', '/') -PassThru
if (-not $p.WaitForExit(300000)) { $p.Kill(); Get-Content "$out/smoke.log" -ErrorAction SilentlyContinue; throw 'Kindlemark did not finish the steps in 5 minutes' }
if (-not (Test-Path "$out/smoke.out")) { Get-Content "$out/smoke.log" -ErrorAction SilentlyContinue; throw "Kindlemark wrote no result (exit code $($p.ExitCode))" }
$log = Get-Content "$out/smoke.out" -Raw
Write-Host $log
if ($log -notmatch '(?m)^result: ok') { Get-Content "$out/smoke.log" -ErrorAction SilentlyContinue; throw 'A step failed' }
if ($log -match '(?m): false\s*$') { throw 'A step did not do what it should' }
if ($log -notmatch '(?m)^errors: 0') { throw 'The game reported errors' }
foreach ($f in 'smoke-title.png', 'smoke-town.png') { if ((Get-Item "$out/$f").Length -lt 50000) { throw "$f is missing or nearly empty" } }
Write-Host 'Smoke test passed.'
