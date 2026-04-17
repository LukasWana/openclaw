/**
 * Test Freepik API
 */

import { generateFreepikImage } from '../freepik/api.js';
import path from 'path';

async function testFreepik() {
  console.log('🧪 Testing Freepik API...\n');

  try {
    const prompt = 'Modern email marketing dashboard interface with charts, graphs, and send buttons. Clean flat design with orange (#FF6B35) and blue (#004E89) accents. Professional SaaS product interface.';

    const imageUrl = await generateFreepikImage(prompt, {
      style: 'flat design',
      mood: 'professional',
      width: 1080,
      height: 1080,
    });

    console.log(`\n✅ Test successful!`);
    console.log(`   Image URL: ${imageUrl}`);

    // Zobraz náhled
    console.log(`\n📸 Preview:`);
    console.log(`   ${imageUrl}`);

    console.log(`\n🎉 Freepik API is working!`);

  } catch (error) {
    console.error(`\n❌ Freepik API test failed:`, error);
    process.exit(1);
  }
}

testFreepik().catch(console.error);
