# One-click launcher for the MyJarvis DEV build INSIDE the WAE desktop shell.
#
# It builds the latest desktop UI to a STATIC bundle and loads that in the shell
# (the shell's designed content-dir mode). We deliberately do NOT point the shell
# at the `vmz dev` URL: the dev server's live-reload/serve-host respawn pushes
# continuous reloads into the WebView, which shows up as the window flickering
# back to the initial state.
#
# Distinct from the globally installed MyJarvis.exe: amber icon + dev build path.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File launch-dev.ps1
$ErrorActionPreference = 'Stop'

$repo = Split-Path $PSScriptRoot -Parent
$pkg  = Join-Path $repo 'projects\packages\my-jarvis-desktop-ui'
$vmz  = Join-Path $pkg 'node_modules\.bin\vmz.cmd'
$app  = Join-Path $pkg 'dist\app'

# 1. Build the latest UI into the static content dir the shell serves.
if (-not (Test-Path $vmz)) { Write-Error "vmz not found: $vmz"; exit 1 }
Push-Location $pkg
try {
    & $vmz build . --release --profile desktop
    if ($LASTEXITCODE -ne 0) { Write-Error 'desktop UI build failed'; exit 1 }
} finally { Pop-Location }
if (-not (Test-Path (Join-Path $app 'index.html'))) {
    Write-Error "build did not produce $app\index.html"; exit 1
}

# 2. Ensure the loopback runtime (MJ-Cloud jarvis-runtime) is serving :8080 so
#    mj.* dispatch returns real data. Best-effort: without it the shell runs and
#    honestly reports the runtime as unreachable.
function Test-Port([int]$p) {
    try {
        $c = New-Object System.Net.Sockets.TcpClient
        $c.Connect('127.0.0.1', $p)
        $c.Close()
        return $true
    } catch { return $false }
}
$cloud = Join-Path (Split-Path $repo -Parent) 'MJ-Cloud'
$runtimeExe = @(
    (Join-Path $cloud 'target\debug\jarvis-runtime.exe'),
    (Join-Path $cloud 'target\release\jarvis-runtime.exe')
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($runtimeExe -and -not (Test-Port 8080)) {
    $env:MJ_BIND = '127.0.0.1:8080'
    $env:MJ_DATA_DIR = Join-Path $env:LOCALAPPDATA 'MyJarvis\dev-data'
    Start-Process -FilePath $runtimeExe -WorkingDirectory $cloud -WindowStyle Minimized
    $deadline = (Get-Date).AddSeconds(30)
    while (-not (Test-Port 8080)) {
        if ((Get-Date) -gt $deadline) { break }
        Start-Sleep -Milliseconds 400
    }
}

# 3. Locate the WAE shell binary (dev build preferred, installed exe as fallback).
$shell = @(
    (Join-Path $repo 'target\debug\jarvis-desktop-shell.exe'),
    (Join-Path $repo 'target\release\jarvis-desktop-shell.exe'),
    (Join-Path $repo 'dist\MyJarvis\MyJarvis.exe')
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $shell) {
    Write-Error 'WAE shell not built. Run: cargo build -p jarvis-desktop-shell'
    exit 1
}

# 4. Launch the shell in content-dir mode (static UI, stable). Do NOT set MJ_UI_URL.
$env:MJ_UI_DIR = $app
Start-Process -FilePath $shell -WorkingDirectory $repo
