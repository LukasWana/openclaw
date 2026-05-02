"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureModelAllowlistEntry = ensureModelAllowlistEntry;
const defaults_js_1 = require("../agents/defaults.js");
const model_allowlist_ref_js_1 = require("../agents/model-allowlist-ref.js");
function ensureModelAllowlistEntry(params) {
    const rawModelRef = params.modelRef.trim();
    if (!rawModelRef) {
        return params.cfg;
    }
    const models = { ...params.cfg.agents?.defaults?.models };
    const keySet = new Set([rawModelRef]);
    const canonicalKey = (0, model_allowlist_ref_js_1.resolveAllowlistModelKey)(rawModelRef, params.defaultProvider ?? defaults_js_1.DEFAULT_PROVIDER);
    if (canonicalKey) {
        keySet.add(canonicalKey);
    }
    for (const key of keySet) {
        models[key] = {
            ...models[key],
        };
    }
    return {
        ...params.cfg,
        agents: {
            ...params.cfg.agents,
            defaults: {
                ...params.cfg.agents?.defaults,
                models,
            },
        },
    };
}
