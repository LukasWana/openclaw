"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listFallbacksCommand = listFallbacksCommand;
exports.addFallbackCommand = addFallbackCommand;
exports.removeFallbackCommand = removeFallbackCommand;
exports.clearFallbacksCommand = clearFallbacksCommand;
const model_selection_js_1 = require("../../agents/model-selection.js");
const logging_js_1 = require("../../config/logging.js");
const model_input_js_1 = require("../../config/model-input.js");
const runtime_js_1 = require("../../runtime.js");
const load_config_js_1 = require("./load-config.js");
const shared_js_1 = require("./shared.js");
function getFallbacks(cfg, key) {
    return (0, model_input_js_1.resolveAgentModelFallbackValues)(cfg.agents?.defaults?.[key]);
}
function patchDefaultsFallbacks(cfg, params) {
    const existing = (0, model_input_js_1.toAgentModelListLike)(cfg.agents?.defaults?.[params.key]);
    return {
        ...cfg,
        agents: {
            ...cfg.agents,
            defaults: {
                ...cfg.agents?.defaults,
                [params.key]: (0, shared_js_1.mergePrimaryFallbackConfig)(existing, { fallbacks: params.fallbacks }),
                ...(params.models ? { models: params.models } : undefined),
            },
        },
    };
}
async function listFallbacksCommand(params, opts, runtime) {
    (0, shared_js_1.ensureFlagCompatibility)(opts);
    const cfg = await (0, load_config_js_1.loadModelsConfig)({ commandName: `models ${params.key} list`, runtime });
    const fallbacks = getFallbacks(cfg, params.key);
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, { fallbacks });
        return;
    }
    if (opts.plain) {
        for (const entry of fallbacks) {
            runtime.log(entry);
        }
        return;
    }
    runtime.log(`${params.label} (${fallbacks.length}):`);
    if (fallbacks.length === 0) {
        runtime.log("- none");
        return;
    }
    for (const entry of fallbacks) {
        runtime.log(`- ${entry}`);
    }
}
async function addFallbackCommand(params, modelRaw, runtime) {
    const updated = await (0, shared_js_1.updateConfig)((cfg) => {
        const resolved = (0, shared_js_1.resolveModelTarget)({ raw: modelRaw, cfg });
        const nextModels = {
            ...cfg.agents?.defaults?.models,
        };
        const targetKey = (0, shared_js_1.upsertCanonicalModelConfigEntry)(nextModels, resolved);
        const existing = getFallbacks(cfg, params.key);
        const existingKeys = (0, shared_js_1.resolveModelKeysFromEntries)({ cfg, entries: existing });
        if (existingKeys.includes(targetKey)) {
            return cfg;
        }
        return patchDefaultsFallbacks(cfg, {
            key: params.key,
            fallbacks: [...existing, targetKey],
            models: nextModels,
        });
    });
    (0, logging_js_1.logConfigUpdated)(runtime);
    runtime.log(`${params.logPrefix}: ${getFallbacks(updated, params.key).join(", ")}`);
}
async function removeFallbackCommand(params, modelRaw, runtime) {
    const updated = await (0, shared_js_1.updateConfig)((cfg) => {
        const resolved = (0, shared_js_1.resolveModelTarget)({ raw: modelRaw, cfg });
        const targetKey = (0, shared_js_1.modelKey)(resolved.provider, resolved.model);
        const aliasIndex = (0, model_selection_js_1.buildModelAliasIndex)({
            cfg,
            defaultProvider: shared_js_1.DEFAULT_PROVIDER,
        });
        const existing = getFallbacks(cfg, params.key);
        const filtered = existing.filter((entry) => {
            const resolvedEntry = (0, model_selection_js_1.resolveModelRefFromString)({
                raw: entry ?? "",
                defaultProvider: shared_js_1.DEFAULT_PROVIDER,
                aliasIndex,
            });
            if (!resolvedEntry) {
                return true;
            }
            return (0, shared_js_1.modelKey)(resolvedEntry.ref.provider, resolvedEntry.ref.model) !== targetKey;
        });
        if (filtered.length === existing.length) {
            throw new Error(`${params.notFoundLabel} not found: ${targetKey}`);
        }
        return patchDefaultsFallbacks(cfg, { key: params.key, fallbacks: filtered });
    });
    (0, logging_js_1.logConfigUpdated)(runtime);
    runtime.log(`${params.logPrefix}: ${getFallbacks(updated, params.key).join(", ")}`);
}
async function clearFallbacksCommand(params, runtime) {
    await (0, shared_js_1.updateConfig)((cfg) => {
        return patchDefaultsFallbacks(cfg, { key: params.key, fallbacks: [] });
    });
    (0, logging_js_1.logConfigUpdated)(runtime);
    runtime.log(params.clearedMessage);
}
