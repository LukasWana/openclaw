/**
 * Brand Campaign Generator
 * Automatický generátor bannerových kampaní
 *
 * Generuje 40+ formátů bannerů z jednoho master designu
 * pomocí linear programming solveru a intelligent transformation.
 */

export { LayoutSolver } from './solver/simple-solver.js';
export type { Element, LayoutConstraints, LayoutSolution } from './solver/simple-solver.js';

export { TextAdapter, LogoAdapter } from './transform/adapters.js';
export type { TextTransformResult, LogoTransformResult } from './transform/adapters.js';

export {
  generateBannerTemplate,
  renderWarnings,
  type RenderContext,
} from './layout/renderer.js';

export {
  renderBanner,
  renderBatch,
  optimizeFileSize,
  type RenderOptions,
  type RenderResult,
} from './render/pipeline.js';

export {
  generateCampaign,
  generatePreview,
  generateReport,
  type GeneratorResult,
  type FormatPreset,
} from './batch/generator.js';

export {
  validateBrief,
  validateFormat,
  type CampaignBrief,
  type VisualStyle,
  type CopyConfig,
  type Variant,
} from './schemas/validator.js';

export {
  runQAChecks,
  runBatchQA,
  generateQAReport,
  type QACheck,
  type QAResult,
  type CheckParams,
} from './qa/checks.js';

export { run, main } from './cli.js';

// OpenClaw Telegram trigger
export {
  handleCampaignCommand,
  main as telegramMain,
} from './telegram.js';

// Export metadata
export const VERSION = '1.0.0';
export const NAME = 'Brand Campaign Generator';

/**
 * Quick start example:
 *
 * ```typescript
 * import { generateCampaign } from 'brand-campaign-generator';
 *
 * const brief = await validateBrief('./campaign.json');
 * const brand = JSON.parse(await fs.readFile('./brands/mybrand/brand.json'));
 *
 * const results = await generateCampaign(brief, brand, './output');
 * const report = generateReport(results);
 *
 * console.log(`Generated ${report.successful}/${report.total} banners`);
 * ```
 */
