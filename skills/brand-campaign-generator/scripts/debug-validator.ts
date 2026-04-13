#!/usr/bin/env node
/**
 * Debug script pro validator paths
 */

import path from 'path';
import fs from 'fs/promises';

async function debugPaths() {
  const briefPath = './campaigns/test-campaign.json';
  const brand = 'testbrand';

  console.log('🔍 Debug validator paths\n');
  console.log(`Brief path: ${briefPath}`);
  console.log(`Brand: ${brand}\n`);

  // Co validator hledá
  const briefDir = path.dirname(briefPath);
  const expectedBrandPath = path.join(briefDir, '../../brands', brand, 'brand.json');

  console.log(`Brief dirname: ${briefDir}`);
  console.log(`Expected brand path: ${expectedBrandPath}`);
  console.log(`Resolved: ${path.resolve(expectedBrandPath)}\n`);

  // Co skutečně existuje
  const actualBrandPath = path.join('brands', brand, 'brand.json');
  console.log(`Actual brand path: ${actualBrandPath}`);
  console.log(`Resolved: ${path.resolve(actualBrandPath)}\n`);

  // Test existenc
  const exists = await fs.access(actualBrandPath).then(() => true).catch(() => false);
  console.log(`Brand exists: ${exists}\n`);

  // Co když brief není v campaigns ale v jiné cestě?
  const altBrief = './skills/brand-campaign-generator/campaigns/test-campaign.json';
  const altBriefDir = path.dirname(altBrief);
  const altExpectedPath = path.join(altBriefDir, '../../brands', brand, 'brand.json');

  console.log(`Alternative brief: ${altBrief}`);
  console.log(`Alternative expected brand: ${altExpectedPath}`);
  console.log(`Resolved: ${path.resolve(altExpectedPath)}\n`);
}

debugPaths().catch(console.error);
