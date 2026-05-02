"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCronModelSelection = resolveCronModelSelection;
const run_model_selection_runtime_js_1 = require("./run-model-selection.runtime.js");
async function resolveCronModelSelection(params) {
    const resolvedDefault = (0, run_model_selection_runtime_js_1.resolveConfiguredModelRef)({
        cfg: params.cfgWithAgentDefaults,
        defaultProvider: run_model_selection_runtime_js_1.DEFAULT_PROVIDER,
        defaultModel: run_model_selection_runtime_js_1.DEFAULT_MODEL,
    });
    let provider = resolvedDefault.provider;
    let model = resolvedDefault.model;
    let catalog;
    const loadCatalogOnce = async () => {
        if (!catalog) {
            catalog = await (0, run_model_selection_runtime_js_1.loadModelCatalog)({ config: params.cfgWithAgentDefaults });
        }
        return catalog;
    };
    const subagentModelRaw = (0, run_model_selection_runtime_js_1.normalizeModelSelection)(params.agentConfigOverride?.subagents?.model) ??
        (0, run_model_selection_runtime_js_1.normalizeModelSelection)(params.agentConfigOverride?.model) ??
        (0, run_model_selection_runtime_js_1.normalizeModelSelection)(params.cfg.agents?.defaults?.subagents?.model);
    if (subagentModelRaw) {
        const resolvedSubagent = (0, run_model_selection_runtime_js_1.resolveAllowedModelRef)({
            cfg: params.cfgWithAgentDefaults,
            catalog: await loadCatalogOnce(),
            raw: subagentModelRaw,
            defaultProvider: resolvedDefault.provider,
            defaultModel: resolvedDefault.model,
        });
        if (!("error" in resolvedSubagent)) {
            provider = resolvedSubagent.ref.provider;
            model = resolvedSubagent.ref.model;
        }
    }
    let hooksGmailModelApplied = false;
    const hooksGmailModelRef = params.isGmailHook
        ? (0, run_model_selection_runtime_js_1.resolveHooksGmailModel)({
            cfg: params.cfg,
            defaultProvider: run_model_selection_runtime_js_1.DEFAULT_PROVIDER,
        })
        : null;
    if (hooksGmailModelRef) {
        const status = (0, run_model_selection_runtime_js_1.getModelRefStatus)({
            cfg: params.cfg,
            catalog: await loadCatalogOnce(),
            ref: hooksGmailModelRef,
            defaultProvider: resolvedDefault.provider,
            defaultModel: resolvedDefault.model,
        });
        if (status.allowed) {
            provider = hooksGmailModelRef.provider;
            model = hooksGmailModelRef.model;
            hooksGmailModelApplied = true;
        }
    }
    const modelOverrideRaw = params.payload.kind === "agentTurn" ? params.payload.model : undefined;
    const modelOverride = typeof modelOverrideRaw === "string" ? modelOverrideRaw.trim() : undefined;
    if (modelOverride !== undefined && modelOverride.length > 0) {
        const resolvedOverride = (0, run_model_selection_runtime_js_1.resolveAllowedModelRef)({
            cfg: params.cfgWithAgentDefaults,
            catalog: await loadCatalogOnce(),
            raw: modelOverride,
            defaultProvider: resolvedDefault.provider,
            defaultModel: resolvedDefault.model,
        });
        if ("error" in resolvedOverride) {
            if (resolvedOverride.error.startsWith("model not allowed:")) {
                return {
                    ok: true,
                    provider,
                    model,
                    warning: `cron: payload.model '${modelOverride}' not allowed, falling back to agent defaults`,
                };
            }
            return { ok: false, error: resolvedOverride.error };
        }
        provider = resolvedOverride.ref.provider;
        model = resolvedOverride.ref.model;
    }
    if (!modelOverride && !hooksGmailModelApplied) {
        const sessionModelOverride = params.sessionEntry.modelOverride?.trim();
        if (sessionModelOverride) {
            const sessionProviderOverride = params.sessionEntry.providerOverride?.trim() || resolvedDefault.provider;
            const resolvedSessionOverride = (0, run_model_selection_runtime_js_1.resolveAllowedModelRef)({
                cfg: params.cfgWithAgentDefaults,
                catalog: await loadCatalogOnce(),
                raw: `${sessionProviderOverride}/${sessionModelOverride}`,
                defaultProvider: resolvedDefault.provider,
                defaultModel: resolvedDefault.model,
            });
            if (!("error" in resolvedSessionOverride)) {
                provider = resolvedSessionOverride.ref.provider;
                model = resolvedSessionOverride.ref.model;
            }
        }
    }
    return { ok: true, provider, model };
}
