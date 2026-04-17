/**
 * Simple campaign runner
 */

import { generateCampaign, generateReport } from '../batch/generator.js';
import { validateBrief } from '../schemas/validator.js';
import fs from 'fs/promises';
import path from 'path';

async function runCampaign() {
  console.log('🚀 Starting EmailMachine campaign generation...\n');

  try {
    // 1. Load and validate brief
    const briefPath = './campaigns/emailmachine-2024-04-13.json';
    console.log('📋 Loading brief...');
    const brief = await validateBrief(briefPath);
    console.log(`✅ Campaign: ${brief.campaign_id}`);
    console.log(`   Variants: ${brief.variants?.length || 1}`);
    console.log(`   Formats: ${brief.formats.length}\n`);

    // 2. Load brand
    console.log('🎨 Loading brand...');
    const brandPath = './brands/emailmachine/brand.json';
    const brand = JSON.parse(await fs.readFile(brandPath, 'utf-8'));
    console.log(`✅ Brand: ${brand.name}\n`);

    // 3. Generate banners for each variant
    const outputDir = './output/emailmachine-2024-04-13';

    for (const variant of brief.variants || [{ id: 'default' }]) {
      console.log(`📦 Generating variant: ${variant.id}`);

      const variantBrief = {
        ...brief,
        campaign_id: `emailmachine-2024-04-13_${variant.id}`,
        copy: {
          ...brief.copy,
          headline: variant.headline || brief.copy.headline,
          subheadline: variant.subheadline || brief.copy.subheadline,
          cta: variant.cta || brief.copy.cta,
        },
      };

      try {
        const results = await generateCampaign(variantBrief, brand, outputDir);
        const report = generateReport(results);

        console.log(`   ✅ Generated: ${report.successful}/${report.total}`);
        console.log(`      Failed: ${report.failed}`);
        if (report.withWarnings > 0) {
          console.log(`      Warnings: ${report.withWarnings}`);
        }
        console.log('');
      } catch (error) {
        console.log(`   ❌ Error: ${error}\n`);
      }
    }

    console.log('✅ Campaign generation complete!');
    console.log(`📁 Output: ${outputDir}\n`);

  } catch (error) {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  }
}

runCampaign().catch(console.error);
