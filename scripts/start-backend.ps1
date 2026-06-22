$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $root "backend"
$venvPython = Join-Path $backendDir ".venv\Scripts\python.exe"

function Test-PortListening([int]$Port) {
    return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-ForPort([int]$Port, [int]$Seconds = 30) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-PortListening $Port) { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

if (-not (Test-Path $backendDir)) {
    Write-Host "Backend folder not found: $backendDir" -ForegroundColor Red
    exit 1
}

if (-not (Test-Path $venvPython)) {
    Write-Host "Creating backend virtual environment with Python 3.11..." -ForegroundColor Cyan
    Push-Location $backendDir
    py -3.11 -m venv .venv
    .\.venv\Scripts\python.exe -m pip install --upgrade pip
    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    Pop-Location
}

if (-not (Test-PortListening 11434)) {
    $ollama = Get-Command ollama -ErrorAction SilentlyContinue
    if ($ollama) {
        Write-Host "Starting Ollama service..." -ForegroundColor Cyan
        Start-Process -WindowStyle Minimized -FilePath "ollama" -ArgumentList "serve"
        Wait-ForPort 11434 10 | Out-Null
    } else {
        Write-Host "Ollama not found. Backend will still run, but Llama responses may fall back to rules." -ForegroundColor Yellow
    }
}

if (Test-PortListening 8091) {
    Write-Host "Backend already running on http://127.0.0.1:8091" -ForegroundColor Green
    exit 0
}

Write-Host "Starting backend on http://127.0.0.1:8091 ..." -ForegroundColor Cyan
Push-Location $backendDir
& $venvPython -m uvicorn main:app --port 8091
Pop-Location
