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
param([string]$RuntimeExe = $env:MJ_RUNTIME_EXE)
$ErrorActionPreference = 'Stop'
$logDir = Join-Path $env:LOCALAPPDATA 'MyJarvis'
New-Item -Path $logDir -ItemType Directory -Force | Out-Null
$log = Join-Path $logDir 'dev-launch.log'
trap {
    $message = $_.Exception.Message
    Add-Content -LiteralPath $log -Value $message
    (New-Object -ComObject WScript.Shell).Popup("$message`n`n$log", 30, 'MyJarvis Dev', 16) | Out-Null
    exit 1
}

$repo = Split-Path $PSScriptRoot -Parent
$pkg  = Join-Path $repo 'projects\packages\my-jarvis-desktop-ui'
$vmz  = Join-Path $pkg 'node_modules\.bin\vmz.cmd'
$app  = Join-Path $pkg 'dist\app'

# 1. Build the latest UI into the static content dir the shell serves.
if (-not (Test-Path $vmz)) { Write-Error "vmz not found: $vmz"; exit 1 }
Push-Location $pkg
try {
    # The SDK and its contract are workspace packages with compiled exports.
    if (-not (Test-Path (Join-Path $pkg '..\my-jarvis-sdk\dist\index.js')) -or
        -not (Test-Path (Join-Path $pkg '..\my-jarvis-types\dist\index.js'))) {
        & pnpm.cmd --filter '@my-jarvis/desktop...' -r run build | Out-File $log
        if ($LASTEXITCODE -ne 0) { throw 'Could not build the desktop dependencies.' }
    }
    & $vmz build . --release --profile desktop | Out-File $log
    if ($LASTEXITCODE -ne 0) { Write-Error 'desktop UI build failed'; exit 1 }
} finally { Pop-Location }
if (-not (Test-Path (Join-Path $app 'index.html'))) {
    Write-Error "build did not produce $app\index.html"; exit 1
}

# 2. Start the optional local host specified by the development shortcut so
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
if ($RuntimeExe -and (Test-Path -LiteralPath $RuntimeExe) -and -not $env:MJ_RUNTIME_URL -and -not (Test-Port 8080)) {
    $hostDir = Split-Path $RuntimeExe -Parent
    $env:MJ_BIND = '127.0.0.1:8080'
    $env:MJ_DATA_DIR = Join-Path $env:LOCALAPPDATA 'MyJarvis\dev-data'
    Start-Process -FilePath $RuntimeExe -WorkingDirectory $hostDir -WindowStyle Hidden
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
Remove-Item Env:MJ_UI_URL -ErrorAction SilentlyContinue
$env:MJ_UI_DIR = $app
Start-Process -FilePath $shell -WorkingDirectory $repo -RedirectStandardError (Join-Path $logDir 'dev-shell.log')
