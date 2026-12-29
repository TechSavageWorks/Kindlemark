# Builds Kindlemark.exe.
#   .\build.ps1              release build  -> target\release\Kindlemark.exe
#   .\build.ps1 debug        debug build    -> target\debug\Kindlemark.exe
#   .\build.ps1 release -Run --dev ..\src   build, then run with the arguments that follow -Run
# The v8 crate's build script makes a directory symlink target\<profile>\build\gn_root, which fails without
# the Windows symlink privilege (os error 1314). A junction needs no privilege, so this script makes one first.
param([ValidateSet('release', 'debug')][string]$Configuration = 'release', [switch]$Run)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$profileName = $Configuration; $Debug = $Configuration -eq 'debug'; $Rest = $args

# Cargo.lock is used exactly as it is (--locked). After changing Cargo.toml, run `cargo update --workspace` first.
$meta = cargo metadata --format-version 1 --locked | ConvertFrom-Json
if (-not $meta) { throw 'cargo metadata --locked failed. If Cargo.toml changed, run: cargo update --workspace' }
$v8 = $meta.packages | Where-Object { $_.name -eq 'v8' } | Select-Object -First 1
if (-not $v8) { throw 'The v8 crate is not in cargo metadata.' }
$v8Dir = Split-Path $v8.manifest_path -Parent
$targetDir = $meta.target_directory
$buildDir = Join-Path $targetDir "$profileName\build"
$link = Join-Path $buildDir 'gn_root'
New-Item -ItemType Directory -Force $buildDir | Out-Null
$item = Get-Item $link -ErrorAction SilentlyContinue
if ($item -and $item.Target -and ($item.Target -ne $v8Dir)) { cmd /c rmdir "$link" | Out-Null; $item = $null }
if (-not $item) { cmd /c mklink /J "$link" "$v8Dir" | Out-Null; Write-Host "junction $link -> $v8Dir" }

$cargoArgs = @('build', '--locked')
if (-not $Debug) { $cargoArgs += '--release' }
cargo @cargoArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$exe = Join-Path $targetDir "$profileName\Kindlemark.exe"
Write-Host "built $exe"
if ($Run) { & $exe @Rest; exit $LASTEXITCODE }
