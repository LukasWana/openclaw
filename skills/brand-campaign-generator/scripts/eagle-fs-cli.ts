#!/usr/bin/env node
/**
 * Eagle File System CLI
 * Import brand assetů přímo z Eagle desktop app složek
 */

import { importEagleAssetsToBrand, findEagleAssets } from '../eagle/fs-integration.js';

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  console.log('📂 Eagle FS CLI - File System Integration\n');

  switch (command) {
    case 'scan':
      // eagle scan <brand-name> <eagle-path>
      const scanBrand = args[1];
      const scanPath = args[2];

      if (!scanBrand || !scanPath) {
        console.error('❌ Brand name and Eagle path required');
        console.log('\nUsage: eagle scan <brand-name> <eagle-path>');
        console.log('Example: eagle scan emailmachine "C:/Users/Jmeno/Eagle/Moje Brand"');
        process.exit(1);
      }

      const assets = await findEagleAssets(scanBrand, scanPath);

      console.log('\n📊 Scan Results:');
      console.log(`   Loga: ${assets.logos.length}`);
      console.log(`   Master vizuály: ${assets.masterVisuals.length}`);
      console.log(`   Backgroundy: ${assets.backgrounds.length}`);
      console.log(`   Palety: ${assets.palettes.length}`);

      if (assets.logos.length > 0) {
        console.log('\n🎯 Found logos:');
        assets.logos.forEach(logo => console.log(`   - ${path.basename(logo)}`));
      }

      if (assets.masterVisuals.length > 0) {
        console.log('\n🖼️  Found master visuals:');
        assets.masterVisuals.forEach(master => console.log(`   - ${path.basename(master)}`));
      }

      break;

    case 'import':
      // eagle import <brand-name> <eagle-path>
      const importBrand = args[1];
      const importPath = args[2];

      if (!importBrand || !importPath) {
        console.error('❌ Brand name and Eagle path required');
        console.log('\nUsage: eagle import <brand-name> <eagle-path>');
        console.log('Example: eagle import emailmachine "C:/Users/Jmeno/Eagle/Moje Brand"');
        process.exit(1);
      }

      await importEagleAssetsToBrand(importBrand, importPath);
      break;

    default:
      showHelp();
  }
}

function showHelp() {
  console.log(`
📂 Eagle FS CLI - File System Integration

Usage:
  eagle <command> [options]

Commands:
  scan <brand> <path>   Prohledej Eagle složku pro brand assety
  import <brand> <path> Import assety do brand složky

Examples:
  # Prohledej EmailMachine assety
  eagle scan emailmachine "C:/Users/Jmeno/Documents/Eagle/EmailMachine"

  # Import assety do systému
  eagle import emailmachine "C:/Users/Jmeno/Documents/Eagle/EmailMachine"

  # Import s konkrétní složkou
  eagle import emailmachine "C:/Eagle/Brands/EmailMachine"

Typické Eagle cesty:
  Windows: C:/Users/<Jmeno>/Documents/Eagle
  macOS: ~/Documents/Eagle nebo ~/Library/Application Support/Eagle
  Linux: ~/Eagle nebo ~/Documents/Eagle

Hledané assety:
  🎯 Loga: logo, mark, icon, brand
  🖼️  Master vizuály: master, hero, main, primary
  🌄 Backgroundy: background, texture, pattern
  🎨 Palety: palette, color, swatch

Výhoda oproti API:
  ✅ Rychlejší - čte přímo ze souborů
  ✅ Spolehlivé - funguje offline
  ✅ Jednodušší - bez HTTP requestů
  ✅ Bez API klíče - čte vaše lokální data
`);
}

main().catch(console.error);