#!/usr/bin/env node
/**
 * Test Vision Resolution
 * Script to test and debug vision model resolution for Telegram integration
 */

import fs from 'fs/promises';
import path from 'path';

async function testVisionResolution() {
  console.log('🧪 Testing Vision Model Resolution\n');
  console.log('='.repeat(60));

  try {
    // Load OpenClaw config
    const configPath = path.join(process.env.HOME || '', '.openclaw', 'openclaw.json');
    console.log(`Loading config from: ${configPath}`);

    const configContent = await fs.readFile(configPath, 'utf-8');
    const config = JSON.parse(configContent);

    console.log('✅ Config loaded\n');

    // Check current model configuration
    console.log('📋 Current Model Configuration:');
    console.log('Primary model:', config.agents?.defaults?.model?.primary || 'NOT SET');
    console.log('Fallbacks:', config.agents?.defaults?.model?.fallbacks || 'NOT SET');

    // Check available vision models
    console.log('\n🔍 Checking Vision-Capable Models:');
    const providers = config.models?.providers || {};

    let visionModels = [];
    for (const [providerId, providerData] of Object.entries(providers)) {
      const models = (providerData as any).models || [];
      for (const model of models) {
        if (model.input && model.input.includes('image')) {
          visionModels.push({
            provider: providerId,
            id: model.id,
            name: model.name,
            input: model.input,
            reasoning: model.reasoning
          });
        }
      }
    }

    if (visionModels.length === 0) {
      console.log('❌ No vision-capable models found!');
    } else {
      console.log(`✅ Found ${visionModels.length} vision-capable models:\n`);
      visionModels.forEach((model, index) => {
        console.log(`${index + 1}. ${model.provider}/${model.id}`);
        console.log(`   Name: ${model.name}`);
        console.log(`   Input: ${model.input.join(', ')}`);
        console.log(`   Reasoning: ${model.reasoning ? 'Yes' : 'No'}`);
        console.log('');
      });
    }

    // Check API keys
    console.log('🔑 Checking API Keys:');
    const authProfiles = config.auth?.profiles || {};

    for (const [profileId, profileData] of Object.entries(authProfiles)) {
      const profile = profileData as any;
      console.log(`✅ ${profile.provider}:default - ${profile.mode}`);
    }

    // Test if primary model supports vision
    const primaryModel = config.agents?.defaults?.model?.primary;
    if (primaryModel) {
      const [provider, modelId] = primaryModel.split('/');

      console.log('\n🎯 Checking Primary Model Vision Support:');
      console.log(`Primary: ${primaryModel}`);

      const providerData = providers[provider];
      if (providerData) {
        const modelData = (providerData as any).models?.find(m => m.id === modelId);

        if (modelData) {
          const supportsVision = modelData.input && modelData.input.includes('image');
          console.log(`Model: ${modelData.name}`);
          console.log(`Input types: ${modelData.input?.join(', ') || 'NOT SPECIFIED'}`);
          console.log(`Vision support: ${supportsVision ? '✅ YES' : '❌ NO'}`);

          if (!supportsVision) {
            console.log('\n⚠️  WARNING: Primary model does NOT support vision!');
            console.log('This is why Telegram image analysis fails.\n');

            console.log('🔧 Recommended Fixes:');
            console.log('1. Change primary model to a vision-capable model:');
            visionModels.forEach(vm => {
              console.log(`   openclaw config set agents.defaults.model.primary ${vm.provider}/${vm.id}`);
            });

            const fallbacks = config.agents?.defaults?.model?.fallbacks || [];
            console.log('\n2. Or ensure fallback models have vision support:');
            fallbacks.forEach((fallback: string) => {
              const [fbProvider, fbModel] = fallback.split('/');
              const fbProviderData = providers[fbProvider];
              if (fbProviderData) {
                const fbModelData = (fbProviderData as any).models?.find(m => m.id === fbModel);
                const fbSupportsVision = fbModelData?.input?.includes('image');
                console.log(`   ${fallback}: ${fbSupportsVision ? '✅' : '❌'} ${fbModelData?.name || 'Unknown'}`);
              }
            });
          }
        } else {
          console.log(`❌ Model ${modelId} not found in provider ${provider}`);
        }
      } else {
        console.log(`❌ Provider ${provider} not found in config`);
      }
    } else {
      console.log('❌ No primary model configured');
    }

  } catch (error) {
    console.error('❌ Error during vision resolution test:', error);
  }

  console.log('\n' + '='.repeat(60));
  console.log('✅ Vision Resolution Test Complete');
}

// Run the test
testVisionResolution().catch(console.error);