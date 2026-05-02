"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConfiguredEntries = resolveConfiguredEntries;
const model_selection_js_1 = require("../../agents/model-selection.js");
const model_input_js_1 = require("../../config/model-input.js");
const shared_js_1 = require("./shared.js");
function resolveConfiguredEntries(cfg) {
    const resolvedDefault = (0, model_selection_js_1.resolveConfiguredModelRef)({
        cfg,
        defaultProvider: shared_js_1.DEFAULT_PROVIDER,
        defaultModel: shared_js_1.DEFAULT_MODEL,
    });
    const aliasIndex = (0, model_selection_js_1.buildModelAliasIndex)({
        cfg,
        defaultProvider: shared_js_1.DEFAULT_PROVIDER,
    });
    const order = [];
    const tagsByKey = new Map();
    const aliasesByKey = new Map();
    for (const [key, aliases] of aliasIndex.byKey.entries()) {
        aliasesByKey.set(key, aliases);
    }
    const addEntry = (ref, tag) => {
        const key = (0, shared_js_1.modelKey)(ref.provider, ref.model);
        if (!tagsByKey.has(key)) {
            tagsByKey.set(key, new Set());
            order.push(key);
        }
        tagsByKey.get(key)?.add(tag);
    };
    const addResolvedModelRef = (raw, tag) => {
        const resolved = (0, model_selection_js_1.resolveModelRefFromString)({
            raw,
            defaultProvider: shared_js_1.DEFAULT_PROVIDER,
            aliasIndex,
        });
        if (resolved) {
            addEntry(resolved.ref, tag);
        }
    };
    addEntry(resolvedDefault, "default");
    const modelFallbacks = (0, model_input_js_1.resolveAgentModelFallbackValues)(cfg.agents?.defaults?.model);
    const imageFallbacks = (0, model_input_js_1.resolveAgentModelFallbackValues)(cfg.agents?.defaults?.imageModel);
    const imagePrimary = (0, model_input_js_1.resolveAgentModelPrimaryValue)(cfg.agents?.defaults?.imageModel) ?? "";
    modelFallbacks.forEach((raw, idx) => {
        addResolvedModelRef(raw, `fallback#${idx + 1}`);
    });
    if (imagePrimary) {
        addResolvedModelRef(imagePrimary, "image");
    }
    imageFallbacks.forEach((raw, idx) => {
        addResolvedModelRef(raw, `img-fallback#${idx + 1}`);
    });
    for (const key of Object.keys(cfg.agents?.defaults?.models ?? {})) {
        const parsed = (0, model_selection_js_1.parseModelRef)(key, shared_js_1.DEFAULT_PROVIDER);
        if (!parsed) {
            continue;
        }
        addEntry(parsed, "configured");
    }
    const entries = order.map((key) => {
        const slash = key.indexOf("/");
        const provider = slash === -1 ? key : key.slice(0, slash);
        const model = slash === -1 ? "" : key.slice(slash + 1);
        return {
            key,
            ref: { provider, model },
            tags: tagsByKey.get(key) ?? new Set(),
            aliases: aliasesByKey.get(key) ?? [],
        };
    });
    return { entries };
}
