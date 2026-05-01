#!/usr/bin/env node
/**
 * Update Vision Model Configuration
 * Replace llava:7b with qwen3-vl:4b and add Groq llama-4-scout vision model
 */

import fs from 'fs/promises';
import path from 'path';

async function updateVisionModels() {
  console.log('🔧 Updating Vision Model Configuration\n');
  console.log('='.repeat(60));

  try {
    const configPath = path.join(process.env.HOME || '', '.openclaw', 'openclaw.json');
    const configContent = await fs.readFile(configPath, 'utf-8');
    const config = JSON.parse(configContent);

    console.log('📋 Current configuration:');
    console.log('Primary model:', config.agents?.defaults?.model?.primary);
    console.log('Fallbacks:', config.agents?.defaults?.model?.fallbacks);

    // Update primary model to qwen3-vl:4b
    console.log('\n🔧 Updating primary model to ollama/qwen3-vl:4b...');
    config.agents.defaults.model.primary = 'ollama/qwen3-vl:4b';

    // Add meta-llama/llama-4-scout-17b-16e-instruct to Groq provider
    console.log('🔧 Adding Groq llama-4-scout vision model...');

    // Find Groq provider
    const groqProvider = config.models.providers.groq;
    if (groqProvider) {
      // Check if llama-4-scout already exists
      const existingModel = groqProvider.models.find(m => m.id === 'meta-llama/llama-4-scout-17b-16e-instruct');

      if (!existingModel) {
        // Add llama-4-scout with vision support
        groqProvider.models.push({
          id: "meta-llama/llama-4-scout-17b-16e-instruct",
          name: "Llama 4 Scout 17B (Groq)",
          reasoning: false,
          input: ["text", "image"],
          cost: {
            input: 0,
            output: 0,
            cacheRead: 0,
            cacheWrite: 0
          },
          contextWindow: 131072,
          maxTokens: 8192,
          api: "openai-completions"
        });
        console.log('✅ Added llama-4-scout vision model to Groq provider');
      } else {
        console.log('⚠️  llama-4-scout already in Groq provider');
      }
    }

    // Update fallbacks to include Groq vision model
    console.log('\n🔧 Updating fallbacks with vision models...');
    config.agents.defaults.model.fallbacks = [
      'groq/meta-llama/llama-4-scout-17b-16e-instruct',  // Groq vision fallback
      'ollama/qwen3.5:4b',  // Local text fallback
      'groq/qwen-qwq-32b'   // Cloud text fallback
    ];

    // Save updated configuration
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));
    console.log('✅ Configuration updated successfully');

    console.log('\n📋 New configuration:');
    console.log('Primary model: ollama/qwen3-vl:4b (vision + text)');
    console.log('Fallbacks: ');
    console.log('  1. groq/meta-llama/llama-4-scout-17b-16e-instruct (vision)');
    console.log('  2. ollama/qwen3.5:4b (text)');
    console.log('  3. groq/qwen-qwq-32b (text)');

    // Update agent models.json as well
    console.log('\n🔧 Updating agent models.json...');
    const agentModelsPath = path.join(process.env.HOME || '', '.openclaw', 'agents', 'main', 'agent', 'models.json');
    const agentModelsContent = await fs.readFile(agentModelsPath, 'utf-8');
    const agentModels = JSON.parse(agentModelsContent);

    // Add llama-4-scout to Groq provider in agent models
    const agentGroqProvider = agentModels.providers.groq;
    if (agentGroqProvider) {
      const existingAgentModel = agentGroqProvider.models.find(m => m.id === 'meta-llama/llama-4-scout-17b-16e-instruct');

      if (!existingAgentModel) {
        agentGroqProvider.models.push({
          id: "meta-llama/llama-4-scout-17b-16e-instruct",
          name: "Llama 4 Scout 17B (Groq)",
          reasoning: false,
          input: ["text", "image"],
          cost: {
            input: 0,
            output: 0,
            cacheRead: 0,
            cacheWrite: 0
          },
          contextWindow: 131072,
          maxTokens: 8192,
          api: "openai-completions"
        });
        console.log('✅ Added llama-4-scout to agent models.json');
      }
    }

    await fs.writeFile(agentModelsPath, JSON.stringify(agentModels, null, 2));
    console.log('✅ Agent models.json updated');

    console.log('\n' + '='.repeat(60));
    console.log('✅ Vision Model Configuration Complete!');
    console.log('\n🔄 Restarting gateway...');

    // Restart gateway
    const { execSync } = await import('child_process');
    try {
      execSync('openclaw gateway restart', { stdio: 'inherit' });
      console.log('✅ Gateway restarted successfully');
    } catch (error) {
      console.log('⚠️  Gateway restart failed. Please restart manually:');
      console.log('   openclaw gateway restart');
    }

    console.log('\n🧪 Test by sending an image via Telegram.');
    console.log('The system will now use qwen3-vl:4b for vision analysis.');

  } catch (error) {
    console.error('❌ Configuration update failed:', error);
    process.exit(1);
  }
}

// Run the update
updateVisionModels().catch(console.error);