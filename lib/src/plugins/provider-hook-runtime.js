"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.clearProviderRuntimeHookCache = clearProviderRuntimeHookCache;
exports.resetProviderRuntimeHookCacheForTest = resetProviderRuntimeHookCacheForTest;
exports.resolveProviderPluginsForHooks = resolveProviderPluginsForHooks;
exports.resolveProviderRuntimePlugin = resolveProviderRuntimePlugin;
exports.resolveProviderHookPlugin = resolveProviderHookPlugin;
exports.prepareProviderExtraParams = prepareProviderExtraParams;
exports.wrapProviderStreamFn = wrapProviderStreamFn;
const provider_id_js_1 = require("../agents/provider-id.js");
const plugin_scope_js_1 = require("./plugin-scope.js");
const providers_runtime_js_1 = require("./providers.runtime.js");
const roots_js_1 = require("./roots.js");
const runtime_state_js_1 = require("./runtime-state.js");
function matchesProviderId(provider, providerId) {
    const normalized = (0, provider_id_js_1.normalizeProviderId)(providerId);
    if (!normalized) {
        return false;
    }
    if ((0, provider_id_js_1.normalizeProviderId)(provider.id) === normalized) {
        return true;
    }
    return [...(provider.aliases ?? []), ...(provider.hookAliases ?? [])].some((alias) => (0, provider_id_js_1.normalizeProviderId)(alias) === normalized);
}
let cachedHookProvidersWithoutConfig = new WeakMap();
let cachedHookProvidersByConfig = new WeakMap();
function resolveHookProviderCacheBucket(params) {
    if (!params.config) {
        let bucket = cachedHookProvidersWithoutConfig.get(params.env);
        if (!bucket) {
            bucket = new Map();
            cachedHookProvidersWithoutConfig.set(params.env, bucket);
        }
        return bucket;
    }
    let envBuckets = cachedHookProvidersByConfig.get(params.config);
    if (!envBuckets) {
        envBuckets = new WeakMap();
        cachedHookProvidersByConfig.set(params.config, envBuckets);
    }
    let bucket = envBuckets.get(params.env);
    if (!bucket) {
        bucket = new Map();
        envBuckets.set(params.env, bucket);
    }
    return bucket;
}
function buildHookProviderCacheKey(params) {
    const { roots } = (0, roots_js_1.resolvePluginCacheInputs)({
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    const onlyPluginIds = (0, plugin_scope_js_1.normalizePluginIdScope)(params.onlyPluginIds);
    return `${roots.workspace ?? ""}::${roots.global}::${roots.stock ?? ""}::${JSON.stringify(params.config ?? null)}::${(0, plugin_scope_js_1.serializePluginIdScope)(onlyPluginIds)}::${JSON.stringify(params.providerRefs ?? [])}`;
}
function clearProviderRuntimeHookCache() {
    cachedHookProvidersWithoutConfig = new WeakMap();
    cachedHookProvidersByConfig = new WeakMap();
}
function resetProviderRuntimeHookCacheForTest() {
    clearProviderRuntimeHookCache();
}
exports.__testing = {
    buildHookProviderCacheKey,
};
function resolveProviderPluginsForHooks(params) {
    const env = params.env ?? process.env;
    const workspaceDir = params.workspaceDir ?? (0, runtime_state_js_1.getActivePluginRegistryWorkspaceDirFromState)();
    const cacheBucket = resolveHookProviderCacheBucket({
        config: params.config,
        env,
    });
    const cacheKey = buildHookProviderCacheKey({
        config: params.config,
        workspaceDir,
        onlyPluginIds: params.onlyPluginIds,
        providerRefs: params.providerRefs,
        env,
    });
    const cached = cacheBucket.get(cacheKey);
    if (cached) {
        return cached;
    }
    if ((0, providers_runtime_js_1.isPluginProvidersLoadInFlight)({
        ...params,
        workspaceDir,
        env,
        activate: false,
        cache: false,
        bundledProviderAllowlistCompat: true,
        bundledProviderVitestCompat: true,
    })) {
        return [];
    }
    const resolved = (0, providers_runtime_js_1.resolvePluginProviders)({
        ...params,
        workspaceDir,
        env,
        activate: false,
        cache: false,
        bundledProviderAllowlistCompat: true,
        bundledProviderVitestCompat: true,
    });
    cacheBucket.set(cacheKey, resolved);
    return resolved;
}
function resolveProviderRuntimePlugin(params) {
    return resolveProviderPluginsForHooks({
        config: params.config,
        workspaceDir: params.workspaceDir ?? (0, runtime_state_js_1.getActivePluginRegistryWorkspaceDirFromState)(),
        env: params.env,
        providerRefs: [params.provider],
    }).find((plugin) => matchesProviderId(plugin, params.provider));
}
function resolveProviderHookPlugin(params) {
    return (resolveProviderRuntimePlugin(params) ??
        resolveProviderPluginsForHooks({
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
        }).find((candidate) => matchesProviderId(candidate, params.provider)));
}
function prepareProviderExtraParams(params) {
    return resolveProviderRuntimePlugin(params)?.prepareExtraParams?.(params.context) ?? undefined;
}
function wrapProviderStreamFn(params) {
    return resolveProviderHookPlugin(params)?.wrapStreamFn?.(params.context) ?? undefined;
}
