"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeProviderConfigForConfigDefaults = normalizeProviderConfigForConfigDefaults;
exports.applyProviderConfigDefaultsForConfig = applyProviderConfigDefaultsForConfig;
const provider_public_artifacts_js_1 = require("../plugins/provider-public-artifacts.js");
function normalizeProviderConfigForConfigDefaults(params) {
    const normalized = (0, provider_public_artifacts_js_1.resolveBundledProviderPolicySurface)(params.provider)?.normalizeConfig?.({
        provider: params.provider,
        providerConfig: params.providerConfig,
    });
    return normalized && normalized !== params.providerConfig ? normalized : params.providerConfig;
}
function applyProviderConfigDefaultsForConfig(params) {
    return ((0, provider_public_artifacts_js_1.resolveBundledProviderPolicySurface)(params.provider)?.applyConfigDefaults?.({
        provider: params.provider,
        config: params.config,
        env: params.env,
    }) ?? params.config);
}
