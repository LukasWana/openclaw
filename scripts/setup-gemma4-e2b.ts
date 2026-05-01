#!/usr/bin/env node
/**
 * Configure gemma4-e2b:latest as Default Model
 * Setup Google Gemma4-E2B as the new default model for all use cases
 */

import fs from 'fs/promises';
import path from 'path';
import { execSync } from 'child_process';

async function setupGemma4E2B() {
  console.log('🚀 Nastavuji gemma4-e2b:latest jako nový defaultní model\n');
  console.log('='.repeat(70));

  try {
    const configPath = path.join(process.env.HOME || '', '.openclaw', 'openclaw.json');
    const configContent = await fs.readFile(configPath, 'utf-8');
    const config = JSON.parse(configContent);

    console.log('📋 PŘEDCHOZÍ KONFIGURACE:');
    console.log('Primary model:', config.agents?.defaults?.model?.primary);
    console.log('Fallbacks:', config.agents?.defaults?.model?.fallbacks);

    // Update primary model to gemma4-e2b:latest
    console.log('\n🔧 Nastavuji gemma4-e2b:latest jako primary model...');
    config.agents.defaults.model.primary = 'ollama/gemma4-e2b:latest';

    // Add gemma4-e2b:latest to Ollama provider models if not already present
    const ollamaProvider = config.models.providers.ollama;
    if (ollamaProvider) {
      const existingModel = ollamaProvider.models.find(m => m.id === 'gemma4-e2b:latest');

      if (!existingModel) {
        console.log('🔧 Přidávám gemma4-e2b:latest do Ollama provider...');

        // Add gemma4-e2b:latest model configuration
        ollamaProvider.models.push({
          id: 'gemma4-e2b:latest',
          name: 'Gemma 4 E2B (Ollama)',
          reasoning: false,
          input: ['text', 'image'],  // Based on user info: umi text i obrazky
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
        console.log('✅ gemma4-e2b:latest přidán do konfigurace');
      } else {
        console.log('✅ gemma4-e2b:latest už je v konfiguraci');
      }
    }

    // Update fallbacks - remove vision fallbacks since gemma4-e2b has vision
    console.log('\n🔧 Aktualizuji fallbacks (gemma4-e2b umí obojí)...');
    config.agents.defaults.model.fallbacks = [
      'ollama/qwen3-vl:4b',      // Local vision fallback
      'groq/meta-llama/llama-4-scout-17b-16e-instruct', // Cloud vision fallback
      'ollama/qwen3.5:4b',      // Local text fallback
      'groq/qwen-qwq-32b'       // Cloud text fallback
    ];

    // Save updated configuration
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));
    console.log('✅ Konfigurace uložena');

    console.log('\n📋 NOVÁ KONFIGURACE:');
    console.log('Primary model: ollama/gemma4-e2b:latest (text + vision) ✅');
    console.log('Fallbacks:');
    console.log('  1. ollama/qwen3-vl:4b (local vision)');
    console.log('  2. groq/meta-llama/llama-4-scout-17b-16e-instruct (cloud vision)');
    console.log('  3. ollama/qwen3.5:4b (local text)');
    console.log('  4. groq/qwen-qwq-32b (cloud text)');

    // Update agent models.json as well
    console.log('\n🔧 Aktualizuji agent models.json...');
    const agentModelsPath = path.join(process.env.HOME || '', '.openclaw', 'agents', 'main', 'agent', 'models.json');
    const agentModelsContent = await fs.readFile(agentModelsPath, 'utf-8');
    const agentModels = JSON.parse(agentModelsContent);

    const agentOllamaProvider = agentModels.providers.ollama;
    if (agentOllamaProvider) {
      const existingAgentModel = agentOllamaProvider.models.find(m => m.id === 'gemma4-e2b:latest');

      if (!existingAgentModel) {
        agentOllamaProvider.models.push({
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
        console.log('✅ gemma4-e2b:latest přidán do agent models.json');
      }
    }

    await fs.writeFile(agentModelsPath, JSON.stringify(agentModels, null, 2));
    console.log('✅ Agent models.json aktualizován');

    // Add alias
    console.log('\n🔧 Přidávám alias pro gemma4-e2b...');
    config.agents.defaults.models = config.agents.defaults.models || {};
    config.agents.defaults.models['ollama/gemma4-e2b:latest'] = {
      alias: 'gemma4'
    };

    await fs.writeFile(configPath, JSON.stringify(config, null, 2));
    console.log('✅ Alias "gemma4" nastaven');

    console.log('\n' + '='.repeat(70));
    console.log('✅ gemma4-e2b:latest nastaven jako nový defaultní model!');
    console.log('\n🔄 Restartuji gateway...');

    // Restart gateway
    try {
      execSync('openclaw gateway restart', { stdio: 'inherit' });
      console.log('✅ Gateway restartován');
    } catch (error) {
      console.log('⚠️  Gateway restart selhal. Restartuj manuálně:');
      console.log('   openclaw gateway restart');
    }

    console.log('\n🎯 TESTOVÁNÍ:');
    console.log('1. Pošli zprávu přes Telegram - použije se gemma4-e2b:latest');
    console.log('2. Pošli obrázek - gemma4-e2b ho analyzuje (vision)');
    console.log('3. Pokud selže - fallback na qwen3-vl:4b');

    console.log('\n📊 INFO O MODELU:');
    console.log('• Název: Google Gemma 4 E2B');
    console.log('• Velikost: 3.4 GB');
    console.log('• Vlastnosti: Text + Vision (obrázky)');
    console.log('• Výhody: Nový model, rychlý, lokální');
    console.log('• Alias: gemma4');

  } catch (error) {
    console.error('❌ Konfigurace selhala:', error);
    process.exit(1);
  }
}

// Run setup
setupGemma4E2B().catch(console.error);