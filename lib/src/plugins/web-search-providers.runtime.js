"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.resolvePluginWebSearchProviders = resolvePluginWebSearchProviders;
exports.resolveRuntimeWebSearchProviders = resolveRuntimeWebSearchProviders;
const web_provider_resolution_shared_js_1 = require("./web-provider-resolution-shared.js");
const web_provider_runtime_shared_js_1 = require("./web-provider-runtime-shared.js");
const web_search_providers_shared_js_1 = require("./web-search-providers.shared.js");
let webSearchProviderSnapshotCache = (0, web_provider_runtime_shared_js_1.createWebProviderSnapshotCache)();
function resetWebSearchProviderSnapshotCacheForTests() {
    webSearchProviderSnapshotCache = (0, web_provider_runtime_shared_js_1.createWebProviderSnapshotCache)();
}
exports.__testing = {
    resetWebSearchProviderSnapshotCacheForTests,
};
function resolveWebSearchCandidatePluginIds(params) {
    return (0, web_provider_resolution_shared_js_1.resolveManifestDeclaredWebProviderCandidatePluginIds)({
        contract: "webSearchProviders",
        configKey: "webSearch",
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        onlyPluginIds: params.onlyPluginIds,
        origin: params.origin,
    });
}
function mapRegistryWebSearchProviders(params) {
    return (0, web_provider_resolution_shared_js_1.mapRegistryProviders)({
        entries: params.registry.webSearchProviders,
        onlyPluginIds: params.onlyPluginIds,
        sortProviders: web_search_providers_shared_js_1.sortWebSearchProviders,
    });
}
function resolvePluginWebSearchProviders(params) {
    return (0, web_provider_runtime_shared_js_1.resolvePluginWebProviders)(params, {
        snapshotCache: webSearchProviderSnapshotCache,
        resolveBundledResolutionConfig: web_search_providers_shared_js_1.resolveBundledWebSearchResolutionConfig,
        resolveCandidatePluginIds: resolveWebSearchCandidatePluginIds,
        mapRegistryProviders: mapRegistryWebSearchProviders,
    });
}
function resolveRuntimeWebSearchProviders(params) {
    return (0, web_provider_runtime_shared_js_1.resolveRuntimeWebProviders)(params, {
        snapshotCache: webSearchProviderSnapshotCache,
        resolveBundledResolutionConfig: web_search_providers_shared_js_1.resolveBundledWebSearchResolutionConfig,
        resolveCandidatePluginIds: resolveWebSearchCandidatePluginIds,
        mapRegistryProviders: mapRegistryWebSearchProviders,
    });
}
