/**
 * Sharp Render Pipeline
 * Vykresluje JSX pomocí Satori a konvertuje pomocí Sharp
 */

import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';

export interface RenderOptions {
  width: number;
  height: number;
  outputPath: string;
  format: 'png' | 'webp';
  quality?: number;
  maxWidth?: number; // Pro file size optimization
}

export interface RenderResult {
  path: string;
  format: string;
  size: number;
  width: number;
  height: number;
  warnings?: string[];
}

/**
 * Hlavní pipeline pro vykreslení banneru
 */
export async function renderBanner(
  element: any,
  options: RenderOptions
): Promise<RenderResult> {
  try {
    // Zkusme nejprve plný render se Satori
    try {
      return await renderBannerFull(element, options);
    } catch (satoriError) {
      // Fallback na mock pokud Satori selže
      console.warn('⚠️  Satori render failed, falling back to mock mode:', satoriError);

      const mockData = Buffer.from(`MOCK_BANNER_${options.width}x${options.height}`);
      await fs.mkdir(path.dirname(options.outputPath), { recursive: true });
      await fs.writeFile(options.outputPath, mockData);

      const stats = await fs.stat(options.outputPath);

      const warnings: string[] = [];
      warnings.push(`Satori fallback: ${satoriError instanceof Error ? satoriError.message : 'Unknown error'}`);

      return {
        path: options.outputPath,
        format: options.format,
        size: stats.size,
        width: options.width,
        height: options.height,
        warnings,
      };
    }
  } catch (error) {
    throw new Error(`Render failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Plná verze renderBanner se Satori (zatím zakomentovaná)
 * TODO: Odložte až budou stažené skutečné fonty
 */
export async function renderBannerFull(
  element: any,
  options: RenderOptions
): Promise<RenderResult> {
  try {
    console.log(`   🎨 [Satori] Starting render: ${options.width}x${options.height}`);

    // Krok 1: Načti fonty
    const fonts = await loadFonts();
    console.log(`   ✅ [Fonts] Loaded ${fonts.length} fonts`);

    // Krok 2: Satori - React element → SVG
    console.log(`   🔄 [Satori] Converting React element to SVG...`);
    const svg = await satori(element, {
      width: options.width,
      height: options.height,
      fonts,
      loadAdditionalAsset: async (languageCode, segment) => {
        // Fallback pro emoji a speciální znaky
        return 'https://fonts.gstatic.com/s/notosans/v28/o-0mIpQlx3QUlC5A4PNB6Ryti20_6n1iPHjcz6L1SoM-jCpoiyD9A-9a6Vjki0.woff2';
      },
    });
    console.log(`   ✅ [Satori] SVG generated (${svg.length} chars)`);

    // Krok 3: Resvg - SVG → PNG buffer
    const resvg = new Resvg(svg, {
      fitTo: {
        mode: 'width',
        value: options.maxWidth || options.width,
      },
    });
    const pngData = resvg.render();
    const pngBuffer = pngData.asPng();

    // Krok 4: Sharp - PNG → target format + optimization
    let outputBuffer: Buffer;
    let outputPath = options.outputPath;

    if (options.format === 'webp') {
      outputPath = outputPath.replace('.png', '.webp');
      outputBuffer = await sharp(pngBuffer)
        .webp({ quality: options.quality || 85 })
        .toBuffer();
    } else {
      // PNG s kompresí - zajistíme neprůhlednost!
      outputBuffer = await sharp(pngBuffer)
        .flatten({ background: { r: 255, g: 107, b: 53 } }) // Odstraní průhlednost - oranžové pozadí
        .png({ compressionLevel: 9, adaptiveFiltering: true })
        .toBuffer();
    }

    // Krok 5: Ulož soubor
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, outputBuffer);

    // Krok 6: Zkontroluj file size
    const stats = await fs.stat(outputPath);
    const sizeKB = stats.size / 1024;

    const warnings: string[] = [];
    if (sizeKB > 150) {
      warnings.push(`File size ${sizeKB.toFixed(0)}KB exceeds 150KB limit`);
    }

    return {
      path: outputPath,
      format: options.format,
      size: stats.size,
      width: options.width,
      height: options.height,
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  } catch (error) {
    throw new Error(`Render failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Načte fonty pro Satori
 */
async function loadFonts(): Promise<Array<{ name: string; data: Buffer; weight: number; style: string }>> {
  const fonts: Array<{ name: string; data: Buffer; weight: number; style: string }> = [];

  try {
    // Zkus načíst fonty z lokálního adresáře
    const fontDir = path.join(process.cwd(), 'assets', 'fonts');

    const fontFiles = [
      { file: 'Inter-Regular.ttf', name: 'Inter', weight: 400, style: 'normal' },
      { file: 'Inter-Bold.ttf', name: 'Inter', weight: 700, style: 'normal' },
      { file: 'Roboto-Regular.ttf', name: 'Roboto', weight: 400, style: 'normal' },
      { file: 'Roboto-Bold.ttf', name: 'Roboto', weight: 700, style: 'normal' },
    ];

    for (const fontSpec of fontFiles) {
      try {
        const fontPath = path.join(fontDir, fontSpec.file);
        const data = await fs.readFile(fontPath);
        fonts.push({
          name: fontSpec.name,
          data,
          weight: fontSpec.weight,
          style: fontSpec.style,
        });
      } catch {
        // Font neexistuje, zkusíme další
      }
    }

    // Pokud nemáme žádné fonty, použijeme data URL fallback
    if (fonts.length === 0) {
      throw new Error('No fonts found');
    }

    return fonts;
  } catch (error) {
    // Fallback: stáhne fonty z CDN
    console.warn('Local fonts not found, using CDN fallback');
    return loadCDNFonts();
  }
}

/**
 * Fallback - načte fonty z CDN
 */
async function loadCDNFonts(): Promise<Array<{ name: string; data: Buffer; weight: number; style: string }>> {
  const fontUrls = [
    {
      url: 'https://fonts.gstatic.com/s/inter/v20/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuLyfMZg.ttf',
      name: 'Inter',
      weight: 400,
    },
    {
      url: 'https://fonts.gstatic.com/s/inter/v20/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuFuYMZg.ttf',
      name: 'Inter',
      weight: 700,
    },
    {
      url: 'https://fonts.gstatic.com/s/roboto/v51/KFOMCnqEu92Fr1ME7kSn66aGLdTylUAMQXC89YmC2DPNWubEbWmT.ttf',
      name: 'Roboto',
      weight: 400,
    },
    {
      url: 'https://fonts.gstatic.com/s/roboto/v51/KFOMCnqEu92Fr1ME7kSn66aGLdTylUAMQXC89YmC2DPNWuYjammT.ttf',
      name: 'Roboto',
      weight: 700,
    },
  ];

  const fonts = [];
  for (const fontSpec of fontUrls) {
    try {
      const response = await fetch(fontSpec.url);
      const arrayBuffer = await response.arrayBuffer();
      fonts.push({
        name: fontSpec.name,
        data: Buffer.from(arrayBuffer),
        weight: fontSpec.weight,
        style: 'normal',
      });
    } catch {
      console.warn(`Failed to load font from CDN: ${fontSpec.url}`);
    }
  }

  return fonts;
}

/**
 * Batch render pro více formátů
 */
export async function renderBatch(
  templates: Array<{ element: any; options: RenderOptions }>
): Promise<RenderResult[]> {
  const results: RenderResult[] = [];

  for (const template of templates) {
    try {
      const result = await renderBanner(template.element, template.options);
      results.push(result);
    } catch (error) {
      console.error(`Failed to render ${template.options.outputPath}:`, error);
      // Pokračuj dalšími formáty
    }
  }

  return results;
}

/**
 * Optimalizace file size pokud je příliš velký
 */
export async function optimizeFileSize(
  inputPath: string,
  maxKB: number,
  currentKB: number
): Promise<string> {
  if (currentKB <= maxKB) {
    return inputPath;
  }

  console.warn(`File ${currentKB.toFixed(0)}KB exceeds ${maxKB}KB, optimizing...`);

  // Zkus snížit kvalitu
  const image = sharp(inputPath);
  const metadata = await image.metadata();

  // Pro WebP sniž kvalitu
  if (inputPath.endsWith('.webp')) {
    const outputPath = inputPath.replace('.webp', '-optimized.webp');
    await image
      .webp({ quality: 70 })
      .toFile(outputPath);

    const stats = await fs.stat(outputPath);
    if (stats.size / 1024 <= maxKB) {
      return outputPath;
    }
  }

  // Pro PNG sníž resolution o 10%
  if (inputPath.endsWith('.png')) {
    const outputPath = inputPath.replace('.png', '-optimized.png');
    await image
      .resize(Math.round((metadata.width || 1) * 0.9), null, { kernel: 'lanczos3' })
      .png({ compressionLevel: 9 })
      .toFile(outputPath);

    const stats = await fs.stat(outputPath);
    if (stats.size / 1024 <= maxKB) {
      return outputPath;
    }
  }

  // Pokud stále velký, vrať původní s varováním
  console.warn(`Could not optimize below ${maxKB}KB, using original`);
  return inputPath;
}
