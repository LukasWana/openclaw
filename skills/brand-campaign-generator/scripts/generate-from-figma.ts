#!/usr/bin/env node
/**
 * Generate banners from Figma templates
 * Usage: generate-from-figma --brand=<brand> --format=<name> [--dry-run]
 */

import { FigmaClient } from '../figma/client.js';
import { FigmaLayoutAdapter } from '../layout/figma-adapter.js';
import { renderBanner } from '../render/pipeline.js';
// import { saveBannerToEagle } from '../eagle/banner-saver.js'; // TODO: Implement Eagle integration
import fs from 'fs/promises';
import path from 'path';

interface FigmaConfig {
  fileKey: string;
  templates: Record<string, { frameName: string; required: string[] }>;
}

async function main() {
  const args = process.argv.slice(2);
  const brand = args.find(a => a.startsWith('--brand='))?.split('=')[1];
  const format = args.find(a => a.startsWith('--format='))?.split('=')[1];
  const dryRun = args.includes('--dry-run');

  if (!brand || !format) {
    console.error('Usage: generate-from-figma --brand=<brand> --format=<name> [--dry-run]');
    process.exit(1);
  }

  console.log(`🎨 Generating ${format} for ${brand}...\n`);

  // Load configs
  const brandPath = path.join(process.cwd(), 'brands', brand, 'brand.json');
  const figmaConfigPath = path.join(process.cwd(), 'brands', brand, 'figma-templates.json');

  const [brandData, figmaConfig] = await Promise.all([
    fs.readFile(brandPath, 'utf-8').then(JSON.parse),
    fs.readFile(figmaConfigPath, 'utf-8').then(JSON.parse as () => FigmaConfig)
  ]);

  // Check token
  const token = process.env.FIGMA_TOKEN;
  if (!token) {
    throw new Error('FIGMA_TOKEN environment variable required');
  }

  // Initialize
  const client = new FigmaClient(token);
  const adapter = new FigmaLayoutAdapter();

  // Test connection
  const connected = await client.testConnection();
  if (!connected) {
    throw new Error('Cannot connect to Figma API - check FIGMA_TOKEN');
  }

  // Get template config
  const templateConfig = figmaConfig.templates[format];
  if (!templateConfig) {
    throw new Error(`Format ${format} not found in figma-templates.json`);
  }

  // Fetch template
  console.log(`   📥 Fetching from Figma...`);
  const template = await client.fetchTemplate(
    figmaConfig.fileKey,
    templateConfig.frameName,
    templateConfig.required
  );
  console.log(`   ✅ Template fetched\n`);

  // Create React element
  const element = adapter.createElement(template, brandData, {
    headline: 'Your Headline',
    cta: 'Call to Action'
  });

  // Render
  const outputPath = path.join('./output-figma', `${format}.png`);
  console.log(`   🎨 Rendering...`);
  const renderResult = await renderBanner(element, {
    width: template.width,
    height: template.height,
    outputPath,
    format: 'png'
  });

  // Save to Eagle (TODO: Implement Eagle integration)
  if (!dryRun) {
    console.log(`   🦅 Eagle integration - coming soon!`);
    console.log(`   📁 Banner saved to: ${outputPath}\n`);
  } else {
    console.log(`   🧪 Dry run - skipped Eagle save\n`);
  }

  console.log(`✅ Done! Banner saved to ${outputPath}`);
}

main().catch(error => {
  console.error('❌ Error:', error.message);
  process.exit(1);
});