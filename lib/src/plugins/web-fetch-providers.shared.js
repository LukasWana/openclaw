"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sortWebFetchProviders = sortWebFetchProviders;
exports.sortWebFetchProvidersForAutoDetect = sortWebFetchProvidersForAutoDetect;
exports.resolveBundledWebFetchResolutionConfig = resolveBundledWebFetchResolutionConfig;
const web_provider_resolution_shared_js_1 = require("./web-provider-resolution-shared.js");
function sortWebFetchProviders(providers) {
    return (0, web_provider_resolution_shared_js_1.sortPluginProviders)(providers);
}
function sortWebFetchProvidersForAutoDetect(providers) {
    return (0, web_provider_resolution_shared_js_1.sortPluginProvidersForAutoDetect)(providers);
}
function resolveBundledWebFetchResolutionConfig(params) {
    return (0, web_provider_resolution_shared_js_1.resolveBundledWebProviderResolutionConfig)({
        contract: "webFetchProviders",
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        bundledAllowlistCompat: params.bundledAllowlistCompat,
    });
}
