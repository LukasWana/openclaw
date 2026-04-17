#!/usr/bin/env node
/**
 * Test všech banner formátů
 * Zkontroluje velikosti a pozice elementů
 */

import { generateCampaign } from './batch/generator.js';
import fs from 'fs/promises';
import path from 'path';

async function testAllFormats() {
  try {
    console.log('🧪 Testing ALL banner formats...\n');

    // Načti brand data
    const brandPath = path.join(process.cwd(), 'brands', 'emailmachine', 'brand.json');
    const brandContent = await fs.readFile(brandPath, 'utf-8');
    const brandData = JSON.parse(brandContent);

    // Načti všechny formáty
    const presetsPath = path.join(process.cwd(), 'formats', 'presets.json');
    const presetsContent = await fs.readFile(presetsPath, 'utf-8');
    const presets = JSON.parse(presetsContent);

    // Sbíj všechny formáty
    const allFormats: string[] = [];
    Object.values(presets).forEach(platform => {
      Object.keys(platform).forEach(formatKey => {
        allFormats.push(formatKey);
      });
    });

    console.log(`📋 Found ${allFormats.length} formats to test\n`);

    // Vytvoř brief
    const brief = {
      campaign_id: 'format-test-all',
      brand: 'emailmachine',
      campaign_goal: 'promo',
      formats: allFormats,
      copy: {
        headline: 'Test Headline',
        subheadline: 'Test benefit text',
        cta: 'CTA'
      },
      variants: []
    };

    // Generuj všechny bannery
    console.log('🎨 Generating all formats...\n');
    const results = await generateCampaign(brief, brandData, './output-test-formats', {
      saveToEagle: false // Neukládat do Eagle, jen lokálně
    });

    console.log('\n📊 Results by format:\n');

    // Seskupit podle platformy
    const byPlatform: Record<string, any[]> = {};
    results.forEach(result => {
      const platform = result.format.split('_')[0];
      if (!byPlatform[platform]) {
        byPlatform[platform] = [];
      }
      byPlatform[platform].push(result);
    });

    // Vypiš statistiky
    Object.entries(byPlatform).forEach(([platform, results]) => {
      const success = results.filter(r => r.success).length;
      const total = results.length;
      console.log(`${platform}: ${success}/${total} formats generated ✅`);
    });

    console.log(`\n✨ Total: ${results.filter(r => r.success).length}/${results.length} formats generated`);

    // Detaily o chybách
    const failed = results.filter(r => !r.success);
    if (failed.length > 0) {
      console.log(`\n❌ Failed formats (${failed.length}):`);
      failed.forEach(f => {
        console.log(`   - ${f.format}: ${f.error}`);
      });
    }

    // Zkontroluj vygenerované soubory
    console.log('\n📁 Checking generated files...\n');
    const formatStats: Record<string, {width: number, height: number, size: number}[]> = {};

    for (const result of results) {
      if (result.success && result.path) {
        const platform = result.format.split('_')[0];
        if (!formatStats[platform]) {
          formatStats[platform] = [];
        }

        try {
          const stats = await fs.stat(result.path);
          formatStats[platform].push({
            width: 0, // TODO: Načíst z image metadata
            height: 0,
            size: stats.size
          });
        } catch (err) {
          console.warn(`   ⚠️  Could not stat: ${result.path}`);
        }
      }
    }

    console.log('✅ Test complete! Check ./output-test-formats directory for all banners.\n');

  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  }
}

testAllFormats();
