#!/usr/bin/env node
/**
 * Eagle CLI - Import brand assetů z Eagle API
 */

import { importBrandFromEagle } from '../eagle/brand-integration.js';
import { syncAllBrandsWithEagle } from '../eagle/brand-integration.js';
import path from 'path';

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  console.log('🦅 Eagle CLI for Brand Campaign Generator\n');

  try {
    switch (command) {
      case 'import':
        // eagle import <brand-name>
        const brandName = args[1];
        if (!brandName) {
          console.error('❌ Brand name required');
          console.log('\nUsage: eagle import <brand-name>');
          console.log('Example: eagle import emailmachine');
          process.exit(1);
        }

        const brandConfigPath = path.join(process.cwd(), 'brands', brandName, 'brand.json');
        await importBrandFromEagle(brandName, brandConfigPath);

        break;

      case 'sync':
        // eagle sync - import all brands from Eagle
        await syncAllBrandsWithEagle();
        break;

      case 'test':
        // eagle test - test Eagle API connection
        await testEagleConnection();
        break;

      default:
        showHelp();
    }

  } catch (error) {
    console.error('\n❌ Error:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

async function testEagleConnection() {
  console.log('🔍 Testing Eagle API connection...\n');

  const { loadEagleConfig } = await import('../eagle/config.js');
  const { EagleClient } = await import('../eagle/client.js');

  const config = await loadEagleConfig();

  if (!config) {
    console.log('❌ Eagle API not configured');
    console.log('\nSetup:');
    console.log('1. Create eagle-config.json with your API key:');
    console.log('   {');
    console.log('     "apiKey": "your-api-key",');
    console.log('     "enabled": true');
    console.log('   }');
    console.log('\n2. Or set environment variable:');
    console.log('   export EAGLE_API_KEY="your-api-key"');
    return;
  }

  console.log(`✅ Eagle API configured`);
  console.log(`   API Key: ${config.apiKey.substring(0, 8)}...`);

  const eagle = new EagleClient({
    apiKey: config.apiKey,
  });

  try {
    // Test API call
    console.log('\n📡 Testing API call...');

    const folders = await eagle.getFolders();

    console.log(`✅ Connection successful!`);
    console.log(`   Found ${folders.length} folders in Eagle`);

    if (folders.length > 0) {
      console.log('\n📁 Available folders:');
      folders.slice(0, 5).forEach(folder => {
        console.log(`   - ${folder.name} (${folder.childrenCount} assets)`);
      });

      if (folders.length > 5) {
        console.log(`   ... and ${folders.length - 5} more`);
      }
    }

  } catch (error) {
    console.error('❌ Connection failed:', error instanceof Error ? error.message : error);
    console.log('\nTroubleshooting:');
    console.log('1. Check API key is correct');
    console.log('2. Verify Eagle API is accessible');
    console.log('3. Check network connection');
  }
}

function showHelp() {
  console.log(`
🦅 Eagle CLI - Import brand assetů z Eagle API

Usage:
  eagle <command> [options]

Commands:
  import <brand>    Import assety pro konkrétní brand
  sync              Synchronizuj všechny brandy z Eagle
  test              Testuj Eagle API připojení

Examples:
  # Import EmailMachine assety
  eagle import emailmachine

  # Import všech brandů z Eagle
  eagle sync

  # Test Eagle API
  eagle test

Setup:
  1. Vytvoř eagle-config.json:
     {
       "apiKey": "your-eagle-api-key",
       "enabled": true
     }

  2. Nebo použij ENV proměnnou:
     export EAGLE_API_KEY="your-api-key"

API Documentation:
  https://developer.eagle.cool/web-api
`);
}

main().catch(console.error);