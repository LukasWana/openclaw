/**
 * Eagle File System Integration
 * Čte assety přímo z Eagle desktop app složek
 */

import fs from 'fs/promises';
import path from 'path';

interface EagleFolderConfig {
  path: string;
  name: string;
}

interface EagleFileSystemConfig {
  folders: EagleFolderConfig[];
}

let eagleFsConfig: EagleFileSystemConfig | null = null;

/**
 * Načte konfiguraci Eagle file systému
 */
export async function loadEagleFsConfig(): Promise<EagleFileSystemConfig | null> {
  try {
    const configPath = path.join(process.cwd(), 'eagle-fs-config.json');
    const configContent = await fs.readFile(configPath, 'utf-8');
    eagleFsConfig = JSON.parse(configContent);
    return eagleFsConfig;
  } catch {
    // Konfigurace neexistuje
    return null;
  }
}

/**
 * Nastaví Eagle file systém konfiguraci
 */
export function setEagleFsConfig(config: EagleFileSystemConfig): void {
  eagleFsConfig = config;
}

/**
 * Získá konfiguraci
 */
export function getEagleFsConfig(): EagleFileSystemConfig | null {
  return eagleFsConfig;
}

/**
 * Hledá Eagle assety v zadané složce
 */
export async function findEagleAssets(
  brandName: string,
  searchPath: string
): Promise<{
  logos: string[];
  masterVisuals: string[];
  backgrounds: string[];
  palettes: string[];
}> {
  console.log(`🔍 Searching for ${brandName} assets in: ${searchPath}`);

  const result = {
    logos: [] as string[],
    masterVisuals: [] as string[],
    backgrounds: [] as string[],
    palettes: [] as string[],
  };

  try {
    // Rekurzivně prohledej složky
    await searchDirectory(searchPath, brandName, result);

    console.log(`✅ Found assets:`);
    console.log(`   Loga: ${result.logos.length}`);
    console.log(`   Master vizuály: ${result.masterVisuals.length}`);
    console.log(`   Backgroundy: ${result.backgrounds.length}`);
    console.log(`   Palety: ${result.palettes.length}`);

    return result;

  } catch (error) {
    console.error(`❌ Error searching Eagle assets: ${error}`);
    return result;
  }
}

/**
 * Rekurzivně prohledá složky a hledá brand assety
 */
async function searchDirectory(
  dirPath: string,
  brandName: string,
  result: {
    logos: string[];
    masterVisuals: string[];
    backgrounds: string[];
    palettes: string[];
  }
): Promise<void> {
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);

      if (entry.isDirectory()) {
        // Rekurzivně prohledej podsložky (max 2 úrovně hloubky)
        await searchDirectory(fullPath, brandName, result);
      } else if (entry.isFile()) {
        // Kategorizuj soubory podle názvu a přípony
        const fileName = entry.name.toLowerCase();
        const brandLower = brandName.toLowerCase();

        // Hledáme soubory které obsahují brand název
        if (!fileName.includes(brandLower)) {
          continue;
        }

        // Logo soubory
        if (fileName.includes('logo') ||
            fileName.includes('mark') ||
            fileName.includes('icon') ||
            fileName.includes('brand')) {
          if (fileName.endsWith('.png') ||
              fileName.endsWith('.jpg') ||
              fileName.endsWith('.jpeg') ||
              fileName.endsWith('.svg')) {
            result.logos.push(fullPath);
          }
        }

        // Master vizuály
        if (fileName.includes('master') ||
            fileName.includes('hero') ||
            fileName.includes('main') ||
            fileName.includes('primary')) {
          if (fileName.endsWith('.png') ||
              fileName.endsWith('.jpg') ||
              fileName.endsWith('.jpeg')) {
            result.masterVisuals.push(fullPath);
          }
        }

        // Background textury
        if (fileName.includes('background') ||
            fileName.includes('texture') ||
            fileName.includes('pattern')) {
          if (fileName.endsWith('.png') ||
              fileName.endsWith('.jpg') ||
              fileName.endsWith('.jpeg')) {
            result.backgrounds.push(fullPath);
          }
        }

        // Barevné palety
        if (fileName.includes('palette') ||
            fileName.includes('color') ||
            fileName.includes('swatch')) {
          if (fileName.endsWith('.png') ||
              fileName.endsWith('.jpg') ||
              fileName.endsWith('.json')) {
            result.palettes.push(fullPath);
          }
        }
      }
    }
  } catch (error) {
    // Složka není přístupná - ignorovat
  }
}

/**
 * Importuje Eagle assety do brand složky
 */
export async function importEagleAssetsToBrand(
  brandName: string,
  eaglePath: string
): Promise<void> {
  console.log(`📂 Importing Eagle assets from: ${eaglePath}`);

  // Najdi assety v Eagle složce
  const assets = await findEagleAssets(brandName, eaglePath);

  if (assets.logos.length === 0 &&
      assets.masterVisuals.length === 0 &&
      assets.backgrounds.length === 0) {
    console.warn(`⚠️  No ${brandName} assets found in ${eaglePath}`);
    return;
  }

  // Vytvoř brand složku a assets pod-složku
  const brandDir = path.join(process.cwd(), 'brands', brandName);
  const assetsDir = path.join(brandDir, 'assets');

  await fs.mkdir(assetsDir, { recursive: true });

  let importCount = 0;

  // Kopíruj loga
  for (const logoPath of assets.logos) {
    const fileName = path.basename(logoPath);
    const destPath = path.join(assetsDir, fileName);

    await fs.copyFile(logoPath, destPath);
    console.log(`   ✅ Logo: ${fileName}`);
    importCount++;
  }

  // Kopíruj master vizuály
  for (const masterPath of assets.masterVisuals.slice(0, 1)) { // Jen jeden master
    const fileName = `master-visual${path.extname(masterPath)}`;
    const destPath = path.join(assetsDir, fileName);

    await fs.copyFile(masterPath, destPath);
    console.log(`   ✅ Master visual: ${fileName}`);
    importCount++;
  }

  // Kopíruj background textury (max 3)
  for (let i = 0; i < Math.min(assets.backgrounds.length, 3); i++) {
    const bgPath = assets.backgrounds[i];
    const fileName = `background-${i + 1}${path.extname(bgPath)}`;
    const destPath = path.join(assetsDir, fileName);

    await fs.copyFile(bgPath, destPath);
    console.log(`   ✅ Background ${i + 1}: ${fileName}`);
    importCount++;
  }

  console.log(`\n✅ Imported ${importCount} assets from Eagle`);
  console.log(`📁 Destination: ${assetsDir}`);

  // Aktualizuj brand.json
  await updateBrandJsonWithEagleAssets(brandDir, assets);
}

/**
 * Aktualizuje brand.json s Eagle asset cestami
 */
async function updateBrandJsonWithEagleAssets(
  brandDir: string,
  assets: {
    logos: string[];
    masterVisuals: string[];
    backgrounds: string[];
    palettes: string[];
  }
): Promise<void> {
  const brandJsonPath = path.join(brandDir, 'brand.json');

  try {
    // Přečti existující brand.json
    const brandContent = await fs.readFile(brandJsonPath, 'utf-8');
    const brandConfig = JSON.parse(brandContent);

    // Přidej Eagle assety
    if (assets.logos.length > 0) {
      brandConfig.eagleLogos = {};
      for (const logoPath of assets.logos) {
        const fileName = path.basename(logoPath);

        if (fileName.includes('logo-full')) {
          brandConfig.eagleLogos.full = `./brands/${path.basename(brandDir)}/assets/${fileName}`;
        } else if (fileName.includes('logo-mark')) {
          brandConfig.eagleLogos.mark = `./brands/${path.basename(brandDir)}/assets/${fileName}`;
        } else if (fileName.includes('logo-inverted')) {
          brandConfig.eagleLogos.inverted = `./brands/${path.basename(brandDir)}/assets/${fileName}`;
        } else {
          // Full logo jako fallback
          brandConfig.eagleLogos.full = `./brands/${path.basename(brandDir)}/assets/${fileName}`;
        }
      }
    }

    if (assets.masterVisuals.length > 0) {
      const masterPath = assets.masterVisuals[0];
      brandConfig.masterVisual = `./brands/${path.basename(brandDir)}/assets/${path.basename(masterPath)}`;
    }

    if (assets.backgrounds.length > 0) {
      brandConfig.backgrounds = assets.backgrounds.map(bgPath =>
        `./brands/${path.basename(brandDir)}/assets/${path.basename(bgPath)}`
      );
    }

    // Přidej Eagle metadata
    brandConfig.eagle = {
      importedAt: new Date().toISOString(),
      source: 'eagle-fs',
      assetCount: assets.logos.length + assets.masterVisuals.length + assets.backgrounds.length,
    };

    // Ulož aktualizovaný config
    await fs.writeFile(brandJsonPath, JSON.stringify(brandConfig, null, 2));

    console.log(`✅ Updated: ${brandJsonPath}`);

  } catch (error) {
    console.warn(`⚠️  Could not update brand.json: ${error}`);
  }
}
