$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$frontendDir = Join-Path $root "frontend"
$backendScript = Join-Path $PSScriptRoot "start-backend.ps1"

function Test-PortListening([int]$Port) {
    return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-ForPort([int]$Port, [int]$Seconds = 45) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-PortListening $Port) { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

if (-not (Test-PortListening 8091)) {
    Write-Host "Starting backend..." -ForegroundColor Cyan
    Start-Process -WorkingDirectory $root -FilePath "powershell.exe" -ArgumentList "-NoExit","-ExecutionPolicy","Bypass","-File",$backendScript
    if (-not (Wait-ForPort 8091)) {
        Write-Host "Backend failed to start on port 8091" -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "Backend already running on http://127.0.0.1:8091" -ForegroundColor Green
}

if (Test-PortListening 3000) {
    Write-Host "Frontend already running on http://localhost:3000" -ForegroundColor Green
    Write-Host "If you see loading/webpack errors, run: .\scripts\restart-kiosk.ps1" -ForegroundColor Yellow
    exit 0
}

Write-Host "Starting frontend (clean cache) on http://localhost:3000 ..." -ForegroundColor Cyan
Push-Location $frontendDir
npm run dev:clean
Pop-Location
