"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePluginDiscoveryProvidersRuntime = resolvePluginDiscoveryProvidersRuntime;
const manifest_registry_js_1 = require("./manifest-registry.js");
const providers_js_1 = require("./providers.js");
const providers_runtime_js_1 = require("./providers.runtime.js");
const source_loader_js_1 = require("./source-loader.js");
function normalizeDiscoveryModule(value) {
    const resolved = value && typeof value === "object" && "default" in value && value.default !== undefined
        ? value.default
        : value;
    if (Array.isArray(resolved)) {
        return resolved;
    }
    if (resolved && typeof resolved === "object" && "id" in resolved) {
        return [resolved];
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
        const record = value;
        if (Array.isArray(record.providers)) {
            return record.providers;
        }
        if (record.provider) {
            return [record.provider];
        }
    }
    return [];
}
function resolveProviderDiscoveryEntryPlugins(params) {
    const pluginIds = (0, providers_js_1.resolveDiscoveredProviderPluginIds)(params);
    const pluginIdSet = new Set(pluginIds);
    const records = (0, manifest_registry_js_1.loadPluginManifestRegistry)(params).plugins.filter((plugin) => plugin.providerDiscoverySource && pluginIdSet.has(plugin.id));
    if (records.length === 0) {
        return [];
    }
    const loadSource = (0, source_loader_js_1.createPluginSourceLoader)();
    const providers = [];
    for (const manifest of records) {
        try {
            const moduleExport = loadSource(manifest.providerDiscoverySource);
            providers.push(...normalizeDiscoveryModule(moduleExport).map((provider) => ({
                ...provider,
                pluginId: manifest.id,
            })));
        }
        catch {
            // Discovery fast path is optional. Fall back to the full plugin loader
            // below so existing plugin diagnostics/load behavior remains canonical.
            return [];
        }
    }
    return providers;
}
function resolvePluginDiscoveryProvidersRuntime(params) {
    const entryProviders = resolveProviderDiscoveryEntryPlugins(params);
    if (entryProviders.length > 0) {
        return entryProviders;
    }
    return (0, providers_runtime_js_1.resolvePluginProviders)({
        ...params,
        bundledProviderAllowlistCompat: true,
    });
}
