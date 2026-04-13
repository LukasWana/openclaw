#!/bin/bash
# Testovací script pro OpenClaw integraci

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

echo "🧪 OpenClaw Integration Test"
echo "================================"
echo ""

# 1. Test instalace
echo "📦 Step 1: Checking installation..."
cd "$PROJECT_DIR"

if [ ! -d "node_modules" ]; then
    echo "❌ node_modules not found. Running npm install..."
    npm install
fi

echo "✅ Dependencies installed"
echo ""

# 2. Test fontů
echo "🔤 Step 2: Checking fonts..."
if [ ! -d "assets/fonts" ]; then
    echo "❌ Fonts not found. Creating CDN fallback..."
    npm run fonts:cdn
fi

echo "✅ Fonts ready"
echo ""

# 3. Test unit testů
echo "🧪 Step 3: Running unit tests..."
npm run test:unit

echo ""
echo "✅ Unit tests passed"
echo ""

# 4. Test Telegram triggeru
echo "📱 Step 4: Testing Telegram trigger..."

# Test 1: Auto-generated brief
echo "   Test 1: Auto-generated brief"
node telegram.ts testbrand --preview

echo ""
echo "✅ Telegram trigger (auto brief) passed"
echo ""

# Test 2: S vlastním briefem
echo "   Test 2: Custom brief"
node telegram.ts testbrand --brief=./campaigns/test-campaign.json --preview

echo ""
echo "✅ Telegram trigger (custom brief) passed"
echo ""

# 5. Test integračního testu
echo "🔄 Step 5: Running integration tests..."
npm run test:integration

echo ""
echo "✅ Integration tests passed"
echo ""

# 6. Výsledek
echo "================================"
echo "🎉 All OpenClaw integration tests passed!"
echo ""
echo "Brand Campaign Generator is ready for use:"
echo "  - Telegram trigger: working ✅"
echo "  - Unit tests: passing ✅"
echo "  - Integration tests: passing ✅"
echo "  - Dependencies: installed ✅"
echo "  - Fonts: ready ✅"
echo ""
echo "Usage:"
echo "  /campaign testbrand"
echo "  /campaign testbrand --format=meta_feed --preview"
echo "  /campaign testbrand --brief=./campaigns/test-campaign.json"
echo ""
