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

function Stop-PortProcess([int]$Port) {
    $pids = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($pid in $pids) {
        Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "Restarting Prissol kiosk (clean frontend cache)..." -ForegroundColor Cyan

Stop-PortProcess 3000
Start-Sleep -Seconds 1

Push-Location $frontendDir
npm run clean | Out-Host
Pop-Location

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

Write-Host "Starting frontend on http://localhost:3000 ..." -ForegroundColor Cyan
Push-Location $frontendDir
npm run dev
Pop-Location
