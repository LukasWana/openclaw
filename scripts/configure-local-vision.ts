#!/usr/bin/env node
/**
 * Configure Local Vision Model for Telegram
 * Script to set up Ollama vision model as the primary model for Telegram image analysis
 */

import { execSync } from 'child_process';
import fs from 'fs/promises';
import path from 'path';

async function configureLocalVision() {
  console.log('🔧 Configuring Local Vision Model for Telegram\n');
  console.log('='.repeat(60));

  try {
    // Check Ollama is running
    console.log('🔍 Checking Ollama status...');
    try {
      const ollamaStatus = execSync('ollama list', { encoding: 'utf-8' });
      console.log('✅ Ollama is running');

      // Check for qwen3-vl model
      if (ollamaStatus.includes('qwen3-vl')) {
        console.log('✅ Vision model qwen3-vl:4b is available');
      } else {
        console.log('❌ Vision model not found. Pulling qwen3-vl:4b...');
        execSync('ollama pull qwen3-vl:4b', { stdio: 'inherit' });
        console.log('✅ Vision model downloaded');
      }
    } catch (error) {
      console.log('❌ Ollama not available. Please start Ollama first:');
      console.log('   ollama serve');
      process.exit(1);
    }

    // Update OpenClaw configuration
    console.log('\n🔧 Updating OpenClaw configuration...');

    const configPath = path.join(process.env.HOME || '', '.openclaw', 'openclaw.json');
    const configContent = await fs.readFile(configPath, 'utf-8');
    const config = JSON.parse(configContent);

    // Set primary model to local vision model
    config.agents.defaults.model.primary = 'ollama/qwen3-vl:4b';

    // Keep fallbacks but prioritize GLM (even if vision not available, it's good for text)
    config.agents.defaults.model.fallbacks = [
      'ollama/qwen3.5:4b',  // Local text model
      'groq/qwen-qwq-32b'   // Cloud text model
    ];

    // Write updated config
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));
    console.log('✅ Configuration updated');

    console.log('\n📋 New Configuration:');
    console.log('Primary model: ollama/qwen3-vl:4b (vision + text)');
    console.log('Fallbacks: ollama/qwen3.5:4b, groq/qwen-qwq-32b');

    console.log('\n🔄 Restarting gateway...');
    try {
      execSync('openclaw gateway restart', { stdio: 'inherit' });
      console.log('✅ Gateway restarted');
    } catch (error) {
      console.log('⚠️  Gateway restart failed. Please restart manually:');
      console.log('   openclaw gateway restart');
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ Local Vision Model Configuration Complete!');
    console.log('\n🧪 Test by sending an image via Telegram.');
    console.log('You should now see vision analysis responses.');

  } catch (error) {
    console.error('❌ Configuration failed:', error);
    process.exit(1);
  }
}

// Run the configuration
configureLocalVision().catch(console.error);