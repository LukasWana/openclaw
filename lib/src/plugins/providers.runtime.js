"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPluginProvidersLoadInFlight = isPluginProvidersLoadInFlight;
exports.resolvePluginProviders = resolvePluginProviders;
const activation_context_js_1 = require("./activation-context.js");
const activation_context_js_2 = require("./activation-context.js");
const activation_planner_js_1 = require("./activation-planner.js");
const loader_js_1 = require("./loader.js");
const plugin_scope_js_1 = require("./plugin-scope.js");
const providers_js_1 = require("./providers.js");
const runtime_js_1 = require("./runtime.js");
const load_context_js_1 = require("./runtime/load-context.js");
function dedupeSortedPluginIds(values) {
    return [...new Set(values)].toSorted((left, right) => left.localeCompare(right));
}
function resolveExplicitProviderOwnerPluginIds(params) {
    return dedupeSortedPluginIds(params.providerRefs.flatMap((provider) => {
        const plannedPluginIds = (0, activation_planner_js_1.resolveManifestActivationPluginIds)({
            trigger: {
                kind: "provider",
                provider,
            },
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
        });
        if (plannedPluginIds.length > 0) {
            return plannedPluginIds;
        }
        // Keep legacy provider/CLI-backend ownership working until every owner is
        // expressible through activation descriptors.
        return ((0, providers_js_1.resolveOwningPluginIdsForProvider)({
            provider,
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
        }) ?? []);
    }));
}
function mergeExplicitOwnerPluginIds(providerPluginIds, explicitOwnerPluginIds) {
    if (explicitOwnerPluginIds.length === 0) {
        return [...providerPluginIds];
    }
    return dedupeSortedPluginIds([...providerPluginIds, ...explicitOwnerPluginIds]);
}
function resolvePluginProviderLoadBase(params) {
    const env = params.env ?? process.env;
    const workspaceDir = params.workspaceDir ?? (0, runtime_js_1.getActivePluginRegistryWorkspaceDir)();
    const providerOwnedPluginIds = params.providerRefs?.length
        ? resolveExplicitProviderOwnerPluginIds({
            providerRefs: params.providerRefs,
            config: params.config,
            workspaceDir,
            env,
        })
        : [];
    const modelOwnedPluginIds = params.modelRefs?.length
        ? (0, providers_js_1.resolveOwningPluginIdsForModelRefs)({
            models: params.modelRefs,
            config: params.config,
            workspaceDir,
            env,
        })
        : [];
    const requestedPluginIds = (0, plugin_scope_js_1.hasExplicitPluginIdScope)(params.onlyPluginIds) ||
        params.providerRefs?.length ||
        params.modelRefs?.length ||
        providerOwnedPluginIds.length > 0 ||
        modelOwnedPluginIds.length > 0
        ? [
            ...new Set([
                ...(params.onlyPluginIds ?? []),
                ...providerOwnedPluginIds,
                ...modelOwnedPluginIds,
            ]),
        ].toSorted((left, right) => left.localeCompare(right))
        : undefined;
    const explicitOwnerPluginIds = dedupeSortedPluginIds([
        ...providerOwnedPluginIds,
        ...modelOwnedPluginIds,
    ]);
    return {
        env,
        workspaceDir,
        requestedPluginIds,
        explicitOwnerPluginIds,
        rawConfig: params.config,
    };
}
function resolveSetupProviderPluginLoadState(params, base) {
    const providerPluginIds = (0, providers_js_1.resolveDiscoveredProviderPluginIds)({
        config: params.config,
        workspaceDir: base.workspaceDir,
        env: base.env,
        onlyPluginIds: base.requestedPluginIds,
        includeUntrustedWorkspacePlugins: params.includeUntrustedWorkspacePlugins,
    });
    const explicitOwnerPluginIds = (0, providers_js_1.resolveDiscoverableProviderOwnerPluginIds)({
        pluginIds: base.explicitOwnerPluginIds,
        config: params.config,
        workspaceDir: base.workspaceDir,
        env: base.env,
        includeUntrustedWorkspacePlugins: params.includeUntrustedWorkspacePlugins,
    });
    const setupPluginIds = mergeExplicitOwnerPluginIds(providerPluginIds, explicitOwnerPluginIds);
    if (setupPluginIds.length === 0) {
        return undefined;
    }
    const setupConfig = (0, activation_context_js_1.withActivatedPluginIds)({
        config: base.rawConfig,
        pluginIds: setupPluginIds,
    });
    const loadOptions = (0, load_context_js_1.buildPluginRuntimeLoadOptionsFromValues)({
        config: setupConfig,
        activationSourceConfig: setupConfig,
        autoEnabledReasons: {},
        workspaceDir: base.workspaceDir,
        env: base.env,
        logger: (0, load_context_js_1.createPluginRuntimeLoaderLogger)(),
    }, {
        onlyPluginIds: setupPluginIds,
        pluginSdkResolution: params.pluginSdkResolution,
        cache: params.cache ?? false,
        activate: params.activate ?? false,
    });
    return { loadOptions };
}
function resolveRuntimeProviderPluginLoadState(params, base) {
    const explicitOwnerPluginIds = (0, providers_js_1.resolveActivatableProviderOwnerPluginIds)({
        pluginIds: base.explicitOwnerPluginIds,
        config: base.rawConfig,
        workspaceDir: base.workspaceDir,
        env: base.env,
        includeUntrustedWorkspacePlugins: params.includeUntrustedWorkspacePlugins,
    });
    const runtimeRequestedPluginIds = base.requestedPluginIds !== undefined
        ? dedupeSortedPluginIds([...(params.onlyPluginIds ?? []), ...explicitOwnerPluginIds])
        : undefined;
    const requestConfig = (0, activation_context_js_1.withActivatedPluginIds)({
        config: base.rawConfig,
        pluginIds: explicitOwnerPluginIds,
    });
    const activation = (0, activation_context_js_2.resolveBundledPluginCompatibleActivationInputs)({
        rawConfig: requestConfig,
        env: base.env,
        workspaceDir: base.workspaceDir,
        onlyPluginIds: runtimeRequestedPluginIds,
        applyAutoEnable: true,
        compatMode: {
            allowlist: params.bundledProviderAllowlistCompat,
            enablement: "allowlist",
            vitest: params.bundledProviderVitestCompat,
        },
        resolveCompatPluginIds: providers_js_1.resolveBundledProviderCompatPluginIds,
    });
    const config = params.bundledProviderVitestCompat
        ? (0, providers_js_1.withBundledProviderVitestCompat)({
            config: activation.config,
            pluginIds: activation.compatPluginIds,
            env: base.env,
        })
        : activation.config;
    const providerPluginIds = mergeExplicitOwnerPluginIds((0, providers_js_1.resolveEnabledProviderPluginIds)({
        config,
        workspaceDir: base.workspaceDir,
        env: base.env,
        onlyPluginIds: runtimeRequestedPluginIds,
    }), explicitOwnerPluginIds);
    const loadOptions = (0, load_context_js_1.buildPluginRuntimeLoadOptionsFromValues)({
        config,
        activationSourceConfig: activation.activationSourceConfig,
        autoEnabledReasons: activation.autoEnabledReasons,
        workspaceDir: base.workspaceDir,
        env: base.env,
        logger: (0, load_context_js_1.createPluginRuntimeLoaderLogger)(),
    }, {
        onlyPluginIds: providerPluginIds,
        pluginSdkResolution: params.pluginSdkResolution,
        cache: params.cache ?? false,
        activate: params.activate ?? false,
    });
    return { loadOptions };
}
function isPluginProvidersLoadInFlight(params) {
    const base = resolvePluginProviderLoadBase(params);
    const loadState = params.mode === "setup"
        ? resolveSetupProviderPluginLoadState(params, base)
        : resolveRuntimeProviderPluginLoadState(params, base);
    if (!loadState) {
        return false;
    }
    return (0, loader_js_1.isPluginRegistryLoadInFlight)(loadState.loadOptions);
}
function resolvePluginProviders(params) {
    const base = resolvePluginProviderLoadBase(params);
    if (params.mode === "setup") {
        const loadState = resolveSetupProviderPluginLoadState(params, base);
        if (!loadState) {
            return [];
        }
        const registry = (0, loader_js_1.loadOpenClawPlugins)(loadState.loadOptions);
        return registry.providers.map((entry) => ({
            ...entry.provider,
            pluginId: entry.pluginId,
        }));
    }
    const loadState = resolveRuntimeProviderPluginLoadState(params, base);
    const registry = (0, loader_js_1.resolveRuntimePluginRegistry)(loadState.loadOptions);
    if (!registry) {
        return [];
    }
    return registry.providers.map((entry) => ({
        ...entry.provider,
        pluginId: entry.pluginId,
    }));
}
