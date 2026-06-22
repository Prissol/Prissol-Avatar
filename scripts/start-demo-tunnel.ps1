# Run from repo root: .\scripts\start-demo-tunnel.ps1
# Creates a free public HTTPS URL for the kiosk (requires PC to stay on).

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $root "backend"
$frontendDir = Join-Path $root "frontend"
$backendScript = Join-Path $PSScriptRoot "start-backend.ps1"

function Test-PortListening([int]$Port) {
    return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-ForPort([int]$Port, [int]$Seconds = 60) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-PortListening $Port) { return $true }
        Start-Sleep -Seconds 2
    }
    return $false
}

# ── Cloudflared ──────────────────────────────────────────────────────────────
$cloudflared = Get-Command cloudflared -ErrorAction SilentlyContinue
if (-not $cloudflared) {
    Write-Host ""
    Write-Host "cloudflared not found. Install it first:" -ForegroundColor Yellow
    Write-Host "  winget install Cloudflare.cloudflared" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Or use cloud deploy — see DEMO-HOSTING.txt" -ForegroundColor Gray
    exit 1
}

# ── Backend (8091) ─────────────────────────────────────────────────────────
if (-not (Test-PortListening 8091)) {
    Write-Host "Starting backend on :8091 ..." -ForegroundColor Cyan
    Start-Process -WindowStyle Minimized -WorkingDirectory $root -FilePath "powershell.exe" -ArgumentList "-ExecutionPolicy","Bypass","-File",$backendScript
    if (-not (Wait-ForPort 8091)) {
        Write-Host "Backend failed to start on port 8091" -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "Backend already running on :8091" -ForegroundColor Green
}

# ── Frontend (3000) ─────────────────────────────────────────────────────────
if (-not (Test-PortListening 3000)) {
    Write-Host "Starting frontend on :3000 ..." -ForegroundColor Cyan
    Start-Process -WindowStyle Minimized -WorkingDirectory $frontendDir -FilePath "cmd.exe" -ArgumentList "/c","npm run dev"
    if (-not (Wait-ForPort 3000)) {
        Write-Host "Frontend failed to start on port 3000" -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "Frontend already running on :3000" -ForegroundColor Green
}

Write-Host ""
Write-Host "Local:  http://localhost:3000" -ForegroundColor Green
Write-Host ""
Write-Host "Opening public demo tunnel (HTTPS) ..." -ForegroundColor Cyan
Write-Host "Share the trycloudflare.com URL below with your client." -ForegroundColor Yellow
Write-Host "Keep this window open — closing it stops the demo." -ForegroundColor Yellow
Write-Host ""

& cloudflared tunnel --url http://localhost:3000
