"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sortWebSearchProviders = sortWebSearchProviders;
exports.sortWebSearchProvidersForAutoDetect = sortWebSearchProvidersForAutoDetect;
exports.resolveBundledWebSearchResolutionConfig = resolveBundledWebSearchResolutionConfig;
const web_provider_resolution_shared_js_1 = require("./web-provider-resolution-shared.js");
function sortWebSearchProviders(providers) {
    return (0, web_provider_resolution_shared_js_1.sortPluginProviders)(providers);
}
function sortWebSearchProvidersForAutoDetect(providers) {
    return (0, web_provider_resolution_shared_js_1.sortPluginProvidersForAutoDetect)(providers);
}
function resolveBundledWebSearchResolutionConfig(params) {
    return (0, web_provider_resolution_shared_js_1.resolveBundledWebProviderResolutionConfig)({
        contract: "webSearchProviders",
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        bundledAllowlistCompat: params.bundledAllowlistCompat,
    });
}
