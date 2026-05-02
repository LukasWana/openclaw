"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasToolModelConfig = hasToolModelConfig;
exports.resolveDefaultModelRef = resolveDefaultModelRef;
exports.hasAuthForProvider = hasAuthForProvider;
exports.coerceToolModelConfig = coerceToolModelConfig;
exports.buildToolModelConfigFromCandidates = buildToolModelConfigFromCandidates;
const model_input_js_1 = require("../../config/model-input.js");
const auth_profiles_js_1 = require("../auth-profiles.js");
const defaults_js_1 = require("../defaults.js");
const model_auth_js_1 = require("../model-auth.js");
const model_selection_js_1 = require("../model-selection.js");
function hasToolModelConfig(model) {
    return Boolean(model?.primary?.trim() || (model?.fallbacks ?? []).some((entry) => entry.trim().length > 0));
}
function resolveDefaultModelRef(cfg) {
    if (cfg) {
        const resolved = (0, model_selection_js_1.resolveConfiguredModelRef)({
            cfg,
            defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
            defaultModel: defaults_js_1.DEFAULT_MODEL,
        });
        return { provider: resolved.provider, model: resolved.model };
    }
    return { provider: defaults_js_1.DEFAULT_PROVIDER, model: defaults_js_1.DEFAULT_MODEL };
}
function hasAuthForProvider(params) {
    if ((0, model_auth_js_1.resolveEnvApiKey)(params.provider)?.apiKey) {
        return true;
    }
    const agentDir = params.agentDir?.trim();
    if (!agentDir) {
        return false;
    }
    if (!(0, auth_profiles_js_1.hasAnyAuthProfileStoreSource)(agentDir)) {
        return false;
    }
    const store = (0, auth_profiles_js_1.ensureAuthProfileStore)(agentDir, {
        allowKeychainPrompt: false,
    });
    return (0, auth_profiles_js_1.listProfilesForProvider)(store, params.provider).length > 0;
}
function coerceToolModelConfig(model) {
    const primary = (0, model_input_js_1.resolveAgentModelPrimaryValue)(model);
    const fallbacks = (0, model_input_js_1.resolveAgentModelFallbackValues)(model);
    return {
        ...(primary?.trim() ? { primary: primary.trim() } : {}),
        ...(fallbacks.length > 0 ? { fallbacks } : {}),
    };
}
function buildToolModelConfigFromCandidates(params) {
    if (hasToolModelConfig(params.explicit)) {
        return params.explicit;
    }
    const deduped = [];
    for (const candidate of params.candidates) {
        const trimmed = candidate?.trim();
        if (!trimmed || !trimmed.includes("/")) {
            continue;
        }
        const provider = trimmed.slice(0, trimmed.indexOf("/")).trim();
        const providerConfigured = params.isProviderConfigured?.(provider) ??
            hasAuthForProvider({ provider, agentDir: params.agentDir });
        if (!provider || !providerConfigured) {
            continue;
        }
        if (!deduped.includes(trimmed)) {
            deduped.push(trimmed);
        }
    }
    if (deduped.length === 0) {
        return null;
    }
    return {
        primary: deduped[0],
        ...(deduped.length > 1 ? { fallbacks: deduped.slice(1) } : {}),
    };
}
