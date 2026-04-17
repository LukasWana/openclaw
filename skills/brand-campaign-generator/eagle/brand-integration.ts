/**
 * Eagle Brand Integration
 * Importuje brand assety z Eagle API a vytváří brand konfigurace
 */

import fs from 'fs/promises';
import path from 'path';
import { EagleClient } from './client.js';
import { loadEagleConfig } from './config.js';

interface BrandEnhancement {
  logos: {
    full?: string;
    mark?: string;
    inverted?: string;
  };
  masterVisual?: string;
  backgrounds: string[];
  palette?: {
    primary: string;
    secondary?: string;
    accent?: string;
    neutral: string[];
  };
}

/**
 * Importuje brand assety z Eagle a rozšíří brand.json
 */
export async function importBrandFromEagle(
  brandName: string,
  brandConfigPath: string
): Promise<BrandEnhancement> {
  console.log(`🦅 Importing brand assets from Eagle: ${brandName}\n`);

  // Načti Eagle API klíč
  const eagleConfig = await loadEagleConfig();

  if (!eagleConfig) {
    console.warn('⚠️  Eagle API not configured, skipping import');
    return {};
  }

  const eagle = new EagleClient({
    apiKey: eagleConfig.apiKey,
  });

  const enhancement: BrandEnhancement = {
    logos: {},
    backgrounds: [],
  };

  try {
    // 1. Import log
    console.log('📋 Step 1: Importing logos...');
    const logoFull = await eagle.downloadLogo(brandName, 'full');
    const logoMark = await eagle.downloadLogo(brandName, 'mark');

    if (logoFull) {
      const logoPath = await saveAssetToFile(
        logoFull.buffer,
        brandName,
        'logo-full.png'
      );
      enhancement.logos.full = logoPath;
      console.log(`   ✅ Full logo: ${logoPath}`);
    }

    if (logoMark) {
      const logoPath = await saveAssetToFile(
        logoMark.buffer,
        brandName,
        'logo-mark.png'
      );
      enhancement.logos.mark = logoPath;
      console.log(`   ✅ Logo mark: ${logoPath}`);
    }

    // 2. Import master vizuál
    console.log('\n🖼️  Step 2: Importing master visual...');
    const masterVisual = await eagle.downloadMasterVisual(brandName);

    if (masterVisual) {
      const masterPath = await saveAssetToFile(
        masterVisual.buffer,
        brandName,
        'master-visual.png'
      );
      enhancement.masterVisual = masterPath;
      console.log(`   ✅ Master visual: ${masterPath}`);
    }

    // 3. Import background textury
    console.log('\n🌄 Step 3: Importing backgrounds...');
    const backgrounds = await eagle.downloadBackgrounds(brandName, 3);

    for (let i = 0; i < backgrounds.length; i++) {
      const bg = backgrounds[i];
      const bgPath = await saveAssetToFile(
        bg.buffer,
        brandName,
        `background-${i + 1}.png`
      );
      enhancement.backgrounds.push(bgPath);
      console.log(`   ✅ Background ${i + 1}: ${bgPath}`);
    }

    // 4. Import barev
    console.log('\n🎨 Step 4: Importing color palette...');
    try {
      const palette = await eagle.extractBrandPalette(brandName);
      enhancement.palette = palette;
      console.log(`   ✅ Primary: ${palette.primary}`);
      if (palette.secondary) console.log(`   ✅ Secondary: ${palette.secondary}`);
      if (palette.accent) console.log(`   ✅ Accent: ${palette.accent}`);
      console.log(`   ✅ Neutral: ${palette.neutral.length} colors`);
    } catch (error) {
      console.warn(`   ⚠️  Could not extract palette: ${error}`);
    }

    // 5. Aktualizuj brand.json
    console.log('\n📝 Step 5: Updating brand.json...');
    await updateBrandConfig(brandConfigPath, enhancement);

    console.log('\n✅ Brand import complete!');

    return enhancement;

  } catch (error) {
    console.error(`\n❌ Eagle import failed: ${error}`);
    throw error;
  }
}

/**
 * Uloží asset do souboru
 */
async function saveAssetToFile(
  buffer: Buffer,
  brandName: string,
  fileName: string
): Promise<string> {
  const assetsDir = path.join(process.cwd(), 'brands', brandName, 'assets');
  await fs.mkdir(assetsDir, { recursive: true });

  const filePath = path.join(assetsDir, fileName);
  await fs.writeFile(filePath, buffer);

  return filePath;
}

/**
 * Aktualizuje brand.json o Eagle assety
 */
async function updateBrandConfig(
  brandConfigPath: string,
  enhancement: BrandEnhancement
): Promise<void> {
  // Přečti existující brand.json
  const brandContent = await fs.readFile(brandConfigPath, 'utf-8');
  const brandConfig = JSON.parse(brandContent);

  // Přidej Eagle assety
  if (enhancement.logos.full || enhancement.logos.mark) {
    brandConfig.logo = {
      ...brandConfig.logo,
      ...enhancement.logos,
    };
  }

  // Přidej master vizuál
  if (enhancement.masterVisual) {
    brandConfig.masterVisual = enhancement.masterVisual;
  }

  // Přidej backgroundy
  if (enhancement.backgrounds.length > 0) {
    brandConfig.backgrounds = enhancement.backgrounds;
  }

  // Aktualizuj paletu pokud existuje
  if (enhancement.palette) {
    brandConfig.palette = {
      ...brandConfig.palette,
      ...enhancement.palette,
    };
  }

  // Přidej Eagle metadata
  brandConfig.eagle = {
    importedAt: new Date().toISOString(),
    hasLogos: !!(enhancement.logos.full || enhancement.logos.mark),
    hasMasterVisual: !!enhancement.masterVisual,
    hasBackgrounds: enhancement.backgrounds.length > 0,
  };

  // Ulož aktualizovaný config
  await fs.writeFile(brandConfigPath, JSON.stringify(brandConfig, null, 2));

  console.log(`   ✅ Updated: ${brandConfigPath}`);
}

/**
 * Synchronizuje všechny brandy s Eagle
 */
export async function syncAllBrandsWithEagle(): Promise<void> {
  console.log('🦅 Syncing all brands with Eagle...\n');

  const eagleConfig = await loadEagleConfig();

  if (!eagleConfig) {
    console.warn('⚠️  Eagle API not configured');
    return;
  }

  const eagle = new EagleClient({
    apiKey: eagleConfig.apiKey,
  });

  // Najdi všechny brand foldery
  const folders = await eagle.getFolders();

  console.log(`Found ${folders.length} folders in Eagle\n`);

  for (const folder of folders) {
    // Přeškoň název folderu na brand název
    const brandName = folder.name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-');

    const brandConfigPath = path.join(process.cwd(), 'brands', brandName, 'brand.json');

    try {
      // Zkontroluj jestli brand existuje
      await fs.access(brandConfigPath);

      console.log(`📦 Syncing: ${folder.name} → ${brandName}`);

      await importBrandFromEagle(brandName, brandConfigPath);

    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        console.log(`   ⚠️  Brand does not exist, creating new...`);

        // Vytvoř nový brand z Eagle
        await createBrandFromEagle(brandName, folder.id, eagle);
      } else {
        console.error(`   ❌ Error: ${error}`);
      }
    }

    console.log('');
  }

  console.log('✅ Brand sync complete!');
}

/**
 * Vytvoří nový brand z Eagle folderu
 */
async function createBrandFromEagle(
  brandName: string,
  folderId: string,
  eagle: EagleClient
): Promise<void> {
  console.log(`   📝 Creating new brand: ${brandName}`);

  // Získej assety z Eagle
  const assets = await eagle.getAssets({
    folders: [folderId],
    limit: 50,
  });

  if (assets.length === 0) {
    console.log(`   ⚠️  No assets found in folder`);
    return;
  }

  // Vytvoř brand adresář
  const brandDir = path.join(process.cwd(), 'brands', brandName);
  await fs.mkdir(brandDir, { recursive: true });
  await fs.mkdir(path.join(brandDir, 'assets'), { recursive: true });

  // Kategorizuj assety
  const logos = assets.filter(a =>
    a.tags.some(t => ['logo', 'mark', 'icon'].includes(t.toLowerCase()))
  );

  const palettes = assets.filter(a =>
    a.tags.some(t => ['color', 'palette'].includes(t.toLowerCase()))
  );

  // Vytvoř základní brand config
  const brandConfig = {
    name: brandName.charAt(0).toUpperCase() + brandName.slice(1),
    palette: {
      primary: '#FF6B35',
      secondary: '#4ECDC4',
      accent: '#FFE66D',
      neutral: ['#FFFFFF', '#F7F7F7', '#E0E0E0', '#999999', '#666666', '#333333'],
    },
    typography: {
      headline: {
        family: 'Inter',
        weights: [700, 900],
      },
      body: {
        family: 'Inter',
        weights: [400, 500],
      },
    },
    logo: {},
    eagle: {
      importedAt: new Date().toISOString(),
      source: 'eagle',
      folderId: folderId,
      assetCount: assets.length,
    },
  };

  // Stáhni a ulož logo
  if (logos.length > 0) {
    const bestLogo = logos.reduce((best, current) =>
      (current.width * current.height) > (best.width * best.height) ? current : best
    );

    const logoBuffer = await eagle.downloadImage(bestLogo.url);
    const logoPath = path.join(brandDir, 'assets', 'logo-full.png');
    await fs.writeFile(logoPath, logoBuffer);

    brandConfig.logo = {
      full: './brands/' + brandName + '/assets/logo-full.png',
      min_size_px: 32,
      clear_space_ratio: 0.5,
    };

    console.log(`   ✅ Imported logo: ${bestLogo.name}`);
  }

  // Ulož brand config
  const brandConfigPath = path.join(brandDir, 'brand.json');
  await fs.writeFile(brandConfigPath, JSON.stringify(brandConfig, null, 2));

  console.log(`   ✅ Created: ${brandConfigPath}`);
}