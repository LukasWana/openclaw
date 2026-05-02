"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sortPluginProviders = sortPluginProviders;
exports.sortPluginProvidersForAutoDetect = sortPluginProvidersForAutoDetect;
exports.resolveManifestDeclaredWebProviderCandidatePluginIds = resolveManifestDeclaredWebProviderCandidatePluginIds;
exports.resolveBundledWebProviderResolutionConfig = resolveBundledWebProviderResolutionConfig;
exports.buildWebProviderSnapshotCacheKey = buildWebProviderSnapshotCacheKey;
exports.mapRegistryProviders = mapRegistryProviders;
const activation_context_js_1 = require("./activation-context.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
const plugin_scope_js_1 = require("./plugin-scope.js");
function comparePluginProvidersAlphabetically(left, right) {
    return left.id.localeCompare(right.id) || left.pluginId.localeCompare(right.pluginId);
}
function sortPluginProviders(providers) {
    return providers.toSorted(comparePluginProvidersAlphabetically);
}
function sortPluginProvidersForAutoDetect(providers) {
    return providers.toSorted((left, right) => {
        const leftOrder = left.autoDetectOrder ?? Number.MAX_SAFE_INTEGER;
        const rightOrder = right.autoDetectOrder ?? Number.MAX_SAFE_INTEGER;
        if (leftOrder !== rightOrder) {
            return leftOrder - rightOrder;
        }
        return comparePluginProvidersAlphabetically(left, right);
    });
}
function pluginManifestDeclaresProviderConfig(record, configKey, contract) {
    if ((record.contracts?.[contract]?.length ?? 0) > 0) {
        return true;
    }
    const configUiHintKeys = Object.keys(record.configUiHints ?? {});
    if (configUiHintKeys.some((key) => key === configKey || key.startsWith(`${configKey}.`))) {
        return true;
    }
    const properties = record.configSchema?.properties;
    return typeof properties === "object" && properties !== null && configKey in properties;
}
function resolveManifestDeclaredWebProviderCandidatePluginIds(params) {
    const scopedPluginIds = (0, plugin_scope_js_1.normalizePluginIdScope)(params.onlyPluginIds);
    const onlyPluginIdSet = (0, plugin_scope_js_1.createPluginIdScopeSet)(scopedPluginIds);
    const ids = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    })
        .plugins.filter((plugin) => (!params.origin || plugin.origin === params.origin) &&
        (!onlyPluginIdSet || onlyPluginIdSet.has(plugin.id)) &&
        pluginManifestDeclaresProviderConfig(plugin, params.configKey, params.contract))
        .map((plugin) => plugin.id)
        .toSorted((left, right) => left.localeCompare(right));
    if (ids.length > 0) {
        return ids;
    }
    return scopedPluginIds?.length === 0 ? [] : undefined;
}
function resolveBundledWebProviderCompatPluginIds(params) {
    return (0, manifest_registry_js_1.resolveManifestContractPluginIds)({
        contract: params.contract,
        origin: "bundled",
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
}
function resolveBundledWebProviderResolutionConfig(params) {
    const activation = (0, activation_context_js_1.resolveBundledPluginCompatibleLoadValues)({
        rawConfig: params.config,
        env: params.env,
        workspaceDir: params.workspaceDir,
        applyAutoEnable: true,
        compatMode: {
            allowlist: params.bundledAllowlistCompat,
            enablement: "always",
            vitest: true,
        },
        resolveCompatPluginIds: (compatParams) => resolveBundledWebProviderCompatPluginIds({
            contract: params.contract,
            ...compatParams,
        }),
    });
    return {
        config: activation.config,
        activationSourceConfig: activation.activationSourceConfig,
        autoEnabledReasons: activation.autoEnabledReasons,
    };
}
function buildWebProviderSnapshotCacheKey(params) {
    const envKey = typeof params.envKey === "string"
        ? params.envKey
        : Object.entries(params.envKey).toSorted(([left], [right]) => left.localeCompare(right));
    const onlyPluginIds = (0, plugin_scope_js_1.normalizePluginIdScope)(params.onlyPluginIds);
    return JSON.stringify({
        workspaceDir: params.workspaceDir ?? "",
        bundledAllowlistCompat: params.bundledAllowlistCompat === true,
        origin: params.origin ?? "",
        onlyPluginIds: (0, plugin_scope_js_1.serializePluginIdScope)(onlyPluginIds),
        env: envKey,
    });
}
function mapRegistryProviders(params) {
    const onlyPluginIdSet = (0, plugin_scope_js_1.createPluginIdScopeSet)((0, plugin_scope_js_1.normalizePluginIdScope)(params.onlyPluginIds));
    return params.sortProviders(params.entries
        .filter((entry) => !onlyPluginIdSet || onlyPluginIdSet.has(entry.pluginId))
        .map((entry) => ({
        ...entry.provider,
        pluginId: entry.pluginId,
    })));
}
