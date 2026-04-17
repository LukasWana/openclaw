#!/usr/bin/env node
/**
 * EmailMachine Campaign Generator
 * Kompletní pipeline: Freepik → Banners → Surge.sh
 */

import fs from 'fs/promises';
import path from 'path';
import { validateBrief } from '../schemas/validator.js';
import { generateCampaign, generatePreview, generateReport } from '../batch/generator.js';
import { generateCampaignVisual } from '../freepik/client.js';
import { generateSurgeGallery, publishToSurge } from '../surge/publisher.js';

interface CampaignResult {
  campaign_id: string;
  brief: any;
  brand: any;
  visual_url: string;
  banners: any[];
  report: any;
  surge_gallery: string;
  surge_url: string;
}

/**
 * Hlavní pipeline pro EmailMachine kampaň
 */
export async function runEmailMachineCampaign(): Promise<CampaignResult> {
  console.log('🚀 EmailMachine Campaign Generator\n');
  console.log('====================================\n');

  const startTime = Date.now();

  try {
    // 1. Načti brief
    console.log('📋 Step 1: Loading campaign brief...');
    const briefPath = path.join(process.cwd(), 'campaigns', 'emailmachine-2024-04-13.json');
    const brief = await validateBrief(briefPath);
    console.log(`✅ Campaign: ${brief.campaign_id}`);
    console.log(`   Variants: ${brief.variants?.length || 1}`);
    console.log(`   Formats: ${brief.formats.length}\n`);

    // 2. Načti brand
    console.log('🎨 Step 2: Loading brand config...');
    const brandPath = path.join(process.cwd(), 'brands', brief.brand, 'brand.json');
    const brand = JSON.parse(await fs.readFile(brandPath, 'utf-8'));
    console.log(`✅ Brand: ${brand.name}`);
    console.log(`   Colors: ${brand.palette.primary}, ${brand.palette.accent}\n`);

    // 3. Generuj Freepik vizuál
    console.log('🎨 Step 3: Generating Freepik visual...');
    const visualUrl = await generateCampaignVisual(
      brief.campaign_id,
      brief.visual_prompt,
      brief.visual_style
    );
    console.log(`✅ Visual: ${visualUrl}\n`);

    // 4. Generuj bannery pro všechny varianty
    console.log('🖼️  Step 4: Generating banners for all variants...');
    const outputDir = path.join(process.cwd(), 'output', brief.campaign_id);
    const allResults: any[] = [];

    for (const variant of brief.variants || [{ id: 'default' }]) {
      console.log(`\n   📦 Variant: ${variant.id}`);
      console.log(`      Headline: "${variant.headline || brief.copy.headline}"`);

      // Vytvoř variant-specific brief
      const variantBrief = {
        ...brief,
        campaign_id: `${brief.campaign_id}_${variant.id}`,
        copy: {
          ...brief.copy,
          headline: variant.headline || brief.copy.headline,
          subheadline: variant.subheadline || brief.copy.subheadline,
          cta: variant.cta || brief.copy.cta,
        },
      };

      try {
        const variantResults = await generateCampaign(variantBrief, brand, outputDir);
        console.log(`      ✅ Generated: ${variantResults.filter((r: any) => r.success).length}/${variantResults.length}`);

        // Map results na formát pro Surge
        variantResults.forEach((result: any) => {
          if (result.success) {
            allResults.push({
              variant: variant.id,
              format: result.format,
              platform: result.platform,
              path: result.path,
              size: result.size,
            });
          }
        });
      } catch (error) {
        console.log(`      ❌ Error: ${error}`);
      }
    }

    console.log(`\n✅ Total banners: ${allResults.length}\n`);

    // 5. Generuj report
    console.log('📊 Step 5: Generating report...');
    const report = {
      campaign_id: brief.campaign_id,
      brand: brief.brand,
      generated: allResults.length,
      successful: allResults.filter(r => r.path).length,
      failed: allResults.length - allResults.filter(r => r.path).length,
      variants: brief.variants?.length || 1,
      formats: brief.formats.length,
      banners: allResults,
    };

    const reportPath = path.join(outputDir, 'report.json');
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
    console.log(`✅ Report: ${reportPath}\n`);

    // 6. Generuj Surge galerii
    console.log('🌐 Step 6: Generating Surge gallery...');
    const surgeDir = path.join(process.cwd(), 'surge', brief.campaign_id);

    const campaignData = {
      campaign_id: brief.campaign_id,
      brand: brief.brand,
      variants: brief.variants || [],
      formats: brief.formats,
      generated: allResults,
    };

    const galleryPath = await generateSurgeGallery(campaignData, surgeDir);
    console.log(`✅ Gallery: ${galleryPath}\n`);

    // 7. Publish na Surge
    const surgeUrl = 'campaign-generator.surge.sh/2026-04-13/';
    await publishToSurge(surgeDir, surgeUrl);

    // 8. Summary
    const duration = ((Date.now() - startTime) / 1000).toFixed(1);

    console.log('\n====================================');
    console.log('🎉 CAMPAIGN GENERATED SUCCESSFULLY!\n');
    console.log(`📊 Stats:`);
    console.log(`   Campaign: ${brief.campaign_id}`);
    console.log(`   Variants: ${brief.variants?.length || 1}`);
    console.log(`   Formats: ${brief.formats.length}`);
    console.log(`   Total banners: ${allResults.length}`);
    console.log(`   Duration: ${duration}s\n`);
    console.log(`📁 Output:`);
    console.log(`   Local: ${outputDir}`);
    console.log(`   Gallery: ${galleryPath}`);
    console.log(`   Surge: https://${surgeUrl}\n`);

    const result: CampaignResult = {
      campaign_id: brief.campaign_id,
      brief,
      brand,
      visual_url: visualUrl,
      banners: allResults,
      report,
      surge_gallery: galleryPath,
      surge_url: surgeUrl,
    };

    return result;
  } catch (error) {
    console.error('\n❌ Campaign generation failed:', error);
    throw error;
  }
}

/**
 * Main entry point
 */
export async function main(): Promise<void> {
  try {
    const result = await runEmailMachineCampaign();

    console.log('✅ Done! Your campaign is ready.');
    console.log(`\n🚀 Next steps:`);
    console.log(`   1. Review banners: ${result.surge_gallery}`);
    console.log(`   2. Deploy to Surge: surge ${path.dirname(result.surge_gallery)} ${result.surge_url}`);
    console.log(`   3. Share URL: https://${result.surge_url}`);

  } catch (error) {
    console.error('\n❌ Fatal error:', error);
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}
