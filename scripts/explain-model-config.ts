#!/usr/bin/env node
/**
 * OpenClaw Model Configuration Structure
 * Dokumentace kde se definují modely v OpenClaw
 */

import fs from 'fs/promises';
import path from 'path';

async function explainModelConfig() {
  console.log('📍 KDE SE DEFINUJÍ MODELY V OPENCLAW\n');
  console.log('='.repeat(70));

  const openclawDir = path.join(process.env.HOME || '', '.openclaw');

  try {
    // 1. HLAVNÍ KONFIGURACE
    console.log('1. 🏠 HLAVNÍ KONFIGURACE (~/.openclaw/openclaw.json)');
    console.log('   ' + '─'.repeat(60));

    const mainConfigPath = path.join(openclawDir, 'openclaw.json');
    const mainConfig = JSON.parse(await fs.readFile(mainConfigPath, 'utf-8'));

    console.log('   ⭐ agents.defaults.model.primary = "' + mainConfig.agents?.defaults?.model?.primary + '"');
    console.log('   ⭐ agents.defaults.model.fallbacks = ' + JSON.stringify(mainConfig.agents?.defaults?.model?.fallbacks));

    console.log('\n   ✅ Definuje:');
    console.log('   • Primární model pro všechny agenty');
    console.log('   • Fallback modely (pokud primární selže)');
    console.log('   • Globální provider konfigurace');
    console.log('   • API keys a jejich zdroje');

    // 2. AGENT-SPECIFICKÉ MODELY
    console.log('\n2. 🤖 AGENT MODELY (~/.openclaw/agents/main/agent/models.json)');
    console.log('   ' + '─'.repeat(60));

    const agentModelsPath = path.join(openclawDir, 'agents/main/agent/models.json');
    const agentModels = JSON.parse(await fs.readFile(agentModelsPath, 'utf-8'));

    const providerCount = Object.keys(agentModels.providers || {}).length;
    let totalModels = 0;
    for (const provider of Object.values(agentModels.providers || {})) {
      totalModels += (provider as any).models?.length || 0;
    }

    console.log('   📊 ' + providerCount + ' providers, ' + totalModels + ' models');
    console.log('   🏷️  Pro.providers = {');

    for (const [providerId, providerData] of Object.entries(agentModels.providers || {})) {
      const provider = providerData as any;
      const modelCount = provider.models?.length || 0;
      const hasVision = provider.models?.some((m: any) => m.input?.includes('image'));

      console.log('     "' + providerId + '": {');
      console.log('       baseUrl: "' + provider.baseUrl + '"');
      console.log('       models: ' + modelCount + 'x ' + (hasVision ? '✅ (vision)' : ''));

      if (provider.models && provider.models.length > 0) {
        console.log('       Available models:');
        provider.models.forEach((model: any) => {
          const vision = model.input?.includes('image') ? '👁️  vision' : '';
          console.log('         • ' + model.id + ' - ' + model.name + ' ' + vision);
        });
      }
      console.log('     }');
    }
    console.log('   }');

    console.log('\n   ✅ Definuje:');
    console.log('   • Detailní konfiguraci každého modelu');
    console.log('   • Vlastnosti modelů (context window, maxTokens, cost)');
    console.log('   • Input types (text, image, audio)');
    console.log('   • Reasoning capabilities');

    // 3. PŘÍKAZOVÁ ŘÁDKA KONFIGURACE
    console.log('\n3. ⌨️  PŘÍKAZOVÁ ŘÁDKA (CLI)');
    console.log('   ' + '─'.repeat(60));

    console.log('   openclaw config set agents.defaults.model.primary <model-id>');
    console.log('   openclaw config set agents.defaults.model.fallbacks[0] <model-id>');
    console.log('   openclaw models list');
    console.log('   openclaw models test <model-id>');

    console.log('\n   ✅ Přepisuje hodnoty v openclaw.json');

    // 4. ENVIRONMENT VARIABLES
    console.log('\n4. 🔧 ENVIRONMENT VARIABLES');
    console.log('   ' + '─'.repeat(60));

    console.log('   GROQ_API_KEY, ZAI_API_KEY, OPENROUTER_API_KEY, etc.');
    console.log('   OPENCLAW_DEFAULT_MODEL=<model-id>');

    console.log('\n   ✅ Definuje API keys a přepisuje defaultní modely');

    // 5. DIAGRAM
    console.log('\n5. 📊 VZTAHY MEZI KONFIGURACEMI');
    console.log('   ' + '─'.repeat(60));

    console.log('   ┌─────────────────────────────────────────┐');
    console.log('   │ openclaw.json (HLAVNÍ)                  │');
    console.log('   │ ├─ agents.defaults.model.primary         │  ⭐ ZÁKLADNÍ NASTAVENÍ');
    console.log('   │ ├─ agents.defaults.model.fallbacks       │');
    console.log('   │ ├─ models.providers (globální)          │');
    console.log('   │ └─ auth.profiles (API keys)             │');
    console.log('   └──────────────┬──────────────────────────┘');
    console.log('                  │');
    console.log('                  ├── přepisuje →');
    console.log('   ┌───────────────────────────────────────────┐');
    console.log('   │ agents/main/agent/models.json (AGENT)    │');
    console.log('   │ └─ providers (detailní model konfig)     │  ⭐ DETAILY MODELŮ');
    console.log('   └──────────────────────────────────────────┘');
    console.log('                  │');
    console.log('                  ├── používá →');
    console.log('   ┌───────────────────────────────────────────┐');
    console.log('   │ RUNTIME (při běhu)                       │');
    console.log('   │ └─ Načte model priority:                 │  ⭐ AKTUÁLNÍ POUŽITÍ');
    console.log('   │    1. CLI argument                        │');
    console.log('   │    2. Agent config                        │');
    console.log('   │    3. openclaw.json primary               │');
    console.log('   │    4. Fallbacks                           │');
    console.log('   └──────────────────────────────────────────┘');

    // 6. PRIORITY PŘI VÝBĚRU MODELU
    console.log('\n6. 🎯 PRIORITY PŘI VÝBĚRU MODELU (RUNTIME)');
    console.log('   ' + '─'.repeat(60));

    console.log('   1. 🚀 VÝŠÍ PRIORITA: Explicitní volání');
    console.log('      • Příkaz: --model ollama/qwen3-vl:4b');
    console.log('      • Kód: explicitní model selection');

    console.log('   2. ⭐ AGENT KONFIGURACE');
    console.log('      • agents/<agent-id>/agent/models.json');
    console.log('      • Agent-specifické nastavení');

    console.log('   3. 🏠 GLOBÁLNÍ KONFIGURACE');
    console.log('      • agents.defaults.model.primary');
    console.log('      • V openclaw.json');

    console.log('   4. 🔄 FALLBACK MECHANISMUS');
    console.log('      • agents.defaults.model.fallbacks');
    console.log('      • Postupný pokus všechny fallback modely');

    // 7. JAK ZMĚNIT DEFAULTNÍ MODEL
    console.log('\n7. 🔧 JAK ZMĚNIT DEFAULTNÍ MODEL');
    console.log('   ' + '─'.repeat(60));

    console.log('   ⭐ METODA 1: CLI (DOPORUČENO)');
    console.log('      openclaw config set agents.defaults.model.primary ollama/qwen3-vl:4b');
    console.log('      openclaw config set agents.defaults.model.fallbacks[0] groq/llama-4-scout');

    console.log('\n   ⭐ METODA 2: Direkt editace');
    console.log('      # Edit ~/.openclaw/openclaw.json');
    console.log('      # Upravit: agents.defaults.model.primary');

    console.log('\n   ⭐ METODA 3: Environment variable');
    console.log('      export OPENCLAW_DEFAULT_MODEL=ollama/qwen3-vl:4b');

    console.log('\n   ⭐ METODA 4: Agent-specific');
    console.log('      # Edit ~/.openclaw/agents/main/agent/models.json');
    console.log('      # Přidat/úpravit modely v providers');

    // 8. KONTROLA
    console.log('\n8. 🔍 KONTROLA AKTUÁLNÍ KONFIGURACE');
    console.log('   ' + '─'.repeat(60));

    console.log('   openclaw models list              # Vypíše všechny modely');
    console.log('   openclaw config get agents.defaults.model  # Aktuální nastavení');
    console.log('   openclaw doctor                   # Diagnostika konfigurace');
    console.log('   cat ~/.openclaw/openclaw.json | jq .agents.defaults.model');

    console.log('\n' + '='.repeat(70));
    console.log('🎯 SHRNUJÍCÍ: Defaultní model se definuje PRIMÁRNĚ v:');
    console.log('   ~/.openclaw/openclaw.json → agents.defaults.model.primary');
    console.log('\n   ALE detailní konfigurace modelů je v:');
    console.log('   ~/.openclaw/agents/main/agent/models.json → providers.*.models');

  } catch (error) {
    console.error('❌ Chyba při čtení konfigurace:', error);
  }
}

// Spusť vysvětlení
explainModelConfig().catch(console.error);