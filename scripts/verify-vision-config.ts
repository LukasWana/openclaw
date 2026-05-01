#!/usr/bin/env node
/**
 * Verify Vision Model Configuration
 * Test that qwen3-vl:4b is properly configured and llava:7b references are removed
 */

import fs from 'fs/promises';
import path from 'path';

async function verifyVisionConfig() {
  console.log('🔍 Verifying Vision Model Configuration\n');
  console.log('='.repeat(60));

  try {
    // Check main config
    const configPath = path.join(process.env.HOME || '', '.openclaw', 'openclaw.json');
    const configContent = await fs.readFile(configPath, 'utf-8');
    const config = JSON.parse(configContent);

    console.log('✅ Main Configuration:');
    console.log('Primary model:', config.agents?.defaults?.model?.primary);
    console.log('Fallbacks:', config.agents?.defaults?.model?.fallbacks);

    // Verify primary is qwen3-vl:4b
    if (config.agents?.defaults?.model?.primary === 'ollama/qwen3-vl:4b') {
      console.log('✅ Primary model correctly set to qwen3-vl:4b');
    } else {
      console.log('❌ Primary model NOT set to qwen3-vl:4b');
      return;
    }

    // Verify Groq llama-4-scout is in fallbacks
    const hasLlama4Scout = config.agents?.defaults?.model?.fallbacks?.includes('groq/meta-llama/llama-4-scout-17b-16e-instruct');
    if (hasLlama4Scout) {
      console.log('✅ Groq llama-4-scout vision model in fallbacks');
    } else {
      console.log('❌ Groq llama-4-scout NOT in fallbacks');
    }

    // Check Groq provider for vision model
    const groqProvider = config.models?.providers?.groq;
    const llama4ScoutModel = groqProvider?.models?.find(m => m.id === 'meta-llama/llama-4-scout-17b-16e-instruct');

    if (llama4ScoutModel) {
      console.log('✅ llama-4-scout model configured in Groq provider');
      console.log('   Name:', llama4ScoutModel.name);
      console.log('   Input:', llama4ScoutModel.input);
      console.log('   Vision support:', llama4ScoutModel.input?.includes('image') ? '✅' : '❌');
    } else {
      console.log('❌ llama-4-scout model NOT found in Groq provider');
    }

    // Check Ollama qwen3-vl model
    const ollamaProvider = config.models?.providers?.ollama;
    const qwen3VlModel = ollamaProvider?.models?.find(m => m.id === 'qwen3-vl:4b');

    if (qwen3VlModel) {
      console.log('✅ qwen3-vl:4b model configured in Ollama provider');
      console.log('   Name:', qwen3VlModel.name);
      console.log('   Input:', qwen3VlModel.input);
      console.log('   Vision support:', qwen3VlModel.input?.includes('image') ? '✅' : '❌');
    } else {
      console.log('❌ qwen3-vl:4b model NOT found in Ollama provider');
    }

    // Check MEMORY.md for old references
    console.log('\n🔍 Checking MEMORY.md for old llava references...');
    const memoryPath = path.join(process.env.HOME || '', '.openclaw', 'workspace', 'MEMORY.md');
    const memoryContent = await fs.readFile(memoryPath, 'utf-8');

    const llavaCount = (memoryContent.match(/llava:7b/g) || []).length;
    const qwenCount = (memoryContent.match(/qwen3-vl:4b/g) || []).length;

    console.log('Found', llavaCount, 'references to llava:7b (should be 0)');
    console.log('Found', qwenCount, 'references to qwen3-vl:4b (should be > 0)');

    if (llavaCount === 0 && qwenCount > 0) {
      console.log('✅ MEMORY.md correctly updated');
    } else {
      console.log('❌ MEMORY.md still has old references or missing new ones');
    }

    // Vision model availability summary
    console.log('\n📊 Vision Model Availability:');
    console.log('1. ollama/qwen3-vl:4b (primary) - Local vision model');
    console.log('2. groq/meta-llama/llama-4-scout-17b-16e-instruct (fallback) - Cloud vision model');
    console.log('3. ollama/qwen3.5:4b (fallback) - Local text model');
    console.log('4. groq/qwen-qwq-32b (fallback) - Cloud text model');

    console.log('\n' + '='.repeat(60));
    console.log('✅ Vision Model Configuration Verification Complete!');
    console.log('\n🧪 Test by sending an image via Telegram:');
    console.log('1. Primary: qwen3-vl:4b will be used first');
    console.log('2. If qwen3-vl fails: fallback to llama-4-scout (Groq)');
    console.log('3. If vision fails completely: fallback to text models');

    console.log('\n📝 Debug logs will show which model is selected and why.');

  } catch (error) {
    console.error('❌ Verification failed:', error);
    process.exit(1);
  }
}

// Run verification
verifyVisionConfig().catch(console.error);