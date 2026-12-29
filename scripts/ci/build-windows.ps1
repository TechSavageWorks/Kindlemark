# Builds Kindlemark.exe the way a release does and puts it in dist/. Needs Rust (stable, MSVC), the Visual Studio
# C++ build tools and curl.exe; the V8 and Skia libraries are downloaded ready-made, so nothing else is compiled.
$ErrorActionPreference = 'Stop'
$root = Split-Path (Split-Path $PSScriptRoot)
Push-Location (Join-Path $root 'native')
try { & .\build.ps1; if ($LASTEXITCODE) { throw "the build failed ($LASTEXITCODE)" } } finally { Pop-Location }
New-Item -ItemType Directory -Force (Join-Path $root 'dist') | Out-Null
Copy-Item (Join-Path $root 'native/target/release/Kindlemark.exe') (Join-Path $root 'dist/Kindlemark.exe') -Force
$exe = Get-Item (Join-Path $root 'dist/Kindlemark.exe')
"Built $($exe.FullName): $([math]::Round($exe.Length / 1MB, 1)) MB, version $($exe.VersionInfo.ProductVersion)"
