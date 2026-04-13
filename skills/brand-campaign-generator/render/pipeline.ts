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
  jsxTemplate: string,
  options: RenderOptions
): Promise<RenderResult> {
  try {
    // MVP Mock - zatím jen simuluje vykreslení
    // V plné verzi zde bude Satori + Sharp pipeline
    console.log('⚠️  Rendering in MVP mock mode (Satori requires actual fonts)');

    // Simulace vykreslení
    const mockData = Buffer.from(`MOCK_BANNER_${options.width}x${options.height}`);

    // Vytvoř output adresář
    await fs.mkdir(path.dirname(options.outputPath), { recursive: true });
    await fs.writeFile(options.outputPath, mockData);

    const stats = await fs.stat(options.outputPath);

    const warnings: string[] = [];
    warnings.push('MVP mock mode - using placeholder instead of actual banner');

    return {
      path: options.outputPath,
      format: options.format,
      size: stats.size,
      width: options.width,
      height: options.height,
      warnings,
    };
  } catch (error) {
    throw new Error(`Render failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Plná verze renderBanner se Satori (zatím zakomentovaná)
 * TODO: Odložte až budou stažené skutečné fonty
 */
export async function renderBannerFull(
  jsxTemplate: string,
  options: RenderOptions
): Promise<RenderResult> {
  try {
    // Krok 1: Načti fonty
    const fonts = await loadFonts();

    // Krok 2: Satori - JSX → SVG
    const svg = await satori(jsxToElement(jsxTemplate), {
      width: options.width,
      height: options.height,
      fonts,
      loadAdditionalAsset: async (languageCode, segment) => {
        // Fallback pro emoji a speciální znaky
        return 'https://fonts.gstatic.com/s/notosans/v28/o-0mIpQlx3QUlC5A4PNB6Ryti20_6n1iPHjcz6L1SoM-jCpoiyD9A-9a6Vjki0.woff2';
      },
    });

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
      // PNG s kompresí
      outputBuffer = await sharp(pngBuffer)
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
    'https://fonts.gstatic.com/s/inter/v13/UcCO3FwrK3iLTeHuS_fvQtMwCp50KnMw2boKoduKmMEVuLyfAZ9hjp-Ek-_EeA.woff2',
    'https://fonts.gstatic.com/s/inter/v13/UcCO3FwrK3iLTeHuS_fvQtMwCp50KnMw2boKoduKmMEVuGKYAZ9hjp-Ek-_EeA.woff2',
  ];

  const fonts = [];
  for (let i = 0; i < fontUrls.length; i++) {
    try {
      const response = await fetch(fontUrls[i]);
      const arrayBuffer = await response.arrayBuffer();
      fonts.push({
        name: 'Inter',
        data: Buffer.from(arrayBuffer),
        weight: i === 0 ? 400 : 700,
        style: 'normal',
      });
    } catch {
      console.warn(`Failed to load font from CDN: ${fontUrls[i]}`);
    }
  }

  return fonts;
}

/**
 * Pomocná funkce pro převod JSX stringu na React-like element
 */
function jsxToElement(jsxString: string): any {
  // Sarti očekává React-like element, my máme JSX string
  // Pro MVP použijeme jednoduchý wrapper
  return {
    type: 'div',
    props: {
      style: {
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
      },
      children: [jsxString],
    },
  };
}

/**
 * Batch render pro více formátů
 */
export async function renderBatch(
  templates: Array<{ jsx: string; options: RenderOptions }>
): Promise<RenderResult[]> {
  const results: RenderResult[] = [];

  for (const template of templates) {
    try {
      const result = await renderBanner(template.jsx, template.options);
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
