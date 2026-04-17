#!/usr/bin/env node
/**
 * Test Master Visual Integration
 */

import { generateCampaign } from './batch/generator.js';
import fs from 'fs/promises';
import path from 'path';

async function test() {
  try {
    console.log('🧪 Testing Master Visual Integration...\n');

    // Načti brand data
    console.log('📦 Loading brand data...');
    const brandPath = path.join(process.cwd(), 'brands', 'emailmachine', 'brand.json');
    const brandContent = await fs.readFile(brandPath, 'utf-8');
    const brandData = JSON.parse(brandContent);
    console.log('   ✅ Brand loaded');
    console.log('   Logo:', brandData.logo?.full);
    console.log('   Master Visual:', brandData.masterVisual || 'None');

    // Vytvoř brief pro awareness kampaň (používá master visual)
    console.log('\n📝 Creating awareness brief (uses master visual)...');
    const brief = {
      campaign_id: 'emailmachine-awareness',
      brand: 'emailmachine',
      campaign_goal: 'awareness', // awareness goal by měl použít master visual
      formats: ['meta_1080x1080', 'meta_1080x1920'],
      copy: {
        headline: 'Míň peněz, víc mailů',
        subheadline: 'Automatické kampaně',
        cta: 'Vyzkoušet zdarma'
      },
      variants: []
    };

    console.log('   ✅ Brief created');
    console.log('   Campaign goal:', brief.campaign_goal);

    // Generuj bannery
    console.log('\n🎨 Generating banners with master visual...');
    const results = await generateCampaign(brief, brandData, './output');

    console.log('\n📊 Results:');
    results.forEach(result => {
      console.log(`   ${result.format}: ${result.success ? '✅' : '❌'} ${result.path || result.error}`);
      if (result.warnings) {
        console.log(`      ⚠️  ${result.warnings.join(', ')}`);
      }
    });

    const successCount = results.filter(r => r.success).length;
    console.log(`\n✨ Success: ${successCount}/${results.length} banners generated`);

    console.log('\n🔍 Check the generated banners to see if master visual is used as background!');
    console.log('   Meta Square:', 'output/meta/emailmachine-awareness_default_meta_1080x1080.png');
    console.log('   Meta Story:', 'output/meta/emailmachine-awareness_default_meta_1080x1920.png');

  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  }
}

test();
