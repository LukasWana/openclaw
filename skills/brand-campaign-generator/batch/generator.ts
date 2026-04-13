/**
 * Batch Format Generator
 * Zpracuje všechny formáty najednou
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { LayoutSolver } from '../solver/simple-solver.js';
import { generateBannerTemplate, renderWarnings } from '../layout/renderer.js';
import { renderBanner, optimizeFileSize } from '../render/pipeline.js';
import type { Element, LayoutConstraints } from '../solver/simple-solver.js';
import type { CampaignBrief } from '../schemas/validator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface FormatPreset {
  width: number;
  height: number;
  safe_zone: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  layout: 'stacked' | 'side-by-side' | 'overlay' | 'minimal';
  logo_position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
  cta_position: 'bottom' | 'top' | 'left' | 'right' | 'center';
  max_file_kb: number;
  formats: string[];
}

export interface GeneratorResult {
  format: string;
  platform: string;
  success: boolean;
  path?: string;
  size?: number;
  warnings?: string[];
  error?: string;
}

/**
 * Hlavní funkce pro generování všech bannerů
 */
export async function generateCampaign(
  brief: CampaignBrief,
  brandData: any,
  outputDir: string
): Promise<GeneratorResult[]> {
  const results: GeneratorResult[] = [];

  // Načti presets
  const presetsPath = path.join(__dirname, '../formats/presets.json');
  const presetsContent = await fs.readFile(presetsPath, 'utf-8');
  const presets: Record<string, FormatPreset> = JSON.parse(presetsContent);

  // Pro každý formát v briefu
  for (const formatKey of brief.formats) {
    // Najdi preset v jakékoliv platformě
    let preset: FormatPreset | null = null;
    let platform = '';

    for (const plat of ['meta', 'sklik', 'google']) {
      if (presets[plat] && presets[plat][formatKey]) {
        preset = presets[plat][formatKey];
        platform = plat;
        break;
      }
    }

    if (!preset) {
      results.push({
        format: formatKey,
        platform: 'unknown',
        success: false,
        error: `Format ${formatKey} not found in presets`,
      });
      continue;
    }

    // Generuj banner
    try {
      const result = await generateSingleFormat(
        brief,
        brandData,
        preset,
        formatKey,
        platform,
        outputDir
      );
      results.push(result);
    } catch (error) {
      results.push({
        format: formatKey,
        platform,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  return results;
}

/**
 * Generuje jeden formát
 */
async function generateSingleFormat(
  brief: CampaignBrief,
  brandData: any,
  preset: FormatPreset,
  formatKey: string,
  platform: string,
  outputDir: string
): Promise<GeneratorResult> {
  // 1. Připrav elementy
  const elements: Element[] = [
    {
      id: 'logo',
      type: 'logo',
      idealX: 0,
      idealY: 0,
      idealW: 150,
      idealH: 50,
      priority: 5,
    },
    {
      id: 'headline',
      type: 'headline',
      idealX: 0,
      idealY: 60,
      idealW: preset.width - 40,
      idealH: 60,
      priority: 1,
    },
    {
      id: 'cta',
      type: 'cta',
      idealX: 0,
      idealY: preset.height - 50,
      idealW: 150,
      idealH: 40,
      priority: 2,
    },
  ];

  // Přidej subheadline pokud existuje
  if (brief.copy.subheadline) {
    elements.push({
      id: 'subheadline',
      type: 'subheadline',
      idealX: 0,
      idealY: 120,
      idealW: preset.width - 40,
      idealH: 30,
      priority: 3,
    });
  }

  // Přidej product pokud je to vizuální kampaň
  if (brief.campaign_goal === 'awareness' || brief.campaign_goal === 'promo') {
    elements.push({
      id: 'product',
      type: 'product',
      idealX: 0,
      idealY: 0,
      idealW: preset.width,
      idealH: preset.height * 0.4,
      priority: 4,
    });
  }

  // 2. Vytvoř constraints
  const constraints: LayoutConstraints = {
    width: preset.width,
    height: preset.height,
    safeZone: preset.safe_zone,
    minHeadlineSize: 20,
    minBodySize: 14,
    minCtaSize: 14,
    minLogoSize: 24,
    ctaPadding: 12,
    maxHeadlineChars: 100,
    maxBodyChars: 150,
  };

  // 3. Vyřeš layout
  const priorities = ['cta', 'headline', 'value_prop', 'subheadline', 'logo'];
  const solution = LayoutSolver.solve(elements, constraints, priorities);

  // 4. Generuj JSX
  const context = {
    brand: brandData,
    format: {
      width: preset.width,
      height: preset.height,
      layout: preset.layout,
    },
  };

  const jsx = generateBannerTemplate(solution, context);

  // 5. Renderuj
  const outputPath = path.join(
    outputDir,
    platform,
    `${brief.campaign_id}_${formatKey}.png`
  );

  const renderResult = await renderBanner(jsx, {
    width: preset.width,
    height: preset.height,
    outputPath,
    format: 'png',
    maxWidth: preset.width,
  });

  // 6. Optimalizuj file size pokud potřebné
  const sizeKB = renderResult.size / 1024;
  let finalPath = renderResult.path;

  if (sizeKB > preset.max_file_kb) {
    finalPath = await optimizeFileSize(
      renderResult.path,
      preset.max_file_kb,
      sizeKB
    );
  }

  // 7. Vrať výsledek
  const warnings = [...(renderResult.warnings || []), ...solution.warnings];
  if (solution.dropped.length > 0) {
    warnings.push(`Dropped elements: ${solution.dropped.join(', ')}`);
  }

  return {
    format: formatKey,
    platform,
    success: true,
    path: finalPath,
    size: renderResult.size,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}

/**
 * Generuje preview pro jeden formát (rychlejší verze)
 */
export async function generatePreview(
  brief: CampaignBrief,
  brandData: any,
  formatKey: string,
  outputDir: string
): Promise<GeneratorResult> {
  // Načti presets
  const presetsPath = path.join(__dirname, '../formats/presets.json');
  const presetsContent = await fs.readFile(presetsPath, 'utf-8');
  const presets: Record<string, Record<string, FormatPreset>> = JSON.parse(presetsContent);

  // Najdi první formát který matchuje
  for (const [platform, formats] of Object.entries(presets)) {
    if (formats[formatKey]) {
      return generateSingleFormat(
        brief,
        brandData,
        formats[formatKey],
        formatKey,
        platform,
        outputDir
      );
    }
  }

  return {
    format: formatKey,
    platform: 'unknown',
    success: false,
    error: `Format ${formatKey} not found`,
  };
}

/**
 * Generuje report o úspěšnosti
 */
export function generateReport(results: GeneratorResult[]): {
  total: number;
  successful: number;
  failed: number;
  withWarnings: number;
  details: GeneratorResult[];
} {
  const successful = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;
  const withWarnings = results.filter(r => r.warnings && r.warnings.length > 0).length;

  return {
    total: results.length,
    successful,
    failed,
    withWarnings,
    details: results,
  };
}
