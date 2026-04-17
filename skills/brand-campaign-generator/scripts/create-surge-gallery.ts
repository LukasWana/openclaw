/**
 * Create Surge gallery for EmailMachine campaign
 */

import fs from 'fs/promises';
import path from 'path';
import { generateSurgeGallery } from '../surge/publisher.js';

async function createGallery() {
  console.log('🌐 Creating Surge gallery for EmailMachine campaign...\n');

  try {
    // Scan output directory
    const outputDir = './output/emailmachine-2024-04-13';
    const metaDir = path.join(outputDir, 'meta');
    const sklikDir = path.join(outputDir, 'sklik');

    // Collect all generated files
    const generated: any[] = [];

    // Meta formats
    try {
      const metaFiles = await fs.readdir(metaDir);
      for (const file of metaFiles) {
        if (file.endsWith('.png')) {
          const format = file.match(/emailmachine-2024-04-13_(v[\w-\d]+)_meta_(\d+x\d+)\.png/);
          if (format) {
            generated.push({
              variant: format[1],
              format: `meta_${format[2]}`,
              platform: 'meta',
              path: path.join(metaDir, file),
            });
          }
        }
      }
    } catch (e) {
      console.log('   No meta files');
    }

    // Sklik formats
    try {
      const sklikFiles = await fs.readdir(sklikDir);
      for (const file of sklikFiles) {
        if (file.endsWith('.png')) {
          const format = file.match(/emailmachine-2024-04-13_(v[\w-\d]+)_sklik_(\d+x\d+)\.png/);
          if (format) {
            generated.push({
              variant: format[1],
              format: `sklik_${format[2]}`,
              platform: 'sklik',
              path: path.join(sklikDir, file),
            });
          }
        }
      }
    } catch (e) {
      console.log('   No sklik files');
    }

    console.log(`✅ Found ${generated.length} banners\n`);

    // Read brief
    const brief = JSON.parse(await fs.readFile('./campaigns/emailmachine-2024-04-13.json', 'utf-8'));

    // Create campaign data
    const campaignData = {
      campaign_id: brief.campaign_id,
      brand: brief.brand,
      variants: brief.variants || [],
      formats: brief.formats,
      generated: generated,
    };

    // Generate gallery
    const surgeDir = './surge/emailmachine-2024-04-13';
    const galleryPath = await generateSurgeGallery(campaignData, surgeDir);

    console.log(`✅ Gallery created: ${galleryPath}`);
    console.log(`\n🚀 Deploy to Surge:`);
    console.log(`   surge ${surgeDir} campaign-generator.surge.sh/2026-04-13/\n`);

    // Print summary
    console.log('📊 Campaign Summary:');
    console.log(`   Variants: ${brief.variants?.length || 1}`);
    console.log(`   Formats: ${brief.formats.length}`);
    console.log(`   Total banners: ${generated.length}`);
    console.log(`   Gallery: ${galleryPath}\n`);

    // Show sample URLs
    console.log('🔗 Sample URLs (after Surge deployment):');
    console.log(`   https://campaign-generator.surge.sh/2026-04-13/`);
    console.log(`   https://campaign-generator.surge.sh/2026-04-13/#v1-srovani`);
    console.log(`   https://campaign-generator.surge.sh/2026-04-13/#v2-hrava`);
    console.log(`   https://campaign-generator.surge.sh/2026-04-13/#v3-prrima\n`);

  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

createGallery().catch(console.error);
