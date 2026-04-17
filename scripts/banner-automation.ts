#!/usr/bin/env tsx
/**
 * OpenClaw Banner Automation Tool
 * Automatizace tvorby reklamních bannerů z master designu
 *
 * Použití:
 *   tsx scripts/banner-automation.ts --input master-design.png --sizes standard
 */

import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';

interface BannerSize {
  name: string;
  width: number;
  height: number;
  format: 'png' | 'jpg' | 'webp';
}

// Standardní reklamní rozměry
const STANDARD_SIZES: BannerSize[] = [
  { name: 'billboard-160x600', width: 160, height: 600, format: 'png' },
  { name: 'leaderboard-728x90', width: 728, height: 90, format: 'png' },
  { name: 'medium-rectangle-300x250', width: 300, height: 250, format: 'png' },
  { name: 'large-rectangle-336x280', width: 336, height: 280, format: 'png' },
  { name: 'skyscraper-120x600', width: 120, height: 600, format: 'png' },
  { name: 'square-250x250', width: 250, height: 250, format: 'png' },
  { name: 'wide-skyscraper-160x600', width: 160, height: 600, format: 'png' },
  { name: 'half-page-300x600', width: 300, height: 600, format: 'png' },
];

interface DesignElements {
  background: string;
  logo: string;
  headline: string;
  cta: string;
  product?: string;
}

class BannerAutomation {
  private outputPath: string;

  constructor(outputPath: string = './output/banners') {
    this.outputPath = outputPath;
  }

  /**
   * Extrakce prvků z master designu
   */
  async extractElements(masterDesignPath: string): Promise<DesignElements> {
    console.log('🔍 Analyzuji master design:', masterDesignPath);

    const image = sharp(masterDesignPath);
    const metadata = await image.metadata();

    console.log('📐 Velikost master designu:', {
      width: metadata.width,
      height: metadata.height,
      format: metadata.format
    });

    // Detekce hlavních zón v obraze
    const zones = await this.detectZones(masterDesignPath);

    return {
      background: masterDesignPath,
      logo: zones.logo || '',
      headline: zones.headline || '',
      cta: zones.cta || '',
      product: zones.product || ''
    };
  }

  /**
   * Detekce zón v master designu pomocí počítačového vidění
   */
  private async detectZones(imagePath: string) {
    // TODO: Implementovat detekci pomocí OpenCV
    // Zatím vracíme placeholder
    return {
      logo: '',
      headline: '',
      cta: '',
      product: ''
    };
  }

  /**
   * Vytvoření banneru pro danou velikost
   */
  async createBanner(
    elements: DesignElements,
    size: BannerSize,
    options: {
      preserveAspectRatio?: boolean;
      backgroundColor?: string;
      quality?: number;
    } = {}
  ): Promise<Buffer> {
    console.log(`🎨 Vytvářím banner: ${size.name} (${size.width}x${size.height})`);

    const {
      preserveAspectRatio = true,
      backgroundColor = '#ffffff',
      quality = 90
    } = options;

    try {
      // Načtení master designu
      const masterImage = sharp(elements.background);

      // Výpočet resize strategie
      const resized = await this.resizeMaster(masterImage, size, preserveAspectRatio);

      // Vytvoření pozadí
      const background = sharp({
        create: {
          width: size.width,
          height: size.height,
          channels: 4,
          background: backgroundColor
        }
      });

      // Kompozice banneru
      const banner = background.composite([
        {
          input: await resized.toBuffer(),
          gravity: 'center'
        }
      ]);

      // Konverze do cílového formátu
      let output = banner;
      if (size.format === 'jpg') {
        output = banner.jpeg({ quality });
      } else if (size.format === 'webp') {
        output = banner.webp({ quality });
      } else {
        output = banner.png({ quality });
      }

      return await output.toBuffer();
    } catch (error) {
      console.error(`❌ Chyba při vytváření banneru ${size.name}:`, error);
      throw error;
    }
  }

  /**
   * Resize strategie pro master design
   */
  private async resizeMaster(
    masterImage: sharp.Sharp,
    targetSize: BannerSize,
    preserveAspectRatio: boolean
  ): Promise<sharp.Sharp> {
    if (preserveAspectRatio) {
      // Fit do cílové velikosti se zachováním poměru
      return masterImage.resize(targetSize.width, targetSize.height, {
        fit: 'inside',
        withoutEnlargement: true
      });
    } else {
      // Stretch na cílovou velikost
      return masterImage.resize(targetSize.width, targetSize.height, {
        fit: 'fill'
      });
    }
  }

  /**
   * Batch processing všech velikostí
   */
  async createBannerSet(
    elements: DesignElements,
    sizes: BannerSize[] = STANDARD_SIZES,
    options?: {
      outputFormat?: 'png' | 'jpg' | 'webp';
      preserveAspectRatio?: boolean;
    }
  ): Promise<Map<string, Buffer>> {
    console.log('🚀 Začínám batch processing bannerů');

    const results = new Map<string, Buffer>();

    // Vytvoření output adresáře
    await fs.mkdir(this.outputPath, { recursive: true });

    for (const size of sizes) {
      try {
        const banner = await this.createBanner(elements, size, options);
        const filename = `${size.name}.${size.format}`;
        results.set(filename, banner);

        // Uložení na disk
        const outputPath = path.join(this.outputPath, filename);
        await fs.writeFile(outputPath, banner);

        console.log(`✅ Uloženo: ${filename}`);
      } catch (error) {
        console.error(`❌ Selhalo: ${size.name}`, error);
      }
    }

    return results;
  }

  /**
   * Optimalizace velikosti bannerů
   */
  async optimizeBanners(
    inputPath: string,
    maxSizeKB: number = 150
  ): Promise<void> {
    console.log('🗜️ Optimalizuji bannery');

    const files = await fs.readdir(inputPath);

    for (const file of files) {
      const filePath = path.join(inputPath, file);

      try {
        const stats = await fs.stat(filePath);
        const sizeKB = stats.size / 1024;

        if (sizeKB > maxSizeKB) {
          console.log(`⚠️  ${file} je příliš velký (${sizeKB.toFixed(2)}KB), optimalizuji...`);

          let image = sharp(filePath);

          // Postupné snižování kvality
          for (let quality = 85; quality >= 50; quality -= 5) {
            const buffer = await image.png({ quality }).toBuffer();
            const newSizeKB = buffer.length / 1024;

            if (newSizeKB <= maxSizeKB) {
              await fs.writeFile(filePath, buffer);
              console.log(`✅ Optimalizováno na ${newSizeKB.toFixed(2)}KB (Q=${quality})`);
              break;
            }
          }
        }
      } catch (error) {
        console.error(`❌ Chyba při optimalizaci ${file}:`, error);
      }
    }
  }

  /**
   * Generování preview HTML
   */
  async generatePreview(bannerFiles: string[]): Promise<string> {
    const html = `<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Banner Preview</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            background: #f5f5f5;
            padding: 20px;
        }
        .banner-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
            gap: 20px;
            margin-top: 20px;
        }
        .banner-item {
            background: white;
            padding: 15px;
            border-radius: 8px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        }
        .banner-item h3 {
            margin: 0 0 10px 0;
            font-size: 14px;
            color: #333;
        }
        .banner-item img {
            max-width: 100%;
            height: auto;
            border: 1px solid #ddd;
        }
        .banner-info {
            margin-top: 10px;
            font-size: 12px;
            color: #666;
        }
    </style>
</head>
<body>
    <h1>🎨 Banner Preview</h1>
    <div class="banner-grid">
        ${bannerFiles.map(file => `
            <div class="banner-item">
                <h3>${path.basename(file, path.extname(file))}</h3>
                <img src="${file}" alt="Banner">
                <div class="banner-info">
                    Velikost: ${path.basename(file)}
                </div>
            </div>
        `).join('')}
    </div>
</body>
</html>`;

    const previewPath = path.join(this.outputPath, 'preview.html');
    await fs.writeFile(previewPath, html);

    return previewPath;
  }
}

// CLI interface
async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.log(`
🎨 OpenClaw Banner Automation Tool

Použití:
  tsx scripts/banner-automation.ts --input <master-design.png> --sizes standard|custom

Příklad:
  tsx scripts/banner-automation.ts --input design.png --sizes standard
    `);
    process.exit(1);
  }

  const inputPath = args[args.indexOf('--input') + 1];
  const sizesType = args[args.indexOf('--sizes') + 1] || 'standard';

  if (!inputPath) {
    console.error('❌ Chybí --input parametr');
    process.exit(1);
  }

  const automation = new BannerAutomation();

  try {
    // Extrakce prvků z master designu
    const elements = await automation.extractElements(inputPath);

    // Vytvoření bannerů
    await automation.createBannerSet(elements, STANDARD_SIZES);

    // Optimalizace
    await automation.optimizeBanners(automation.outputPath);

    // Generování preview
    const bannerFiles = await fs.readdir(automation.outputPath);
    const previewPath = await automation.generatePreview(
      bannerFiles.map(f => path.join(automation.outputPath, f))
    );

    console.log('✅ Hotovo! Preview:', previewPath);
  } catch (error) {
    console.error('❌ Chyba:', error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

export default BannerAutomation;
