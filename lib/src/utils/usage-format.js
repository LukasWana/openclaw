"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatTokenCount = formatTokenCount;
exports.formatUsd = formatUsd;
exports.resolveModelCostConfig = resolveModelCostConfig;
exports.estimateUsageCost = estimateUsageCost;
exports.__resetUsageFormatCachesForTest = __resetUsageFormatCachesForTest;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const agent_paths_js_1 = require("../agents/agent-paths.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const model_pricing_cache_js_1 = require("../gateway/model-pricing-cache.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
let modelsJsonCostCache = null;
function formatTokenCount(value) {
    if (value === undefined || !Number.isFinite(value)) {
        return "0";
    }
    const safe = Math.max(0, value);
    if (safe >= 1000000) {
        return `${(safe / 1000000).toFixed(1)}m`;
    }
    if (safe >= 1000) {
        const precision = safe >= 10000 ? 0 : 1;
        const formattedThousands = (safe / 1000).toFixed(precision);
        if (Number(formattedThousands) >= 1000) {
            return `${(safe / 1000000).toFixed(1)}m`;
        }
        return `${formattedThousands}k`;
    }
    return String(Math.round(safe));
}
function formatUsd(value) {
    if (value === undefined || !Number.isFinite(value)) {
        return undefined;
    }
    if (value >= 1) {
        return `$${value.toFixed(2)}`;
    }
    if (value >= 0.01) {
        return `$${value.toFixed(2)}`;
    }
    return `$${value.toFixed(4)}`;
}
function toResolvedModelKey(params) {
    const provider = (0, string_coerce_js_1.normalizeOptionalString)(params.provider);
    const model = (0, string_coerce_js_1.normalizeOptionalString)(params.model);
    if (!provider || !model) {
        return null;
    }
    const normalized = (0, model_selection_js_1.normalizeModelRef)(provider, model, {
        allowPluginNormalization: params.allowPluginNormalization,
    });
    return (0, model_selection_js_1.modelKey)(normalized.provider, normalized.model);
}
function toDirectModelKey(params) {
    const provider = (0, model_selection_js_1.normalizeProviderId)((0, string_coerce_js_1.normalizeOptionalString)(params.provider) ?? "");
    const model = (0, string_coerce_js_1.normalizeOptionalString)(params.model);
    if (!provider || !model) {
        return null;
    }
    return (0, model_selection_js_1.modelKey)(provider, model);
}
function shouldUseNormalizedCostLookup(params) {
    const provider = (0, model_selection_js_1.normalizeProviderId)((0, string_coerce_js_1.normalizeOptionalString)(params.provider) ?? "");
    const model = (0, string_coerce_js_1.normalizeOptionalString)(params.model) ?? "";
    if (!provider || !model) {
        return false;
    }
    return provider === "anthropic" || provider === "openrouter" || provider === "vercel-ai-gateway";
}
function buildProviderCostIndex(providers, options) {
    const entries = new Map();
    if (!providers) {
        return entries;
    }
    for (const [providerKey, providerConfig] of Object.entries(providers)) {
        const normalizedProvider = (0, model_selection_js_1.normalizeProviderId)(providerKey);
        for (const model of providerConfig?.models ?? []) {
            const normalized = (0, model_selection_js_1.normalizeModelRef)(normalizedProvider, model.id, {
                allowPluginNormalization: options?.allowPluginNormalization,
            });
            entries.set((0, model_selection_js_1.modelKey)(normalized.provider, normalized.model), model.cost);
        }
    }
    return entries;
}
function loadModelsJsonCostIndex(options) {
    const useRawEntries = options?.allowPluginNormalization === false;
    const modelsPath = node_path_1.default.join((0, agent_paths_js_1.resolveOpenClawAgentDir)(), "models.json");
    try {
        const stat = node_fs_1.default.statSync(modelsPath);
        if (!modelsJsonCostCache ||
            modelsJsonCostCache.path !== modelsPath ||
            modelsJsonCostCache.mtimeMs !== stat.mtimeMs) {
            const parsed = JSON.parse(node_fs_1.default.readFileSync(modelsPath, "utf8"));
            modelsJsonCostCache = {
                path: modelsPath,
                mtimeMs: stat.mtimeMs,
                providers: parsed.providers,
                normalizedEntries: null,
                rawEntries: null,
            };
        }
        if (useRawEntries) {
            modelsJsonCostCache.rawEntries ?? (modelsJsonCostCache.rawEntries = buildProviderCostIndex(modelsJsonCostCache.providers, {
                allowPluginNormalization: false,
            }));
            return modelsJsonCostCache.rawEntries;
        }
        modelsJsonCostCache.normalizedEntries ?? (modelsJsonCostCache.normalizedEntries = buildProviderCostIndex(modelsJsonCostCache.providers));
        return modelsJsonCostCache.normalizedEntries;
    }
    catch {
        const empty = new Map();
        modelsJsonCostCache = {
            path: modelsPath,
            mtimeMs: -1,
            providers: undefined,
            normalizedEntries: empty,
            rawEntries: empty,
        };
        return empty;
    }
}
function findConfiguredProviderCost(params) {
    const key = toResolvedModelKey(params);
    if (!key) {
        return undefined;
    }
    return buildProviderCostIndex(params.config?.models?.providers, {
        allowPluginNormalization: params.allowPluginNormalization,
    }).get(key);
}
function resolveModelCostConfig(params) {
    const rawKey = toDirectModelKey(params);
    if (!rawKey) {
        return undefined;
    }
    // Favor direct configured keys first so local pricing/status lookups stay
    // synchronous and do not drag plugin/provider discovery into the hot path.
    const rawModelsJsonCost = loadModelsJsonCostIndex({
        allowPluginNormalization: false,
    }).get(rawKey);
    if (rawModelsJsonCost) {
        return rawModelsJsonCost;
    }
    const rawConfiguredCost = findConfiguredProviderCost({
        ...params,
        allowPluginNormalization: false,
    });
    if (rawConfiguredCost) {
        return rawConfiguredCost;
    }
    if (params.allowPluginNormalization === false) {
        return undefined;
    }
    if (shouldUseNormalizedCostLookup(params)) {
        const key = toResolvedModelKey(params);
        if (key && key !== rawKey) {
            const modelsJsonCost = loadModelsJsonCostIndex().get(key);
            if (modelsJsonCost) {
                return modelsJsonCost;
            }
            const configuredCost = findConfiguredProviderCost(params);
            if (configuredCost) {
                return configuredCost;
            }
        }
    }
    return (0, model_pricing_cache_js_1.getCachedGatewayModelPricing)(params);
}
const toNumber = (value) => typeof value === "number" && Number.isFinite(value) ? value : 0;
function estimateUsageCost(params) {
    const usage = params.usage;
    const cost = params.cost;
    if (!usage || !cost) {
        return undefined;
    }
    const input = toNumber(usage.input);
    const output = toNumber(usage.output);
    const cacheRead = toNumber(usage.cacheRead);
    const cacheWrite = toNumber(usage.cacheWrite);
    const total = input * cost.input +
        output * cost.output +
        cacheRead * cost.cacheRead +
        cacheWrite * cost.cacheWrite;
    if (!Number.isFinite(total)) {
        return undefined;
    }
    return total / 1000000;
}
function __resetUsageFormatCachesForTest() {
    modelsJsonCostCache = null;
}
