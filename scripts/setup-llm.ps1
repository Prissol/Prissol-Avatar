$ErrorActionPreference = "Stop"

Write-Host "`n=== JARVIS LLM Setup ===" -ForegroundColor Cyan

$ollama = Get-Command ollama -ErrorAction SilentlyContinue
if (-not $ollama) {
    Write-Host "Ollama not installed. Install: winget install Ollama.Ollama" -ForegroundColor Yellow
    Write-Host "Or use Groq cloud only — set GROQ_API_KEY in backend/.env" -ForegroundColor Yellow
    exit 1
}

if (-not (Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue)) {
    Write-Host "Starting Ollama..." -ForegroundColor Cyan
    Start-Process -WindowStyle Minimized -FilePath "ollama" -ArgumentList "serve"
    Start-Sleep -Seconds 4
}

Write-Host "`nInstalled models:" -ForegroundColor Green
ollama list

$hasGemma = ollama list 2>&1 | Select-String "gemma3:1b"
$hasLlama32 = ollama list 2>&1 | Select-String "llama3.2:3b"

if (-not $hasGemma -and -not $hasLlama32) {
    Write-Host "`nPulling recommended fast model (gemma3:1b)..." -ForegroundColor Cyan
    ollama pull gemma3:1b
}

Write-Host "`nOptional upgrade for better Urdu (llama3.2:3b, ~2 GB):" -ForegroundColor Yellow
Write-Host "  ollama pull llama3.2:3b" -ForegroundColor Gray
Write-Host "  Then set LLM_MODEL=llama3.2:3b in backend/.env" -ForegroundColor Gray

Write-Host "`nOptional Groq cloud backup (free, fast):" -ForegroundColor Yellow
Write-Host "  1. Get key: https://console.groq.com" -ForegroundColor Gray
Write-Host "  2. Add GROQ_API_KEY=gsk_... to backend/.env" -ForegroundColor Gray

Write-Host "`nDone. Restart backend: .\scripts\start-backend.ps1" -ForegroundColor Green
Write-Host "Check status: http://localhost:8091/health`n" -ForegroundColor Green
