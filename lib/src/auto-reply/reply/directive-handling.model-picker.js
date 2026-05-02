"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildModelPickerItems = buildModelPickerItems;
exports.resolveProviderEndpointLabel = resolveProviderEndpointLabel;
const model_selection_js_1 = require("../../agents/model-selection.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const MODEL_PICK_PROVIDER_PREFERENCE = [
    "anthropic",
    "openai",
    "openai-codex",
    "minimax",
    "synthetic",
    "google",
    "zai",
    "openrouter",
    "opencode",
    "opencode-go",
    "github-copilot",
    "groq",
    "cerebras",
    "mistral",
    "xai",
    "lmstudio",
];
const PROVIDER_RANK = new Map(MODEL_PICK_PROVIDER_PREFERENCE.map((provider, idx) => [provider, idx]));
function compareProvidersForPicker(a, b) {
    const pa = PROVIDER_RANK.get(a);
    const pb = PROVIDER_RANK.get(b);
    if (pa !== undefined && pb !== undefined) {
        return pa - pb;
    }
    if (pa !== undefined) {
        return -1;
    }
    if (pb !== undefined) {
        return 1;
    }
    return a.localeCompare(b);
}
function buildModelPickerItems(catalog) {
    const seen = new Set();
    const out = [];
    for (const entry of catalog) {
        const provider = (0, model_selection_js_1.normalizeProviderId)(entry.provider);
        const model = (0, string_coerce_js_1.normalizeOptionalString)(entry.id);
        if (!provider || !model) {
            continue;
        }
        const key = `${provider}/${model}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        out.push({ model, provider });
    }
    // Sort by provider preference first, then by model name
    out.sort((a, b) => {
        const providerOrder = compareProvidersForPicker(a.provider, b.provider);
        if (providerOrder !== 0) {
            return providerOrder;
        }
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(a.model).localeCompare((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(b.model));
    });
    return out;
}
function resolveProviderEndpointLabel(provider, cfg) {
    const normalized = (0, model_selection_js_1.normalizeProviderId)(provider);
    const providers = (cfg.models?.providers ?? {});
    const entry = (0, model_selection_js_1.findNormalizedProviderValue)(providers, normalized);
    const endpoint = (0, string_coerce_js_1.normalizeOptionalString)(entry?.baseUrl);
    const api = (0, string_coerce_js_1.normalizeOptionalString)(entry?.api);
    return {
        endpoint: endpoint || undefined,
        api: api || undefined,
    };
}
