/**
 * CLI Entry Point
 * Hlavní spouštěč pro Brand Campaign Generator
 */

import fs from 'fs/promises';
import path from 'path';
import { validateBrief } from './schemas/validator.js';
import { generateCampaign, generatePreview, generateReport } from './batch/generator.js';

interface CliOptions {
  brief: string;
  output?: string;
  preview?: string;
  format?: string;
}

/**
 * Hlavní CLI funkce
 */
export async function run(options: CliOptions): Promise<void> {
  console.log('🚀 Brand Campaign Generator\n');

  try {
    // 1. Validuj brief
    console.log(`📋 Loading brief: ${options.brief}`);
    const brief = await validateBrief(options.brief);
    console.log(`✅ Brief validated: ${brief.campaign_id}`);
    console.log(`   Brand: ${brief.brand}`);
    console.log(`   Goal: ${brief.campaign_goal}`);
    console.log(`   Formats: ${brief.formats.length}`);

    // 2. Načti brand data
    const brandPath = path.join(
      path.dirname(options.brief),
      '../../brands',
      brief.brand,
      'brand.json'
    );
    console.log(`\n🎨 Loading brand: ${brandPath}`);
    const brandData = JSON.parse(await fs.readFile(brandPath, 'utf-8'));
    console.log(`✅ Brand loaded: ${brandData.name}`);

    // 3. Urči output directory
    const outputDir = options.output || path.join(
      path.dirname(options.brief),
      'output',
      brief.campaign_id
    );
    await fs.mkdir(outputDir, { recursive: true });
    console.log(`\n📁 Output directory: ${outputDir}`);

    // 4. Spusť generování
    if (options.preview) {
      console.log(`\n🎬 Generating preview: ${options.preview}`);
      const result = await generatePreview(brief, brandData, options.preview, outputDir);
      printResult(result);

      if (result.success) {
        console.log(`\n✅ Preview generated: ${result.path}`);
        console.log(`   Size: ${((result.size || 0) / 1024).toFixed(0)}KB`);
        if (result.warnings) {
          console.warn(`   ⚠️  Warnings:`);
          result.warnings.forEach(w => console.warn(`      - ${w}`));
        }
      } else {
        console.error(`\n❌ Preview failed: ${result.error}`);
        process.exit(1);
      }
    } else {
      console.log(`\n🎬 Generating ${brief.formats.length} formats...`);
      const startTime = Date.now();
      const results = await generateCampaign(brief, brandData, outputDir);
      const duration = ((Date.now() - startTime) / 1000).toFixed(1);

      // 5. Report
      const report = generateReport(results);
      console.log(`\n✅ Generation complete in ${duration}s`);
      console.log(`   Successful: ${report.successful}/${report.total}`);
      console.log(`   Failed: ${report.failed}`);
      console.log(`   With warnings: ${report.withWarnings}`);

      // Detaily
      if (report.failed > 0) {
        console.log('\n❌ Failed formats:');
        results
          .filter(r => !r.success)
          .forEach(r => console.log(`   - ${r.format}: ${r.error}`));
      }

      if (report.withWarnings > 0) {
        console.log('\n⚠️  Formats with warnings:');
        results
          .filter(r => r.warnings && r.warnings.length > 0)
          .forEach(r => {
            console.log(`   - ${r.format}:`);
            r.warnings?.forEach(w => console.log(`      • ${w}`));
          });
      }

      // Ulož report
      const reportPath = path.join(outputDir, 'report.json');
      await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
      console.log(`\n📊 Report saved: ${reportPath}`);
    }
  } catch (error) {
    console.error('\n❌ Error:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

/**
 * Vytiskne výsledek jednoho formátu
 */
function printResult(result: any): void {
  if (result.success) {
    console.log(`✅ ${result.format}`);
    console.log(`   Platform: ${result.platform}`);
    console.log(`   Path: ${result.path}`);
    console.log(`   Size: ${((result.size || 0) / 1024).toFixed(0)}KB`);
  } else {
    console.error(`❌ ${result.format}: ${result.error}`);
  }
}

/**
 * CLI入口 pro spuštění z příkazové řádky
 */
export async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.log(`
Usage: brand-campaign-generator [options]

Options:
  --brief <path>        Path to campaign brief JSON (required)
  --output <path>       Output directory (default: ./output/<campaign_id>)
  --preview <format>    Generate single format preview
  --format <key>        Alias for --preview

Examples:
  # Generate all formats
  brand-campaign-generator --brief ./campaigns/my-campaign.json

  # Generate single preview
  brand-campaign-generator --brief ./campaigns/my-campaign.json --preview meta_story

  # Custom output directory
  brand-campaign-generator --brief ./campaigns/my-campaign.json --output ./dist
`);
    process.exit(1);
  }

  const options: CliOptions = {
    brief: '',
  };

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--brief':
        options.brief = args[++i];
        break;
      case '--output':
        options.output = args[++i];
        break;
      case '--preview':
      case '--format':
        options.preview = args[++i];
        break;
      default:
        console.error(`Unknown option: ${args[i]}`);
        process.exit(1);
    }
  }

  if (!options.brief) {
    console.error('Error: --brief is required');
    process.exit(1);
  }

  await run(options);
}

// Spusť pokud je to main module
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}
