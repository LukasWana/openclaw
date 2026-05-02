"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.statusSummaryRuntime = void 0;
const configured_provider_fallback_js_1 = require("../agents/configured-provider-fallback.js");
const defaults_js_1 = require("../agents/defaults.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const provider_id_js_1 = require("../agents/provider-id.js");
const model_input_js_1 = require("../config/model-input.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveStatusModelRefFromRaw(params) {
    const trimmed = params.rawModel.trim();
    if (!trimmed) {
        return null;
    }
    const configuredModels = params.cfg.agents?.defaults?.models ?? {};
    if (!trimmed.includes("/")) {
        const aliasKey = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
        for (const [modelKey, entry] of Object.entries(configuredModels)) {
            const aliasValue = entry?.alias;
            const alias = (0, string_coerce_js_1.normalizeOptionalString)(aliasValue) ?? "";
            if (!alias || (0, string_coerce_js_1.normalizeOptionalLowercaseString)(alias) !== aliasKey) {
                continue;
            }
            const parsed = (0, model_selection_js_1.parseModelRef)(modelKey, params.defaultProvider, {
                allowPluginNormalization: false,
            });
            if (parsed) {
                return parsed;
            }
        }
        return { provider: params.defaultProvider, model: trimmed };
    }
    return (0, model_selection_js_1.parseModelRef)(trimmed, params.defaultProvider, {
        allowPluginNormalization: false,
    });
}
function resolveConfiguredStatusModelRef(params) {
    const agentRawModel = params.agentId
        ? (0, model_input_js_1.resolveAgentModelPrimaryValue)(params.cfg.agents?.list?.find((entry) => entry?.id === params.agentId)?.model)
        : undefined;
    if (agentRawModel) {
        const parsed = resolveStatusModelRefFromRaw({
            cfg: params.cfg,
            rawModel: agentRawModel,
            defaultProvider: params.defaultProvider,
        });
        if (parsed) {
            return parsed;
        }
    }
    const defaultsRawModel = (0, model_input_js_1.resolveAgentModelPrimaryValue)(params.cfg.agents?.defaults?.model);
    if (defaultsRawModel) {
        const parsed = resolveStatusModelRefFromRaw({
            cfg: params.cfg,
            rawModel: defaultsRawModel,
            defaultProvider: params.defaultProvider,
        });
        if (parsed) {
            return parsed;
        }
    }
    const fallbackProvider = (0, configured_provider_fallback_js_1.resolveConfiguredProviderFallback)({
        cfg: params.cfg,
        defaultProvider: params.defaultProvider,
    });
    if (fallbackProvider) {
        return fallbackProvider;
    }
    return { provider: params.defaultProvider, model: params.defaultModel };
}
function resolveConfiguredProviderContextTokens(cfg, provider, model) {
    const providers = cfg?.models?.providers;
    if (!providers || typeof providers !== "object") {
        return undefined;
    }
    const providerKey = (0, provider_id_js_1.normalizeProviderId)(provider);
    for (const [id, providerConfig] of Object.entries(providers)) {
        if ((0, provider_id_js_1.normalizeProviderId)(id) !== providerKey || !Array.isArray(providerConfig?.models)) {
            continue;
        }
        for (const entry of providerConfig.models) {
            const contextTokens = typeof entry?.contextTokens === "number"
                ? entry.contextTokens
                : typeof entry?.contextWindow === "number"
                    ? entry.contextWindow
                    : undefined;
            if (typeof entry?.id === "string" &&
                entry.id === model &&
                typeof contextTokens === "number" &&
                contextTokens > 0) {
                return contextTokens;
            }
        }
    }
    return undefined;
}
function classifySessionKey(key, entry) {
    if (key === "global") {
        return "global";
    }
    if (key === "unknown") {
        return "unknown";
    }
    if (entry?.chatType === "group" || entry?.chatType === "channel") {
        return "group";
    }
    if (key.includes(":group:") || key.includes(":channel:")) {
        return "group";
    }
    return "direct";
}
function resolveSessionModelRef(cfg, entry, agentId) {
    const resolved = resolveConfiguredStatusModelRef({
        cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
        agentId,
    });
    return ((0, model_selection_js_1.resolvePersistedSelectedModelRef)({
        defaultProvider: resolved.provider || defaults_js_1.DEFAULT_PROVIDER,
        runtimeProvider: entry?.modelProvider,
        runtimeModel: entry?.model,
        overrideProvider: entry?.providerOverride,
        overrideModel: entry?.modelOverride,
    }) ?? resolved);
}
function resolveContextTokensForModel(params) {
    void params.allowAsyncLoad;
    if (typeof params.contextTokensOverride === "number" && params.contextTokensOverride > 0) {
        return params.contextTokensOverride;
    }
    if (params.provider && params.model) {
        const configuredContextTokens = resolveConfiguredProviderContextTokens(params.cfg, params.provider, params.model);
        if (configuredContextTokens !== undefined) {
            return configuredContextTokens;
        }
    }
    return params.fallbackContextTokens ?? defaults_js_1.DEFAULT_CONTEXT_TOKENS;
}
exports.statusSummaryRuntime = {
    resolveContextTokensForModel,
    classifySessionKey,
    resolveSessionModelRef,
    resolveConfiguredStatusModelRef,
};
