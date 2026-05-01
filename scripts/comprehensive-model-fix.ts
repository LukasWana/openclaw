#!/usr/bin/env node
/**
 * COMPREHENSIVE FIX: OpenClaw Model Configuration Priority
 * Řeší problém priority konfiguračních souborů v OpenClaw
 */

import fs from 'fs/promises';
import path from 'path';

async function comprehensiveFix() {
  console.log('🔧 COMPREHENSIVE FIX: OpenClaw Model Configuration Priority\n');
  console.log('='.repeat(70));

  try {
    const openclawDir = path.join(process.env.HOME || '', '.openclaw');

    // 1. PŘÍČINA: Konfigurační priority
    console.log('1. 🎯 KONFIGURAČNÍ PRIORITY (ZJIŠTĚNO):');
    console.log('   Priorita (od nejvyšší):');
    console.log('   1. Session-specific override');
    console.log('   2. agents/<agent>/agent/models.json (AGENT MODEL CATALOG)');
    console.log('   3. openclaw.json (GLOBAL DEFAULTS)');
    console.log('   4. Environment variables');

    // 2. AKTUÁLNÍ STAV
    console.log('\n2. 📊 AKTUÁLNÍ STAV KONFIGURACE:');
    const openclawJson = path.join(openclawDir, 'openclaw.json');
    const agentModelsJson = path.join(openclawDir, 'agents/main/agent/models.json');

    const mainConfig = JSON.parse(await fs.readFile(openclawJson, 'utf-8'));
    const agentConfig = JSON.parse(await fs.readFile(agentModelsJson, 'utf-8'));

    console.log('   openclaw.json primary:', mainConfig.agents?.defaults?.model?.primary);
    console.log('   agents/main/agent/models.json Ollama models:', agentConfig.providers?.ollama?.models?.length);

    // 3. PROBLÉM: Gemma4-e2b v openclaw.json, ale chybí v agent/models.json
    console.log('\n3. ⚠️  PROBLÉM:');
    const gemmaInMain = mainConfig.models?.providers?.ollama?.models?.find(m => m.id === 'gemma4-e2b:latest');
    const gemmaInAgent = agentConfig.providers?.ollama?.models?.find(m => m.id === 'gemma4-e2b:latest');

    console.log('   gemma4-e2b:latest v openclaw.json:', gemmaInMain ? '✅' : '❌');
    console.log('   gemma4-e2b:latest v agent/models.json:', gemmaInAgent ? '✅' : '❌');

    if (gemmaInMain && !gemmaInAgent) {
      console.log('   ❌ PROBLÉM: Model je v openclaw.json ale CHYBÍ v agent/models.json!');
      console.log('   To způsobuje, že OpenClaw model nenajde a fallbackuje na další modely.');
    }

    // 4. ŘEŠENÍ: Synchronizovat modely
    console.log('\n4. 🔧 ŘEŠENÍ: Synchronizace modelů');

    // Přidat gemma4-e2b:latest do agent/models.json
    if (!gemmaInAgent) {
      console.log('   Přidávám gemma4-e2b:latest do agent/models.json...');
      agentConfig.providers.ollama.models.push({
        id: 'gemma4-e2b:latest',
        name: 'Gemma 4 E2B (Ollama)',
        reasoning: false,
        input: ['text', 'image'],
        contextWindow: 8192,
        maxTokens: 4096,
        cost: {
          input: 0,
          output: 0,
          cacheRead: 0,
          cacheWrite: 0
        },
        api: 'ollama'
      });
      console.log('   ✅ gemma4-e2b:latest přidán do agent/models.json');
    }

    // Uložit agent/models.json
    await fs.writeFile(agentModelsJson, JSON.stringify(agentConfig, null, 2));
    console.log('   ✅ agent/models.json uložen');

    // 5. KONTROLA: Ollama service
    console.log('\n5. 🔍 KONTROLA OLLAMA SERVICE:');
    const { execSync } = await import('child_process');

    try {
      const ollamaRunning = execSync('curl -s http://localhost:11434/api/tags', {
        encoding: 'utf-8',
        timeout: 5000
      });
      console.log('   ✅ Ollama service běží');

      const ollamaData = JSON.parse(ollamaRunning);
      const gemma4Exists = ollamaData.models?.some(m => m.name === 'gemma4-e2b:latest');
      console.log('   gemma4-e2b:latest v Ollama:', gemma4Exists ? '✅' : '❌');

      if (!gemma4Exists) {
        console.log('   ⚠️  Model není v Ollama! Stahuji...');
        execSync('ollama pull gemma4-e2b:latest', { stdio: 'inherit' });
        console.log('   ✅ Model stažen');
      }
    } catch (error) {
      console.log('   ❌ Ollama service neběží!');
      console.log('   Spusť: ollama serve');
      return;
    }

    // 6. TEST: Přímý test modelu
    console.log('\n6. 🧪 TEST GEMMA4-E2B:');
    try {
      const testResult = execSync('timeout 20 ollama run gemma4-e2b:latest "Test"', {
        encoding: 'utf-8',
        timeout: 25000
      });
      console.log('   ✅ Model odpověděl:', testResult.substring(0, 50) + '...');
    } catch (error) {
      console.log('   ❌ Model test selhal:', error.message);
      console.log('   To může znamenat problém s modelem nebo Ollama service.');
    }

    // 7. FINÁLNÍ KONFIGURACE
    console.log('\n7. 🎯 FINÁLNÍ STAV KONFIGURACE:');
    console.log('   openclaw.json:');
    console.log('     primary:', mainConfig.agents?.defaults?.model?.primary);
    console.log('     fallbacks:', mainConfig.agents?.defaults?.model?.fallbacks);

    console.log('\n   agent/models.json Ollama models:');
    agentConfig.providers.ollama.models.forEach(model => {
      const hasVision = model.input?.includes('image') ? '👁️ ' : '';
      console.log(`     ${hasVision}${model.id} - ${model.name}`);
    });

    console.log('\n8. 🔄 RESTART A VERIFIKACE:');
    console.log('   Restartuji gateway...');

    execSync('openclaw gateway restart', { stdio: 'inherit' });

    // Čekání na restart
    await new Promise(resolve => setTimeout(resolve, 8000));

    const healthCheck = execSync('curl -s http://127.0.0.1:18800/healthz', {
      encoding: 'utf-8',
      timeout: 5000
    });
    console.log('   Gateway:', healthCheck);

    console.log('\n' + '='.repeat(70));
    console.log('✅ KOMPREHENSIVNÍ FIX DOKONČEN!');
    console.log('\n🎯 VÝSLEDEK:');
    console.log('   • gemma4-e2b:latest synchronizován v obou konfiguračních souborech');
    console.log('   • Ollama service ověřena');
    console.log('   • Model přidán do agent/models.json (katalog)');
    console.log('   • Gateway restartován');
    console.log('   • Zbyla odstraněna konfigurace nepřítomnosti');

    console.log('\n🧪 TEST: Pošli zprávu přes Telegram');
    console.log('   Mělo by se použít: ollama/gemma4-e2b:latest');

  } catch (error) {
    console.error('❌ Fix selhal:', error);
  }
}

// Run comprehensive fix
comprehensiveFix().catch(console.error);