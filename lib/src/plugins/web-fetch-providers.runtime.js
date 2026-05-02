"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.resolvePluginWebFetchProviders = resolvePluginWebFetchProviders;
exports.resolveRuntimeWebFetchProviders = resolveRuntimeWebFetchProviders;
const web_fetch_providers_shared_js_1 = require("./web-fetch-providers.shared.js");
const web_provider_resolution_shared_js_1 = require("./web-provider-resolution-shared.js");
const web_provider_runtime_shared_js_1 = require("./web-provider-runtime-shared.js");
let webFetchProviderSnapshotCache = (0, web_provider_runtime_shared_js_1.createWebProviderSnapshotCache)();
function resetWebFetchProviderSnapshotCacheForTests() {
    webFetchProviderSnapshotCache = (0, web_provider_runtime_shared_js_1.createWebProviderSnapshotCache)();
}
exports.__testing = {
    resetWebFetchProviderSnapshotCacheForTests,
};
function resolveWebFetchCandidatePluginIds(params) {
    return (0, web_provider_resolution_shared_js_1.resolveManifestDeclaredWebProviderCandidatePluginIds)({
        contract: "webFetchProviders",
        configKey: "webFetch",
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        onlyPluginIds: params.onlyPluginIds,
        origin: params.origin,
    });
}
function mapRegistryWebFetchProviders(params) {
    return (0, web_provider_resolution_shared_js_1.mapRegistryProviders)({
        entries: params.registry.webFetchProviders,
        onlyPluginIds: params.onlyPluginIds,
        sortProviders: web_fetch_providers_shared_js_1.sortWebFetchProviders,
    });
}
function resolvePluginWebFetchProviders(params) {
    return (0, web_provider_runtime_shared_js_1.resolvePluginWebProviders)(params, {
        snapshotCache: webFetchProviderSnapshotCache,
        resolveBundledResolutionConfig: web_fetch_providers_shared_js_1.resolveBundledWebFetchResolutionConfig,
        resolveCandidatePluginIds: resolveWebFetchCandidatePluginIds,
        mapRegistryProviders: mapRegistryWebFetchProviders,
    });
}
function resolveRuntimeWebFetchProviders(params) {
    return (0, web_provider_runtime_shared_js_1.resolveRuntimeWebProviders)(params, {
        snapshotCache: webFetchProviderSnapshotCache,
        resolveBundledResolutionConfig: web_fetch_providers_shared_js_1.resolveBundledWebFetchResolutionConfig,
        resolveCandidatePluginIds: resolveWebFetchCandidatePluginIds,
        mapRegistryProviders: mapRegistryWebFetchProviders,
    });
}
