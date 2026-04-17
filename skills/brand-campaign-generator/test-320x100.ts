#!/usr/bin/env node
/**
 * Quick test for 320x100 banner
 */

import { generateCampaign } from './batch/generator.js';
import fs from 'fs/promises';
import path from 'path';

async function test() {
  try {
    console.log('🧪 Testing 320x100 banner...\n');

    const brandPath = path.join(process.cwd(), 'brands', 'emailmachine', 'brand.json');
    const brandContent = await fs.readFile(brandPath, 'utf-8');
    const brandData = JSON.parse(brandContent);

    const brief = {
      campaign_id: 'test-320x100',
      brand: 'emailmachine',
      campaign_goal: 'promo',
      formats: ['sklik_320x100'],
      copy: {
        headline: 'Test',
        subheadline: 'Test benefit',
        cta: 'CTA'
      },
      variants: []
    };

    await generateCampaign(brief, brandData, './output-test-320', {
      saveToEagle: false
    });

    console.log('\n✅ Done! Check ./output-test-320');

  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  }
}

test();
