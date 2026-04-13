#!/usr/bin/env node
/**
 * Quick test pro Telegram trigger
 */

import { handleCampaignCommand } from '../telegram.js';

async function test() {
  console.log('🧪 Testing Telegram trigger...\n');

  const result = await handleCampaignCommand([
    'testbrand',
    '--brief=./campaigns/test-campaign.json',
    '--preview'
  ]);

  console.log('\n📋 Result:');
  console.log(`Success: ${result.success}`);
  console.log(`Message: ${result.message}`);

  if (result.outputPath) {
    console.log(`Output: ${result.outputPath}`);
  }

  if (result.preview) {
    console.log(`Preview: ${result.preview}`);
  }

  if (result.error) {
    console.log(`Error: ${result.error}`);
  }

  process.exit(result.success ? 0 : 1);
}

test().catch(console.error);
