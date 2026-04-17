/**
 * Simple test for EmailMachine campaign
 */

import fs from 'fs/promises';
import path from 'path';

async function test() {
  console.log('🧪 Testing EmailMachine campaign...\n');

  // Test brief loading
  const briefPath = path.join(process.cwd(), 'campaigns', 'emailmachine-2024-04-13.json');

  try {
    const briefContent = await fs.readFile(briefPath, 'utf-8');
    const brief = JSON.parse(briefContent);

    console.log('✅ Brief loaded:');
    console.log(`   Campaign: ${brief.campaign_id}`);
    console.log(`   Brand: ${brief.brand}`);
    console.log(`   Variants: ${brief.variants?.length || 0}`);
    console.log(`   Formats: ${brief.formats.length}\n`);

    // Test brand loading
    const brandPath = path.join(process.cwd(), 'brands', brief.brand, 'brand.json');
    const brandContent = await fs.readFile(brandPath, 'utf-8');
    const brand = JSON.parse(brandContent);

    console.log('✅ Brand loaded:');
    console.log(`   Name: ${brand.name}`);
    console.log(`   Primary: ${brand.palette.primary}`);
    console.log(`   Accent: ${brand.palette.accent}\n`);

    console.log('📋 Campaign structure:');
    console.log(`   Goal: ${brief.campaign_goal}`);
    console.log(`   Target URL: ${brief.target_url || 'N/A'}`);
    console.log(`   Freepik API: ${brief.freepik_api || 'false'}`);
    console.log(`   Surge: ${brief.surge_publish?.url || 'N/A'}\n`);

    console.log('🎨 Variants:');
    brief.variants?.forEach((v: any, i: number) => {
      console.log(`   ${i + 1}. ${v.id}`);
      console.log(`      Headline: "${v.headline}"`);
      console.log(`      CTA: "${v.cta.text}"`);
    });

    console.log('\n✅ All tests passed! Campaign ready to generate.\n');

    return { brief, brand };
  } catch (error) {
    console.error('❌ Test failed:', error);
    throw error;
  }
}

test().catch(console.error);
