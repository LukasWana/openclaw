# Testovací script pro OpenClaw integraci (Windows PowerShell)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectDir = Split-Path -Parent $ScriptDir

Write-Host "🧪 OpenClaw Integration Test" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

# 1. Test instalace
Write-Host "📦 Step 1: Checking installation..." -ForegroundColor Yellow
Set-Location $ProjectDir

if (-not (Test-Path "node_modules")) {
    Write-Host "❌ node_modules not found. Running npm install..." -ForegroundColor Red
    npm install
}

Write-Host "✅ Dependencies installed" -ForegroundColor Green
Write-Host ""

# 2. Test fontů
Write-Host "🔤 Step 2: Checking fonts..." -ForegroundColor Yellow
if (-not (Test-Path "assets/fonts")) {
    Write-Host "❌ Fonts not found. Creating CDN fallback..." -ForegroundColor Red
    npm run fonts:cdn
}

Write-Host "✅ Fonts ready" -ForegroundColor Green
Write-Host ""

# 3. Test unit testů
Write-Host "🧪 Step 3: Running unit tests..." -ForegroundColor Yellow
npm run test:unit

Write-Host ""
Write-Host "✅ Unit tests passed" -ForegroundColor Green
Write-Host ""

# 4. Test Telegram triggeru
Write-Host "📱 Step 4: Testing Telegram trigger..." -ForegroundColor Yellow

# Test 1: Auto-generated brief
Write-Host "   Test 1: Auto-generated brief" -ForegroundColor Cyan
node telegram.ts testbrand --preview

Write-Host ""
Write-Host "✅ Telegram trigger (auto brief) passed" -ForegroundColor Green
Write-Host ""

# Test 2: S vlastním briefem
Write-Host "   Test 2: Custom brief" -ForegroundColor Cyan
node telegram.ts testbrand --brief=./campaigns/test-campaign.json --preview

Write-Host ""
Write-Host "✅ Telegram trigger (custom brief) passed" -ForegroundColor Green
Write-Host ""

# 5. Test integračního testu
Write-Host "🔄 Step 5: Running integration tests..." -ForegroundColor Yellow
npm run test:integration

Write-Host ""
Write-Host "✅ Integration tests passed" -ForegroundColor Green
Write-Host ""

# 6. Výsledek
Write-Host "================================" -ForegroundColor Cyan
Write-Host "🎉 All OpenClaw integration tests passed!" -ForegroundColor Green
Write-Host ""
Write-Host "Brand Campaign Generator is ready for use:" -ForegroundColor White
Write-Host "  - Telegram trigger: working ✅" -ForegroundColor Green
Write-Host "  - Unit tests: passing ✅" -ForegroundColor Green
Write-Host "  - Integration tests: passing ✅" -ForegroundColor Green
Write-Host "  - Dependencies: installed ✅" -ForegroundColor Green
Write-Host "  - Fonts: ready ✅" -ForegroundColor Green
Write-Host ""
Write-Host "Usage:" -ForegroundColor White
Write-Host "  /campaign testbrand" -ForegroundColor Cyan
Write-Host "  /campaign testbrand --format=meta_feed --preview" -ForegroundColor Cyan
Write-Host "  /campaign testbrand --brief=./campaigns/test-campaign.json" -ForegroundColor Cyan
Write-Host ""
