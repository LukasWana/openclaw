"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.withBundledProviderVitestCompat = withBundledProviderVitestCompat;
exports.resolveBundledProviderCompatPluginIds = resolveBundledProviderCompatPluginIds;
exports.resolveEnabledProviderPluginIds = resolveEnabledProviderPluginIds;
exports.resolveDiscoveredProviderPluginIds = resolveDiscoveredProviderPluginIds;
exports.resolveDiscoverableProviderOwnerPluginIds = resolveDiscoverableProviderOwnerPluginIds;
exports.resolveActivatableProviderOwnerPluginIds = resolveActivatableProviderOwnerPluginIds;
exports.resolveOwningPluginIdsForProvider = resolveOwningPluginIdsForProvider;
exports.resolveOwningPluginIdsForModelRef = resolveOwningPluginIdsForModelRef;
exports.resolveOwningPluginIdsForModelRefs = resolveOwningPluginIdsForModelRefs;
exports.resolveNonBundledProviderPluginIds = resolveNonBundledProviderPluginIds;
exports.resolveCatalogHookProviderPluginIds = resolveCatalogHookProviderPluginIds;
const provider_id_js_1 = require("../agents/provider-id.js");
const bundled_compat_js_1 = require("./bundled-compat.js");
const config_state_js_1 = require("./config-state.js");
const manifest_owner_policy_js_1 = require("./manifest-owner-policy.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
const plugin_scope_js_1 = require("./plugin-scope.js");
function withBundledProviderVitestCompat(params) {
    return (0, bundled_compat_js_1.withBundledPluginVitestCompat)(params);
}
function resolveBundledProviderCompatPluginIds(params) {
    const onlyPluginIdSet = (0, plugin_scope_js_1.createPluginIdScopeSet)(params.onlyPluginIds);
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    return registry.plugins
        .filter((plugin) => plugin.origin === "bundled" &&
        plugin.providers.length > 0 &&
        (!onlyPluginIdSet || onlyPluginIdSet.has(plugin.id)))
        .map((plugin) => plugin.id)
        .toSorted((left, right) => left.localeCompare(right));
}
function resolveEnabledProviderPluginIds(params) {
    const onlyPluginIdSet = (0, plugin_scope_js_1.createPluginIdScopeSet)(params.onlyPluginIds);
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    const normalizedConfig = (0, config_state_js_1.normalizePluginsConfig)(params.config?.plugins);
    return registry.plugins
        .filter((plugin) => plugin.providers.length > 0 &&
        (!onlyPluginIdSet || onlyPluginIdSet.has(plugin.id)) &&
        (0, config_state_js_1.resolveEffectivePluginActivationState)({
            id: plugin.id,
            origin: plugin.origin,
            config: normalizedConfig,
            rootConfig: params.config,
            enabledByDefault: plugin.enabledByDefault,
        }).activated)
        .map((plugin) => plugin.id)
        .toSorted((left, right) => left.localeCompare(right));
}
function resolveDiscoveredProviderPluginIds(params) {
    const onlyPluginIdSet = (0, plugin_scope_js_1.createPluginIdScopeSet)(params.onlyPluginIds);
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    const shouldFilterUntrustedWorkspacePlugins = params.includeUntrustedWorkspacePlugins === false;
    const normalizedConfig = (0, config_state_js_1.normalizePluginsConfig)(params.config?.plugins);
    return registry.plugins
        .filter((plugin) => {
        if (!(plugin.providers.length > 0 && (!onlyPluginIdSet || onlyPluginIdSet.has(plugin.id)))) {
            return false;
        }
        return isProviderPluginEligibleForSetupDiscovery({
            plugin,
            shouldFilterUntrustedWorkspacePlugins,
            normalizedConfig,
            rootConfig: params.config,
        });
    })
        .map((plugin) => plugin.id)
        .toSorted((left, right) => left.localeCompare(right));
}
function isProviderPluginEligibleForSetupDiscovery(params) {
    if (!params.shouldFilterUntrustedWorkspacePlugins || params.plugin.origin !== "workspace") {
        return true;
    }
    if (!(0, manifest_owner_policy_js_1.passesManifestOwnerBasePolicy)({
        plugin: params.plugin,
        normalizedConfig: params.normalizedConfig,
    })) {
        return false;
    }
    return (0, manifest_owner_policy_js_1.isActivatedManifestOwner)({
        plugin: params.plugin,
        normalizedConfig: params.normalizedConfig,
        rootConfig: params.rootConfig,
    });
}
function resolveDiscoverableProviderOwnerPluginIds(params) {
    if (params.pluginIds.length === 0) {
        return [];
    }
    const pluginIdSet = new Set(params.pluginIds);
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    const shouldFilterUntrustedWorkspacePlugins = params.includeUntrustedWorkspacePlugins === false;
    const normalizedConfig = (0, config_state_js_1.normalizePluginsConfig)(params.config?.plugins);
    return registry.plugins
        .filter((plugin) => pluginIdSet.has(plugin.id) &&
        isProviderPluginEligibleForSetupDiscovery({
            plugin,
            shouldFilterUntrustedWorkspacePlugins,
            normalizedConfig,
            rootConfig: params.config,
        }))
        .map((plugin) => plugin.id)
        .toSorted((left, right) => left.localeCompare(right));
}
function isProviderPluginEligibleForRuntimeOwnerActivation(params) {
    if (!(0, manifest_owner_policy_js_1.passesManifestOwnerBasePolicy)({
        plugin: params.plugin,
        normalizedConfig: params.normalizedConfig,
    })) {
        return false;
    }
    if (params.plugin.origin !== "workspace") {
        return true;
    }
    return (0, manifest_owner_policy_js_1.isActivatedManifestOwner)({
        plugin: params.plugin,
        normalizedConfig: params.normalizedConfig,
        rootConfig: params.rootConfig,
    });
}
function resolveActivatableProviderOwnerPluginIds(params) {
    if (params.pluginIds.length === 0) {
        return [];
    }
    const pluginIdSet = new Set(params.pluginIds);
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    const normalizedConfig = (0, config_state_js_1.normalizePluginsConfig)(params.config?.plugins);
    return registry.plugins
        .filter((plugin) => pluginIdSet.has(plugin.id) &&
        isProviderPluginEligibleForRuntimeOwnerActivation({
            plugin,
            normalizedConfig,
            rootConfig: params.config,
        }))
        .map((plugin) => plugin.id)
        .toSorted((left, right) => left.localeCompare(right));
}
exports.__testing = {
    resolveActivatableProviderOwnerPluginIds,
    resolveEnabledProviderPluginIds,
    resolveDiscoveredProviderPluginIds,
    resolveDiscoverableProviderOwnerPluginIds,
    resolveBundledProviderCompatPluginIds,
    withBundledProviderVitestCompat,
};
function resolveManifestRegistry(params) {
    return (params.manifestRegistry ??
        (0, manifest_registry_js_1.loadPluginManifestRegistry)({
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
        }));
}
function stripModelProfileSuffix(value) {
    const trimmed = value.trim();
    const at = trimmed.indexOf("@");
    return at <= 0 ? trimmed : trimmed.slice(0, at).trim();
}
function splitExplicitModelRef(rawModel) {
    const trimmed = rawModel.trim();
    if (!trimmed) {
        return null;
    }
    const slash = trimmed.indexOf("/");
    if (slash === -1) {
        const modelId = stripModelProfileSuffix(trimmed);
        return modelId ? { modelId } : null;
    }
    const provider = (0, provider_id_js_1.normalizeProviderId)(trimmed.slice(0, slash));
    const modelId = stripModelProfileSuffix(trimmed.slice(slash + 1));
    if (!provider || !modelId) {
        return null;
    }
    return { provider, modelId };
}
function resolveModelSupportMatchKind(plugin, modelId) {
    const patterns = plugin.modelSupport?.modelPatterns ?? [];
    for (const patternSource of patterns) {
        try {
            if (new RegExp(patternSource, "u").test(modelId)) {
                return "pattern";
            }
        }
        catch {
            continue;
        }
    }
    const prefixes = plugin.modelSupport?.modelPrefixes ?? [];
    for (const prefix of prefixes) {
        if (modelId.startsWith(prefix)) {
            return "prefix";
        }
    }
    return undefined;
}
function dedupeSortedPluginIds(values) {
    return [...new Set(values)].toSorted((left, right) => left.localeCompare(right));
}
function resolvePreferredManifestPluginIds(registry, matchedPluginIds) {
    if (matchedPluginIds.length === 0) {
        return undefined;
    }
    const uniquePluginIds = dedupeSortedPluginIds(matchedPluginIds);
    if (uniquePluginIds.length <= 1) {
        return uniquePluginIds;
    }
    const nonBundledPluginIds = uniquePluginIds.filter((pluginId) => {
        const plugin = registry.plugins.find((entry) => entry.id === pluginId);
        return plugin?.origin !== "bundled";
    });
    if (nonBundledPluginIds.length === 1) {
        return nonBundledPluginIds;
    }
    if (nonBundledPluginIds.length > 1) {
        return undefined;
    }
    return undefined;
}
function resolveOwningPluginIdsForProvider(params) {
    const normalizedProvider = (0, provider_id_js_1.normalizeProviderId)(params.provider);
    if (!normalizedProvider) {
        return undefined;
    }
    const registry = resolveManifestRegistry(params);
    const pluginIds = registry.plugins
        .filter((plugin) => plugin.providers.some((providerId) => (0, provider_id_js_1.normalizeProviderId)(providerId) === normalizedProvider) ||
        plugin.cliBackends.some((backendId) => (0, provider_id_js_1.normalizeProviderId)(backendId) === normalizedProvider))
        .map((plugin) => plugin.id);
    return pluginIds.length > 0 ? pluginIds : undefined;
}
function resolveOwningPluginIdsForModelRef(params) {
    const parsed = splitExplicitModelRef(params.model);
    if (!parsed) {
        return undefined;
    }
    if (parsed.provider) {
        return resolveOwningPluginIdsForProvider({
            provider: parsed.provider,
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
            manifestRegistry: params.manifestRegistry,
        });
    }
    const registry = resolveManifestRegistry(params);
    const matchedByPattern = registry.plugins
        .filter((plugin) => resolveModelSupportMatchKind(plugin, parsed.modelId) === "pattern")
        .map((plugin) => plugin.id);
    const preferredPatternPluginIds = resolvePreferredManifestPluginIds(registry, matchedByPattern);
    if (preferredPatternPluginIds) {
        return preferredPatternPluginIds;
    }
    const matchedByPrefix = registry.plugins
        .filter((plugin) => resolveModelSupportMatchKind(plugin, parsed.modelId) === "prefix")
        .map((plugin) => plugin.id);
    return resolvePreferredManifestPluginIds(registry, matchedByPrefix);
}
function resolveOwningPluginIdsForModelRefs(params) {
    const registry = resolveManifestRegistry(params);
    return dedupeSortedPluginIds(params.models.flatMap((model) => resolveOwningPluginIdsForModelRef({
        model,
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        manifestRegistry: registry,
    }) ?? []));
}
function resolveNonBundledProviderPluginIds(params) {
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    const normalizedConfig = (0, config_state_js_1.normalizePluginsConfig)(params.config?.plugins);
    return registry.plugins
        .filter((plugin) => plugin.origin !== "bundled" &&
        plugin.providers.length > 0 &&
        (0, config_state_js_1.resolveEffectivePluginActivationState)({
            id: plugin.id,
            origin: plugin.origin,
            config: normalizedConfig,
            rootConfig: params.config,
        }).activated)
        .map((plugin) => plugin.id)
        .toSorted((left, right) => left.localeCompare(right));
}
function resolveCatalogHookProviderPluginIds(params) {
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    const normalizedConfig = (0, config_state_js_1.normalizePluginsConfig)(params.config?.plugins);
    const enabledProviderPluginIds = registry.plugins
        .filter((plugin) => plugin.providers.length > 0 &&
        (0, config_state_js_1.resolveEffectivePluginActivationState)({
            id: plugin.id,
            origin: plugin.origin,
            config: normalizedConfig,
            rootConfig: params.config,
            enabledByDefault: plugin.enabledByDefault,
        }).activated)
        .map((plugin) => plugin.id);
    const bundledCompatPluginIds = resolveBundledProviderCompatPluginIds(params);
    return [...new Set([...enabledProviderPluginIds, ...bundledCompatPluginIds])].toSorted((left, right) => left.localeCompare(right));
}
