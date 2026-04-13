import fs from 'fs/promises';
import path from 'path';

/**
 * Campaign Brief Validator
 * Validuje JSON brief according to schema and business rules
 */

export interface CampaignBrief {
  campaign_id: string;
  brand: string;
  campaign_goal: 'awareness' | 'performance' | 'retargeting' | 'promo' | 'launch';
  visual_prompt: string;
  visual_style: VisualStyle;
  copy: CopyConfig;
  variants?: Variant[];
  formats: string[];
  platform: 'meta' | 'sklik' | 'google' | 'all';
}

export interface VisualStyle {
  colors?: Array<{color: string; weight: number}>;
  mood?: string;
  model?: string;
}

export interface CopyConfig {
  headline: string;
  subheadline?: string;
  value_prop?: string;
  cta: {
    text: string;
    style?: 'filled' | 'outlined' | 'ghost';
  };
}

export interface Variant {
  id: string;
  palette_override?: string;
  headline?: string;
  cta?: {
    text: string;
    style?: string;
  };
}

/**
 * Validuje campaign brief ze souboru
 */
export async function validateBrief(briefPath: string): Promise<CampaignBrief> {
  try {
    const content = await fs.readFile(briefPath, 'utf-8');
    const brief = JSON.parse(content) as CampaignBrief;

    // Validace povinných polí
    if (!brief.campaign_id) throw new Error('Missing campaign_id');
    if (!brief.brand) throw new Error('Missing brand');
    if (!brief.campaign_goal) throw new Error('Missing campaign_goal');
    if (!brief.visual_prompt) throw new Error('Missing visual_prompt');
    if (!brief.copy?.headline) throw new Error('Missing headline');
    if (!brief.copy?.cta?.text) throw new Error('Missing CTA text');
    if (!brief.formats || brief.formats.length === 0) {
      throw new Error('No formats specified');
    }

    // Validace brand existence
    const brandPath = path.join(
      path.dirname(briefPath),
      '../../brands',
      brief.brand,
      'brand.json'
    );

    try {
      await fs.access(brandPath);
    } catch {
      throw new Error(`Brand not found: ${brief.brand}`);
    }

    // Validace element_priority pro fallback
    if (brief.variants && brief.variants.length > 0) {
      brief.variants.forEach((variant, index) => {
        if (!variant.id) {
          throw new Error(`Variant ${index} missing id`);
        }
      });
    }

    return brief;
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error(`Invalid JSON in brief: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Validuje, zda formát existuje v presets
 */
export async function validateFormat(formatKey: string, presetsPath: string): Promise<boolean> {
  try {
    const presets = JSON.parse(await fs.readFile(presetsPath, 'utf-8'));

    // Projdi všechny platformy (meta, sklik, google)
    for (const platform of Object.keys(presets)) {
      if (presets[platform][formatKey]) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}
