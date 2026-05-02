"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listBundledChannelIdsForPackageState = listBundledChannelIdsForPackageState;
exports.hasBundledChannelPackageState = hasBundledChannelPackageState;
const errors_js_1 = require("../../infra/errors.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const channel_catalog_registry_js_1 = require("../../plugins/channel-catalog-registry.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const module_loader_js_1 = require("./module-loader.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("channels");
const registryCache = new Map();
function resolveChannelPackageStateMetadata(entry, metadataKey) {
    const metadata = entry.channel[metadataKey];
    if (!metadata || typeof metadata !== "object") {
        return null;
    }
    const specifier = (0, string_coerce_js_1.normalizeOptionalString)(metadata.specifier) ?? "";
    const exportName = (0, string_coerce_js_1.normalizeOptionalString)(metadata.exportName) ?? "";
    if (!specifier || !exportName) {
        return null;
    }
    return { specifier, exportName };
}
function getChannelPackageStateRegistry(metadataKey) {
    const cached = registryCache.get(metadataKey);
    if (cached) {
        return cached;
    }
    const catalog = (0, channel_catalog_registry_js_1.listChannelCatalogEntries)({ origin: "bundled" }).filter((entry) => Boolean(resolveChannelPackageStateMetadata(entry, metadataKey)));
    const registry = {
        catalog,
        entriesById: new Map(catalog.map((entry) => [entry.pluginId, entry])),
        checkerCache: new Map(),
    };
    registryCache.set(metadataKey, registry);
    return registry;
}
function resolveChannelPackageStateChecker(params) {
    const registry = getChannelPackageStateRegistry(params.metadataKey);
    const cached = registry.checkerCache.get(params.entry.pluginId);
    if (cached !== undefined) {
        return cached;
    }
    const metadata = resolveChannelPackageStateMetadata(params.entry, params.metadataKey);
    if (!metadata) {
        registry.checkerCache.set(params.entry.pluginId, null);
        return null;
    }
    try {
        const moduleExport = (0, module_loader_js_1.loadChannelPluginModule)({
            modulePath: (0, module_loader_js_1.resolveExistingPluginModulePath)(params.entry.rootDir, metadata.specifier),
            rootDir: params.entry.rootDir,
            shouldTryNativeRequire: module_loader_js_1.isJavaScriptModulePath,
        });
        const checker = moduleExport[metadata.exportName];
        if (typeof checker !== "function") {
            throw new Error(`missing ${params.metadataKey} export ${metadata.exportName}`);
        }
        registry.checkerCache.set(params.entry.pluginId, checker);
        return checker;
    }
    catch (error) {
        const detail = (0, errors_js_1.formatErrorMessage)(error);
        log.warn(`[channels] failed to load ${params.metadataKey} checker for ${params.entry.pluginId}: ${detail}`);
        registry.checkerCache.set(params.entry.pluginId, null);
        return null;
    }
}
function listBundledChannelIdsForPackageState(metadataKey) {
    return getChannelPackageStateRegistry(metadataKey).catalog.map((entry) => entry.pluginId);
}
function hasBundledChannelPackageState(params) {
    const registry = getChannelPackageStateRegistry(params.metadataKey);
    const entry = registry.entriesById.get(params.channelId);
    if (!entry) {
        return false;
    }
    const checker = resolveChannelPackageStateChecker({
        entry,
        metadataKey: params.metadataKey,
    });
    return checker ? checker({ cfg: params.cfg, env: params.env }) : false;
}
