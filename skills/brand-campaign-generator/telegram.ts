#!/usr/bin/env node
/**
 * Brand Campaign Generator - Telegram Trigger
 * OpenClaw skill wrapper pro Telegram bot integraci
 */

import fs from 'fs/promises';
import path from 'path';

interface TelegramCommand {
  brand: string;
  brief?: string;
  format?: string;
  preview?: boolean;
}

/**
 * Mapování běžných názvů formátů na formát keys
 */
const FORMAT_ALIASES: Record<string, string> = {
  // Meta formats
  'meta': 'meta_1080x1080',
  'meta_feed': 'meta_1080x1080',
  'meta_square': 'meta_1080x1080',
  'meta_1080x1080': 'meta_1080x1080',
  'meta_story': 'meta_1080x1920',
  'meta_reels': 'meta_1080x1920',
  'meta_1080x1920': 'meta_1080x1920',
  'meta_landscape': 'meta_1200x628',
  'meta_1200x628': 'meta_1200x628',

  // Sklik formats
  'sklik': 'sklik_300x250',
  'sklik_banner': 'sklik_728x90',
  'sklik_728x90': 'sklik_728x90',
  'sklik_square': 'sklik_300x250',
  'sklik_300x250': 'sklik_300x250',
  'sklik_skyscraper': 'sklik_300x600',
  'sklik_300x600': 'sklik_300x600',

  // Google formats
  'google': 'google_250x250',
  'google_square': 'google_250x250',
  'google_250x250': 'google_250x250',
  'google_vertical': 'google_120x600',
  'google_120x600': 'google_120x600',
  'google_mobile': 'google_320x50',
  'google_320x50': 'google_320x50',
};

/**
 * Přeloží alias formátu na skutečný formát key
 */
function resolveFormatAlias(format: string): string {
  return FORMAT_ALIASES[format] || format;
}

interface TelegramResponse {
  success: boolean;
  message: string;
  outputPath?: string;
  preview?: string;
  error?: string;
}

/**
 * Hlavní handler pro Telegram /campaign příkaz
 */
export async function handleCampaignCommand(args: string[]): Promise<TelegramResponse> {
  try {
    console.log('🎨 Brand Campaign Generator - Telegram Trigger\n');

    // Parse argumenty
    const { brand, brief, format, preview } = parseTelegramArgs(args);

    console.log(`📋 Brand: ${brand}`);
    console.log(`📝 Brief: ${brief || 'auto-generate'}`);
    console.log(`📐 Format: ${format || 'all'}`);
    console.log(`👁️  Preview: ${preview ? 'yes' : 'no'}\n`);

    // 1. Načti nebo vytvoř brief
    let briefData;
    let briefPath;

    if (brief) {
      briefPath = brief;
      briefData = JSON.parse(await fs.readFile(brief, 'utf-8'));
      console.log(`✅ Brief loaded: ${brief}`);
    } else {
      // Auto-generate simple brief - ulož do campaigns/
      briefData = generateAutoBrief(brand);
      briefPath = path.join(process.cwd(), 'campaigns', `telegram-auto-${Date.now()}.json`);

      // Ulož auto-generated brief
      await fs.mkdir(path.dirname(briefPath), { recursive: true });
      await fs.writeFile(briefPath, JSON.stringify(briefData, null, 2));
      console.log(`✅ Auto-generated brief: ${briefPath}`);
    }

    console.log(`   Campaign: ${briefData.campaign_id}`);
    console.log(`   Goal: ${briefData.campaign_goal}`);
    console.log(`   Formats: ${briefData.formats.length}\n`);

    // 2. Import a validuj brief (validator zároveň ověří brand existenci)
    const { validateBrief } = await import('./schemas/validator.js');

    let validatedBrief;
    try {
      validatedBrief = await validateBrief(briefPath);
      console.log('✅ Brief validated (incl. brand check)\n');
    } catch (error) {
      return {
        success: false,
        message: `❌ Brief validation failed: ${error}`,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }

    // 3. Najdi a načti brand data (musíme najít správnou cestu)
    const brandPath = await findBrandConfig(brand);
    if (!brandPath) {
      return {
        success: false,
        message: `❌ Brand '${brand}' not found`,
        error: `Brand config not found. Checked: brands/${brand}/brand.json`,
      };
    }

    console.log(`✅ Brand found: ${brandPath}`);

    const brandData = JSON.parse(await fs.readFile(brandPath, 'utf-8'));
    console.log(`   Name: ${brandData.name}`);
    console.log(`   Colors: ${brandData.palette.primary}, ${brandData.palette.accent}\n`);

    // 4. Import generátorů
    const { generateCampaign, generatePreview, generateReport } = await import('./batch/generator.js');

    // 5. Spusť generování
    const outputDir = path.join(process.cwd(), 'output', validatedBrief.campaign_id);

    if (preview || format) {
      // Preview mode - jeden formát
      const resolvedFormat = resolveFormatAlias(format || 'meta_1080x1080');
      console.log(`🎬 Generating preview: ${resolvedFormat}\n`);
      const result = await generatePreview(validatedBrief, brandData, resolvedFormat, outputDir);

      if (result.success) {
        const sizeKB = ((result.size || 0) / 1024).toFixed(0);
        console.log(`✅ Preview generated:`);
        console.log(`   Format: ${result.format} (${result.platform})`);
        console.log(`   Path: ${result.path}`);
        console.log(`   Size: ${sizeKB}KB`);

        if (result.warnings && result.warnings.length > 0) {
          console.log(`   ⚠️  Warnings:`);
          result.warnings.forEach(w => console.log(`      - ${w}`));
        }

        return {
          success: true,
          message: `✅ Preview ${result.format} generated (${sizeKB}KB)`,
          outputPath: result.path,
          preview: result.path,
        };
      } else {
        return {
          success: false,
          message: `❌ Generation failed: ${result.error}`,
          error: result.error,
        };
      }
    } else {
      // Full batch - všechny formáty
      console.log(`🎬 Generating ${validatedBrief.formats.length} formats...\n`);
      const startTime = Date.now();
      const results = await generateCampaign(validatedBrief, brandData, outputDir);
      const duration = ((Date.now() - startTime) / 1000).toFixed(1);

      const report = generateReport(results);

      console.log(`\n✅ Generation complete (${duration}s)`);
      console.log(`   Successful: ${report.successful}/${report.total}`);
      console.log(`   Failed: ${report.failed}`);
      console.log(`   With warnings: ${report.withWarnings}\n`);

      console.log(`📁 Output: ${outputDir}`);

      if (report.failed > 0) {
        console.log(`\n❌ Failed formats:`);
        results.filter(r => !r.success).forEach(r => {
          console.log(`   - ${r.format}: ${r.error}`);
        });
      }

      if (report.withWarnings > 0) {
        console.log(`\n⚠️  Formats with warnings:`);
        results.filter(r => r.warnings && r.warnings.length > 0).forEach(r => {
          console.log(`   - ${r.format}:`);
          r.warnings?.forEach(w => console.log(`     • ${w}`));
        });
      }

      // Ulož report
      const reportPath = path.join(outputDir, 'report.json');
      await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
      console.log(`\n📊 Report: ${reportPath}`);

      return {
        success: true,
        message: `✅ Generated ${report.successful}/${report.total} banners in ${duration}s`,
        outputPath: outputDir,
      };
    }
  } catch (error) {
    console.error('\n❌ Error:', error);

    return {
      success: false,
      message: `❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Parsuje Telegram argumenty
 */
function parseTelegramArgs(args: string[]): TelegramCommand {
  const result: TelegramCommand = {
    brand: '',
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg.startsWith('--brand=')) {
      result.brand = arg.split('=')[1];
    } else if (arg.startsWith('--brief=')) {
      result.brief = arg.split('=')[1];
    } else if (arg.startsWith('--format=')) {
      result.format = arg.split('=')[1];
    } else if (arg === '--preview') {
      result.preview = true;
    } else if (!result.brand) {
      // První poziční argument je brand
      result.brand = arg;
    }
  }

  return result;
}

/**
 * Najde brand config
 */
async function findBrandConfig(brand: string): Promise<string | null> {
  const possiblePaths = [
    path.join(process.cwd(), 'brands', brand, 'brand.json'),
    path.join(process.cwd(), 'skills', 'brand-campaign-generator', 'brands', brand, 'brand.json'),
    path.join(process.cwd(), '..', '..', 'brands', brand, 'brand.json'),
  ];

  for (const testPath of possiblePaths) {
    try {
      await fs.access(testPath);
      return testPath;
    } catch {
      // Continue
    }
  }

  return null;
}

/**
 * Generuje automatický brief
 */
function generateAutoBrief(brand: string): any {
  return {
    campaign_id: `telegram-${Date.now()}`,
    brand: brand,
    campaign_goal: 'performance',
    visual_prompt: 'Professional product photography',
    visual_style: {
      mood: 'professional',
    },
    copy: {
      headline: 'Special Offer - Limited Time',
      subheadline: 'Get your discount today',
      cta: {
        text: 'Shop Now',
        style: 'filled',
      },
    },
    formats: ['meta_1080x1080', 'sklik_300x250'],
    platform: 'all',
  };
}

/**
 * CLI entry point pro manuální spuštění
 */
export async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.log(`
Brand Campaign Generator - Telegram Trigger

Usage:
  campaign <brand> [--brief=<path>] [--format=<key>] [--preview]

Examples:
  campaign mybrand
  campaign mybrand --brief=./campaigns/sale.json
  campaign mybrand --format=meta_story --preview
  campaign mybrand --brief=./test.json --preview

Formats:
  Meta: meta_feed (1080x1080), meta_story (1080x1920), meta_landscape (1200x628)
  Sklik: sklik_banner (728x90), sklik_square (300x250), sklik_skyscraper (160x600)
  Google: google_square (250x250), google_vertical (120x600), google_mobile (320x50)

Aliases supported:
  - meta_feed, meta_square, meta_story, meta_reels, meta_landscape
  - sklik_banner, sklik_square, sklik_skyscraper
  - google_square, google_vertical, google_mobile

Options:
  --brief=<path>   Path to campaign brief JSON
  --format=<key>   Generate single format preview (alias or full key)
  --preview        Enable preview mode (single format)
`);
    process.exit(1);
  }

  const result = await handleCampaignCommand(args);

  console.log(`\n${result.message}`);

  if (result.success && result.preview) {
    console.log(`\n📸 Preview: ${result.preview}`);
  }

  process.exit(result.success ? 0 : 1);
}

// Spusť pokud je to main module
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}
