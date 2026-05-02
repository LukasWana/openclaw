"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionDisplayDefaults = resolveSessionDisplayDefaults;
exports.resolveSessionDisplayModel = resolveSessionDisplayModel;
const defaults_js_1 = require("../agents/defaults.js");
const model_input_js_1 = require("../config/model-input.js");
function parseModelRef(raw, defaultProvider) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return { provider: defaultProvider, model: defaults_js_1.DEFAULT_MODEL };
    }
    const slashIndex = trimmed.indexOf("/");
    if (slashIndex <= 0 || slashIndex === trimmed.length - 1) {
        return { provider: defaultProvider, model: trimmed };
    }
    return {
        provider: trimmed.slice(0, slashIndex).trim() || defaultProvider,
        model: trimmed.slice(slashIndex + 1).trim() || defaults_js_1.DEFAULT_MODEL,
    };
}
function resolveAgentPrimaryModel(cfg, agentId) {
    if (!agentId) {
        return undefined;
    }
    const agentConfig = cfg.agents?.list?.find((agent) => agent.id === agentId);
    return (0, model_input_js_1.resolveAgentModelPrimaryValue)(agentConfig?.model);
}
function normalizeStoredOverrideModel(params) {
    const providerOverride = params.providerOverride?.trim();
    const modelOverride = params.modelOverride?.trim();
    if (!providerOverride || !modelOverride) {
        return { providerOverride, modelOverride };
    }
    const providerPrefix = `${providerOverride.toLowerCase()}/`;
    return {
        providerOverride,
        modelOverride: modelOverride.toLowerCase().startsWith(providerPrefix)
            ? modelOverride.slice(providerOverride.length + 1).trim() || modelOverride
            : modelOverride,
    };
}
function resolveDefaultModelRef(cfg, agentId) {
    const primary = resolveAgentPrimaryModel(cfg, agentId) ??
        (0, model_input_js_1.resolveAgentModelPrimaryValue)(cfg.agents?.defaults?.model) ??
        defaults_js_1.DEFAULT_MODEL;
    return parseModelRef(primary, defaults_js_1.DEFAULT_PROVIDER);
}
function resolveSessionDisplayDefaults(cfg, agentId) {
    return {
        model: resolveDefaultModelRef(cfg, agentId).model,
    };
}
function resolveSessionDisplayModel(cfg, row) {
    const agentId = row.key.startsWith("agent:") ? row.key.split(":")[1] : undefined;
    const defaultRef = resolveDefaultModelRef(cfg, agentId);
    const normalizedOverride = normalizeStoredOverrideModel({
        providerOverride: row.providerOverride,
        modelOverride: row.modelOverride,
    });
    if (normalizedOverride.modelOverride) {
        return parseModelRef(normalizedOverride.modelOverride, normalizedOverride.providerOverride ?? defaultRef.provider).model;
    }
    if (row.model) {
        return parseModelRef(row.model, row.modelProvider ?? defaultRef.provider).model;
    }
    return defaultRef.model;
}
