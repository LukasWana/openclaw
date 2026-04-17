#!/usr/bin/env node
/**
 * Download Fonts from Google Fonts
 * Stáhne fonty potřebné pro Satori renderer
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface FontSpec {
  name: string;
  family: string;
  weight: number;
  style: string;
  url: string;
}

// Fonty potřebné pro Brand Campaign Generator
const FONTS: FontSpec[] = [
  // Inter Regular (v20 - 2026)
  {
    name: 'Inter-Regular.ttf',
    family: 'Inter',
    weight: 400,
    style: 'normal',
    url: 'https://fonts.gstatic.com/s/inter/v20/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuLyfMZg.ttf',
  },
  // Inter Bold (v20 - 2026)
  {
    name: 'Inter-Bold.ttf',
    family: 'Inter',
    weight: 700,
    style: 'normal',
    url: 'https://fonts.gstatic.com/s/inter/v20/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuFuYMZg.ttf',
  },
  // Roboto Regular (v51 - 2026)
  {
    name: 'Roboto-Regular.ttf',
    family: 'Roboto',
    weight: 400,
    style: 'normal',
    url: 'https://fonts.gstatic.com/s/roboto/v51/KFOMCnqEu92Fr1ME7kSn66aGLdTylUAMQXC89YmC2DPNWubEbWmT.ttf',
  },
  // Roboto Bold (v51 - 2026)
  {
    name: 'Roboto-Bold.ttf',
    family: 'Roboto',
    weight: 700,
    style: 'normal',
    url: 'https://fonts.gstatic.com/s/roboto/v51/KFOMCnqEu92Fr1ME7kSn66aGLdTylUAMQXC89YmC2DPNWuYjammT.ttf',
  },
];

/**
 * Stáhne jeden font
 */
async function downloadFont(font: FontSpec, outputDir: string): Promise<void> {
  const outputPath = path.join(outputDir, font.name);

  console.log(`📥 Downloading ${font.name}...`);

  try {
    const response = await fetch(font.url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const buffer = Buffer.from(await response.arrayBuffer());

    await fs.mkdir(outputDir, { recursive: true });
    await fs.writeFile(outputPath, buffer);

    const sizeKB = (buffer.length / 1024).toFixed(1);
    console.log(`   ✅ Saved ${outputPath} (${sizeKB}KB)`);
  } catch (error) {
    console.error(`   ❌ Failed: ${error instanceof Error ? error.message : error}`);
    throw error;
  }
}

/**
 * Stáhne všechny fonty
 */
async function downloadAllFonts(): Promise<void> {
  console.log('🎨 Downloading Google Fonts for Brand Campaign Generator\n');

  const fontDir = path.join(__dirname, '../assets/fonts');

  let success = 0;
  let failed = 0;

  for (const font of FONTS) {
    try {
      await downloadFont(font, fontDir);
      success++;
    } catch {
      failed++;
    }
  }

  console.log(`\n✅ Downloaded ${success}/${FONTS.length} fonts`);

  if (failed > 0) {
    console.warn(`⚠️  ${failed} font(s) failed to download`);
  }

  // Vytvoř font manifest
  const manifest = {
    version: '1.0.0',
    source: 'Google Fonts',
    fonts: FONTS.map(f => ({
      file: f.name,
      family: f.family,
      weight: f.weight,
      style: f.style,
    })),
  };

  const manifestPath = path.join(fontDir, 'manifest.json');
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`\n📋 Font manifest: ${manifestPath}`);
}

/**
 * Vytvoř fallback bez stahování (použije CDN)
 */
async function createCDNFallback(): Promise<void> {
  console.log('🌐 Creating CDN fallback configuration\n');

  const fontDir = path.join(__dirname, '../assets/fonts');
  await fs.mkdir(fontDir, { recursive: true });

  const cdnConfig = {
    mode: 'cdn',
    fonts: [
      {
        family: 'Inter',
        weights: [400, 700],
        cdn: 'https://fonts.gstatic.com/s/inter/v13',
      },
      {
        family: 'Roboto',
        weights: [400, 700],
        cdn: 'https://fonts.gstatic.com/s/roboto/v30',
      },
    ],
  };

  const configPath = path.join(fontDir, 'cdn-fallback.json');
  await fs.writeFile(configPath, JSON.stringify(cdnConfig, null, 2));
  console.log(`✅ CDN fallback config: ${configPath}`);
}

// Main
(async () => {
  const args = process.argv.slice(2);
  const useCDN = args.includes('--cdn');

  try {
    if (useCDN) {
      await createCDNFallback();
    } else {
      await downloadAllFonts();
    }

    console.log('\n🎉 Fonts ready!');
  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  }
})();
