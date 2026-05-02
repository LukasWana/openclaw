"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProvidersForModelsJsonWithDeps = resolveProvidersForModelsJsonWithDeps;
exports.planOpenClawModelsJsonWithDeps = planOpenClawModelsJsonWithDeps;
exports.planOpenClawModelsJson = planOpenClawModelsJson;
const utils_js_1 = require("../utils.js");
const models_config_merge_js_1 = require("./models-config.merge.js");
const models_config_providers_js_1 = require("./models-config.providers.js");
async function resolveProvidersForModelsJsonWithDeps(params, deps) {
    const { cfg, agentDir, env } = params;
    const explicitProviders = cfg.models?.providers ?? {};
    const resolveImplicitProvidersImpl = deps?.resolveImplicitProviders ?? models_config_providers_js_1.resolveImplicitProviders;
    const implicitProviders = await resolveImplicitProvidersImpl({
        agentDir,
        config: cfg,
        env,
        explicitProviders,
    });
    return (0, models_config_merge_js_1.mergeProviders)({
        implicit: implicitProviders,
        explicit: explicitProviders,
    });
}
function resolveProvidersForMode(params) {
    if (params.mode !== "merge") {
        return params.providers;
    }
    const existing = params.existingParsed;
    if (!(0, utils_js_1.isRecord)(existing) || !(0, utils_js_1.isRecord)(existing.providers)) {
        return params.providers;
    }
    const existingProviders = existing.providers;
    return (0, models_config_merge_js_1.mergeWithExistingProviderSecrets)({
        nextProviders: params.providers,
        existingProviders: existingProviders,
        secretRefManagedProviders: params.secretRefManagedProviders,
    });
}
async function planOpenClawModelsJsonWithDeps(params, deps) {
    const { cfg, agentDir, env } = params;
    const providers = await resolveProvidersForModelsJsonWithDeps({ cfg, agentDir, env }, deps);
    if (Object.keys(providers).length === 0) {
        return { action: "skip" };
    }
    const mode = cfg.models?.mode ?? "merge";
    const secretRefManagedProviders = new Set();
    const normalizedProviders = (0, models_config_providers_js_1.normalizeProviders)({
        providers,
        agentDir,
        env,
        secretDefaults: cfg.secrets?.defaults,
        sourceProviders: params.sourceConfigForSecrets?.models?.providers,
        sourceSecretDefaults: params.sourceConfigForSecrets?.secrets?.defaults,
        secretRefManagedProviders,
    }) ?? providers;
    const mergedProviders = resolveProvidersForMode({
        mode,
        existingParsed: params.existingParsed,
        providers: normalizedProviders,
        secretRefManagedProviders,
    });
    const secretEnforcedProviders = (0, models_config_providers_js_1.enforceSourceManagedProviderSecrets)({
        providers: mergedProviders,
        sourceProviders: params.sourceConfigForSecrets?.models?.providers,
        sourceSecretDefaults: params.sourceConfigForSecrets?.secrets?.defaults,
        secretRefManagedProviders,
    }) ?? mergedProviders;
    const finalProviders = (0, models_config_providers_js_1.applyNativeStreamingUsageCompat)(secretEnforcedProviders);
    const nextContents = `${JSON.stringify({ providers: finalProviders }, null, 2)}\n`;
    if (params.existingRaw === nextContents) {
        return { action: "noop" };
    }
    return {
        action: "write",
        contents: nextContents,
    };
}
async function planOpenClawModelsJson(params) {
    return planOpenClawModelsJsonWithDeps(params);
}
