import { resolveApiKeyForProvider } from "openclaw/plugin-sdk/agent-runtime";
import type { ModelCatalogEntry } from "openclaw/plugin-sdk/agent-runtime";
import {
  findModelInCatalog,
  loadModelCatalog,
  modelSupportsVision,
} from "openclaw/plugin-sdk/agent-runtime";
import { resolveDefaultModelForAgent } from "openclaw/plugin-sdk/agent-runtime";
import type { OpenClawConfig } from "openclaw/plugin-sdk/config-runtime";
import { resolveAutoImageModel } from "openclaw/plugin-sdk/media-runtime";
import {
  resolveAutoMediaKeyProviders,
  resolveDefaultMediaModel,
} from "openclaw/plugin-sdk/media-runtime";
import { logVerbose } from "openclaw/plugin-sdk/runtime-env";
import { normalizeLowercaseStringOrEmpty } from "openclaw/plugin-sdk/text-runtime";
import { getTelegramRuntime } from "./runtime.js";
export {
  cacheSticker,
  getAllCachedStickers,
  getCachedSticker,
  getCacheStats,
  searchStickers,
  type CachedSticker,
} from "./sticker-cache-store.js";

/**
 * Check if the default model supports vision capabilities.
 * This is used to determine if sticker vision processing should be attempted.
 */
export async function resolveStickerVisionSupportRuntime(params: {
  cfg: OpenClawConfig;
  agentId?: string;
}): Promise<boolean> {
  console.log('=== CHECKING VISION SUPPORT ===');
  const catalog = await loadModelCatalog({ config: params.cfg });
  const defaultModel = resolveDefaultModelForAgent({
    cfg: params.cfg,
    agentId: params.agentId,
  });

  console.log('Default model for vision check:', {
    provider: defaultModel.provider,
    model: defaultModel.model
  });

  const entry = findModelInCatalog(catalog, defaultModel.provider, defaultModel.model);
  if (!entry) {
    console.log('❌ Model entry not found in catalog');
    return false;
  }

  const supportsVision = modelSupportsVision(entry);
  console.log('Model supports vision:', supportsVision);
  console.log('=== END VISION SUPPORT CHECK ===\n');

  return supportsVision;
}

const STICKER_DESCRIPTION_PROMPT =
  "Describe this sticker image in 1-2 sentences. Focus on what the sticker depicts (character, object, action, emotion). Be concise and objective.";

export interface DescribeStickerParams {
  imagePath: string;
  cfg: OpenClawConfig;
  agentDir?: string;
  agentId?: string;
}

/**
 * Describe a sticker image using vision API.
 * Auto-detects an available vision provider based on configured API keys.
 * Returns null if no vision provider is available.
 */
export async function describeStickerImage(params: DescribeStickerParams): Promise<string | null> {
  const { imagePath, cfg, agentDir, agentId } = params;

  console.log('=== VISION RESOLUTION DEBUG START ===');
  console.log('Image path:', imagePath);
  console.log('Agent ID:', agentId || 'main');
  console.log('Agent dir:', agentDir || 'default');

  const defaultModel = resolveDefaultModelForAgent({ cfg, agentId });
  console.log('Default model from config:', {
    provider: defaultModel.provider,
    model: defaultModel.model
  });

  let activeModel = undefined as { provider: string; model: string } | undefined;
  let catalog: ModelCatalogEntry[] = [];
  try {
    console.log('Loading model catalog...');
    catalog = await loadModelCatalog({ config: cfg });
    console.log('✅ Catalog loaded, total entries:', catalog.length);

    const entry = findModelInCatalog(catalog, defaultModel.provider, defaultModel.model);
    console.log('Catalog entry for default model:', entry ? {
      id: entry.id,
      provider: entry.provider,
      input: entry.input,
      reasoning: entry.reasoning
    } : 'NOT FOUND');

    const supportsVision = modelSupportsVision(entry);
    console.log('Default model supports vision:', supportsVision);

    if (supportsVision) {
      activeModel = { provider: defaultModel.provider, model: defaultModel.model };
      console.log('✅ Default model selected for vision:', activeModel);
    } else {
      console.log('❌ Default model does NOT support vision, falling back to auto-selection');
    }
  } catch (error) {
    console.log('❌ Catalog loading failed:', error);
    // Ignore catalog failures; fall back to auto selection.
  }

  const hasProviderKey = async (provider: string) => {
    try {
      console.log(`Checking API key for provider: ${provider}`);
      await resolveApiKeyForProvider({ provider, cfg, agentDir });
      console.log(`✅ API key found for: ${provider}`);
      return true;
    } catch (error) {
      console.log(`❌ NO API key for: ${provider} -`, error);
      return false;
    }
  };

  console.log('Resolving auto media providers for image capability...');
  const autoProviders = resolveAutoMediaKeyProviders({
    cfg,
    capability: "image",
  });
  console.log('Auto-providers with image capability:', autoProviders);

  const selectCatalogModel = (provider: string) => {
    console.log(`Selecting best model from provider: ${provider}`);
    const entries = catalog.filter(
      (entry) =>
        normalizeLowercaseStringOrEmpty(entry.provider) ===
          normalizeLowercaseStringOrEmpty(provider) && modelSupportsVision(entry),
    );
    console.log(`  Found ${entries.length} vision-capable models for ${provider}`);

    if (entries.length === 0) {
      console.log(`  ❌ No vision models found for ${provider}`);
      return undefined;
    }

    const defaultId = resolveDefaultMediaModel({
      cfg,
      providerId: provider,
      capability: "image",
    });
    console.log(`  Default model ID for ${provider}:`, defaultId);

    const preferred = entries.find((entry) => entry.id === defaultId);
    if (preferred) {
      console.log(`  ✅ Using preferred model:`, preferred.id);
      return preferred;
    }

    console.log(`  ⚠️  Using first available model:`, entries[0].id);
    return entries[0];
  };

  let resolved = null as { provider: string; model?: string } | null;

  // Try active model if it supports vision and has API key
  if (
    activeModel &&
    autoProviders.includes(activeModel.provider) &&
    (await hasProviderKey(activeModel.provider))
  ) {
    console.log('✅ Using active model with vision support:', activeModel);
    resolved = activeModel;
  }

  // Try auto-providers
  if (!resolved) {
    console.log('Trying auto-providers for vision model...');
    for (const provider of autoProviders) {
      console.log(`\n🔍 Checking provider: ${provider}`);

      if (!(await hasProviderKey(provider))) {
        console.log(`  ⏭️  Skipping ${provider} (no API key)`);
        continue;
      }

      const entry = selectCatalogModel(provider);
      if (entry) {
        resolved = { provider, model: entry.id };
        console.log(`✅ Resolved vision model:`, resolved);
        break;
      }
    }
  }

  // Final fallback to auto image model resolution
  if (!resolved) {
    console.log('\n🔧 Final fallback to resolveAutoImageModel...');
    try {
      resolved = await resolveAutoImageModel({
        cfg,
        agentDir,
        activeModel,
      });
      console.log('Auto-resolved model:', resolved);
    } catch (error) {
      console.log('❌ Auto-resolution failed:', error);
    }
  }

  console.log('\n=== FINAL RESOLUTION RESULT ===');
  console.log('Resolved model:', resolved);

  if (!resolved?.model) {
    console.log('❌ NO VISION PROVIDER AVAILABLE');
    console.log('Reason: No model with vision capability could be resolved');
    logVerbose("telegram: no vision provider available for sticker description");
    return null;
  }

  const { provider, model } = resolved;
  console.log(`🎯 Using vision model: ${provider}/${model}`);
  logVerbose(`telegram: describing sticker with ${provider}/${model}`);

  try {
    console.log('📸 Calling vision API with prompt:', STICKER_DESCRIPTION_PROMPT);
    const result = await getTelegramRuntime().mediaUnderstanding.describeImageFileWithModel({
      filePath: imagePath,
      mime: "image/webp",
      cfg,
      agentDir,
      provider,
      model,
      prompt: STICKER_DESCRIPTION_PROMPT,
      maxTokens: 150,
      timeoutMs: 30_000,
    });

    console.log('✅ Vision API call successful');
    console.log('Result text:', result.text);
    console.log('=== VISION RESOLUTION DEBUG END ===\n');

    return result.text ?? null;
  } catch (err) {
    console.log('❌ Vision API call failed:', err);
    console.log('=== VISION RESOLUTION DEBUG END ===\n');
    logVerbose(`telegram: failed to describe sticker: ${String(err)}`);
    return null;
  }
}