#!/usr/bin/env node
/**
 * Jednoduchý test Telegram integration
 */

import { handleCampaignCommand } from '../telegram.ts';

async function test() {
  console.log('🧪 Test: "vytvoř kampaň pro emailmachine"\n');

  try {
    const result = await handleCampaignCommand(['emailmachine']);

    console.log('\n📋 Výsledek:');
    console.log('Success:', result.success);
    console.log('Message:', result.message);

    if (result.success) {
      console.log('\n✅ Telegram integration FUNGUJE!');
      console.log('Output path:', result.outputPath);
    } else {
      console.log('\n❌ Error:', result.error);
    }
  } catch (error) {
    console.error('\n💥 Fatal error:', error);
  }
}

test();