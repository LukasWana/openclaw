#!/usr/bin/env node
/**
 * Test Eagle API Saving
 */

import { generateCampaign } from '../batch/generator.js';
import { isEagleApiAvailable } from '../eagle/banner-saver.js';
import fs from 'fs/promises';
import path from 'path';

async function test() {
  try {
    console.log('🧪 Testing Eagle API Banner Saving...\n');

    // Check if Eagle API is available
    console.log('🔍 Checking Eagle API availability...');
    const eagleAvailable = await isEagleApiAvailable();

    if (!eagleAvailable) {
      console.log('   ❌ Eagle API is not available');
      console.log('   Make sure Eagle desktop app is running');
      console.log('   Test will continue without saving to Eagle');
    } else {
      console.log('   ✅ Eagle API is available');
    }

    // Načti brand data
    console.log('\n📦 Loading brand data...');
    const brandPath = path.join(process.cwd(), 'brands', 'emailmachine', 'brand.json');
    const brandContent = await fs.readFile(brandPath, 'utf-8');
    const brandData = JSON.parse(brandContent);
    console.log('   ✅ Brand loaded');

    // Vytvoř brief
    console.log('\n📝 Creating brief...');
    const brief = {
      campaign_id: 'emailmachine-eagle-test',
      brand: 'emailmachine',
      campaign_goal: 'promo',
      formats: ['meta_1080x1080', 'sklik_300x250'],
      copy: {
        headline: 'Míň peněz, víc mailů',
        subheadline: 'Test pro Eagle API',
        cta: 'Vyzkoušet'
      },
      variants: []
    };

    console.log('   ✅ Brief created');

    // Generuj bannery s Eagle saving
    console.log('\n🎨 Generating banners with Eagle API saving...');
    const results = await generateCampaign(brief, brandData, './output', {
      saveToEagle: eagleAvailable,
      eagleFolderId: 'MNXG1GHFOPC42' // EmailMachine folder ID
    });

    console.log('\n📊 Results:');
    results.forEach(result => {
      console.log(`   ${result.format}: ${result.success ? '✅' : '❌'} ${result.path || result.error}`);
    });

    const successCount = results.filter(r => r.success).length;
    console.log(`\n✨ Success: ${successCount}/${results.length} banners generated`);

    if (eagleAvailable) {
      console.log('\n🦅 Check your Eagle app - banners should be in EmailMachine folder!');
      console.log('   They should have tags: banner, generated, emailmachine, etc.');
    }

  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  }
}

test();
