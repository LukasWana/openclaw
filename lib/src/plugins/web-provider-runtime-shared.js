"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createWebProviderSnapshotCache = createWebProviderSnapshotCache;
exports.resolvePluginWebProviders = resolvePluginWebProviders;
exports.resolveRuntimeWebProviders = resolveRuntimeWebProviders;
const activation_context_js_1 = require("./activation-context.js");
const cache_controls_js_1 = require("./cache-controls.js");
const loader_js_1 = require("./loader.js");
const plugin_scope_js_1 = require("./plugin-scope.js");
const runtime_js_1 = require("./runtime.js");
const load_context_js_1 = require("./runtime/load-context.js");
const web_provider_resolution_shared_js_1 = require("./web-provider-resolution-shared.js");
function createWebProviderSnapshotCache() {
    return new WeakMap();
}
function resolveWebProviderLoadOptions(params, deps) {
    const env = params.env ?? process.env;
    const workspaceDir = params.workspaceDir ?? (0, runtime_js_1.getActivePluginRegistryWorkspaceDir)();
    const { config, activationSourceConfig, autoEnabledReasons } = deps.resolveBundledResolutionConfig({
        ...params,
        workspaceDir,
        env,
    });
    const onlyPluginIds = (0, plugin_scope_js_1.normalizePluginIdScope)(deps.resolveCandidatePluginIds({
        config,
        workspaceDir,
        env,
        onlyPluginIds: params.onlyPluginIds,
        origin: params.origin,
    }));
    return (0, load_context_js_1.buildPluginRuntimeLoadOptionsFromValues)({
        env,
        config,
        activationSourceConfig,
        autoEnabledReasons,
        workspaceDir,
        logger: (0, load_context_js_1.createPluginRuntimeLoaderLogger)(),
    }, {
        cache: params.cache ?? false,
        activate: params.activate ?? false,
        ...((0, plugin_scope_js_1.hasExplicitPluginIdScope)(onlyPluginIds) ? { onlyPluginIds } : {}),
    });
}
function resolvePluginWebProviders(params, deps) {
    const env = params.env ?? process.env;
    const workspaceDir = params.workspaceDir ?? (0, runtime_js_1.getActivePluginRegistryWorkspaceDir)();
    if (params.mode === "setup") {
        const pluginIds = deps.resolveCandidatePluginIds({
            config: params.config,
            workspaceDir,
            env,
            onlyPluginIds: params.onlyPluginIds,
            origin: params.origin,
        }) ?? [];
        if (pluginIds.length === 0) {
            return [];
        }
        const registry = (0, loader_js_1.loadOpenClawPlugins)((0, load_context_js_1.buildPluginRuntimeLoadOptionsFromValues)({
            config: (0, activation_context_js_1.withActivatedPluginIds)({
                config: params.config,
                pluginIds,
            }),
            activationSourceConfig: params.config,
            autoEnabledReasons: {},
            workspaceDir,
            env,
            logger: (0, load_context_js_1.createPluginRuntimeLoaderLogger)(),
        }, {
            onlyPluginIds: pluginIds,
            cache: params.cache ?? false,
            activate: params.activate ?? false,
        }));
        return deps.mapRegistryProviders({ registry, onlyPluginIds: pluginIds });
    }
    const cacheOwnerConfig = params.config;
    const shouldMemoizeSnapshot = params.activate !== true && params.cache !== true && (0, cache_controls_js_1.shouldUsePluginSnapshotCache)(env);
    const cacheKey = (0, web_provider_resolution_shared_js_1.buildWebProviderSnapshotCacheKey)({
        config: cacheOwnerConfig,
        workspaceDir,
        bundledAllowlistCompat: params.bundledAllowlistCompat,
        onlyPluginIds: params.onlyPluginIds,
        origin: params.origin,
        envKey: (0, cache_controls_js_1.buildPluginSnapshotCacheEnvKey)(env),
    });
    if (cacheOwnerConfig && shouldMemoizeSnapshot) {
        const configCache = deps.snapshotCache.get(cacheOwnerConfig);
        const envCache = configCache?.get(env);
        const cached = envCache?.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
            return cached.providers;
        }
    }
    const memoizeSnapshot = (providers) => {
        if (!cacheOwnerConfig || !shouldMemoizeSnapshot) {
            return;
        }
        const ttlMs = (0, cache_controls_js_1.resolvePluginSnapshotCacheTtlMs)(env);
        let configCache = deps.snapshotCache.get(cacheOwnerConfig);
        if (!configCache) {
            configCache = new WeakMap();
            deps.snapshotCache.set(cacheOwnerConfig, configCache);
        }
        let envCache = configCache.get(env);
        if (!envCache) {
            envCache = new Map();
            configCache.set(env, envCache);
        }
        envCache.set(cacheKey, {
            expiresAt: Date.now() + ttlMs,
            providers,
        });
    };
    const loadOptions = resolveWebProviderLoadOptions(params, deps);
    const compatible = (0, loader_js_1.resolveCompatibleRuntimePluginRegistry)(loadOptions);
    if (compatible) {
        const resolved = deps.mapRegistryProviders({
            registry: compatible,
            onlyPluginIds: params.onlyPluginIds,
        });
        memoizeSnapshot(resolved);
        return resolved;
    }
    if ((0, loader_js_1.isPluginRegistryLoadInFlight)(loadOptions)) {
        return [];
    }
    const resolved = deps.mapRegistryProviders({
        registry: (0, loader_js_1.loadOpenClawPlugins)(loadOptions),
        onlyPluginIds: params.onlyPluginIds,
    });
    memoizeSnapshot(resolved);
    return resolved;
}
function resolveRuntimeWebProviders(params, deps) {
    const loadOptions = params.config === undefined ? undefined : resolveWebProviderLoadOptions(params, deps);
    const runtimeRegistry = (0, loader_js_1.resolveRuntimePluginRegistry)(loadOptions);
    if (runtimeRegistry) {
        return deps.mapRegistryProviders({
            registry: runtimeRegistry,
            onlyPluginIds: params.onlyPluginIds,
        });
    }
    return resolvePluginWebProviders(params, deps);
}
