#!/usr/bin/env node
/**
 * Test Eagle Integration
 */

import { generateCampaign } from './batch/generator.js';
import fs from 'fs/promises';
import path from 'path';

async function test() {
  try {
    console.log('🧪 Testing Eagle Integration...\n');

    // Načti brand data
    console.log('📦 Loading brand data...');
    const brandPath = path.join(process.cwd(), 'brands', 'emailmachine', 'brand.json');
    const brandContent = await fs.readFile(brandPath, 'utf-8');
    const brandData = JSON.parse(brandContent);
    console.log('   ✅ Brand loaded');
    console.log('   Logo:', brandData.logo?.full);

    // Generuj brief pro více formátů
    console.log('\n📝 Creating briefs...');
    const briefs = [
      {
        campaign_id: 'emailmachine-meta-square',
        brand: 'emailmachine',
        campaign_goal: 'awareness', // Zkusíme awareness pro master visual
        formats: ['meta_1080x1080', 'sklik_300x250', 'google_300x250'],
        copy: {
          headline: 'Míň peněz, víc mailů',
          subheadline: 'Automatické kampaně',
          cta: 'Vyzkoušet zdarma'
        },
        variants: []
      }
    ];

    console.log('   ✅ Briefs created');
    console.log('   Formats:', briefs[0].formats.join(', '));

    // Generuj bannery pro všechny formáty
    console.log('\n🎨 Generating banners for multiple formats...');
    let allResults = [];

    for (const brief of briefs) {
      const results = await generateCampaign(brief, brandData, './output');
      allResults = allResults.concat(results);
    }

    console.log('\n📊 Results:');
    allResults.forEach(result => {
      console.log(`   ${result.format}: ${result.success ? '✅' : '❌'} ${result.path || result.error}`);
      if (result.warnings) {
        console.log(`      ⚠️  ${result.warnings.join(', ')}`);
      }
    });

    const successCount = allResults.filter(r => r.success).length;
    console.log(`\n✨ Success: ${successCount}/${allResults.length} banners generated`);

  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  }
}

test();
