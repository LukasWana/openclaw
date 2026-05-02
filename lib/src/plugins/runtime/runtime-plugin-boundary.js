"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readPluginBoundaryConfigSafely = readPluginBoundaryConfigSafely;
exports.resolvePluginRuntimeRecord = resolvePluginRuntimeRecord;
exports.resolvePluginRuntimeRecordByEntryBaseNames = resolvePluginRuntimeRecordByEntryBaseNames;
exports.resolvePluginRuntimeModulePath = resolvePluginRuntimeModulePath;
exports.getPluginBoundaryJiti = getPluginBoundaryJiti;
exports.loadPluginBoundaryModuleWithJiti = loadPluginBoundaryModuleWithJiti;
exports.createCachedPluginBoundaryModuleLoader = createCachedPluginBoundaryModuleLoader;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const config_js_1 = require("../../config/config.js");
const jiti_loader_cache_js_1 = require("../jiti-loader-cache.js");
const manifest_registry_js_1 = require("../manifest-registry.js");
const sdk_alias_js_1 = require("../sdk-alias.js");
function readPluginBoundaryConfigSafely() {
    try {
        return (0, config_js_1.loadConfig)();
    }
    catch {
        return {};
    }
}
function resolvePluginRuntimeRecord(pluginId, onMissing) {
    const manifestRegistry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: readPluginBoundaryConfigSafely(),
        cache: true,
    });
    const record = manifestRegistry.plugins.find((plugin) => plugin.id === pluginId);
    if (!record?.source) {
        if (onMissing) {
            onMissing();
        }
        return null;
    }
    return {
        ...(record.origin ? { origin: record.origin } : {}),
        rootDir: record.rootDir,
        source: record.source,
    };
}
function resolvePluginRuntimeRecordByEntryBaseNames(entryBaseNames, onMissing) {
    const manifestRegistry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: readPluginBoundaryConfigSafely(),
        cache: true,
    });
    const matches = manifestRegistry.plugins.filter((plugin) => {
        if (!plugin?.source) {
            return false;
        }
        const record = {
            rootDir: plugin.rootDir,
            source: plugin.source,
        };
        return entryBaseNames.every((entryBaseName) => resolvePluginRuntimeModulePath(record, entryBaseName) !== null);
    });
    if (matches.length === 0) {
        if (onMissing) {
            onMissing();
        }
        return null;
    }
    if (matches.length > 1) {
        const pluginIds = matches.map((plugin) => plugin.id).join(", ");
        throw new Error(`plugin runtime boundary is ambiguous for entries [${entryBaseNames.join(", ")}]: ${pluginIds}`);
    }
    const record = matches[0];
    return {
        ...(record.origin ? { origin: record.origin } : {}),
        rootDir: record.rootDir,
        source: record.source,
    };
}
function resolvePluginRuntimeModulePath(record, entryBaseName, onMissing) {
    const candidates = [
        node_path_1.default.join(node_path_1.default.dirname(record.source), `${entryBaseName}.js`),
        node_path_1.default.join(node_path_1.default.dirname(record.source), `${entryBaseName}.ts`),
        ...(record.rootDir
            ? [
                node_path_1.default.join(record.rootDir, `${entryBaseName}.js`),
                node_path_1.default.join(record.rootDir, `${entryBaseName}.ts`),
            ]
            : []),
    ];
    for (const candidate of candidates) {
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    if (onMissing) {
        onMissing();
    }
    return null;
}
function getPluginBoundaryJiti(modulePath, loaders) {
    const tryNative = (0, sdk_alias_js_1.shouldPreferNativeJiti)(modulePath);
    const aliasMap = (0, sdk_alias_js_1.buildPluginLoaderAliasMap)(modulePath);
    return (0, jiti_loader_cache_js_1.getCachedPluginJitiLoader)({
        cache: loaders,
        modulePath,
        importerUrl: import.meta.url,
        jitiFilename: import.meta.url,
        aliasMap,
        tryNative,
    });
}
function loadPluginBoundaryModuleWithJiti(modulePath, loaders) {
    return getPluginBoundaryJiti(modulePath, loaders)(modulePath);
}
function createCachedPluginBoundaryModuleLoader(params) {
    let cachedModulePath = null;
    let cachedModule = null;
    const loaders = new Map();
    return () => {
        const missingLabel = params.missingLabel ?? `${params.pluginId} plugin runtime`;
        const record = resolvePluginRuntimeRecord(params.pluginId, params.required
            ? () => {
                throw new Error(`${missingLabel} is unavailable: missing plugin '${params.pluginId}'`);
            }
            : undefined);
        if (!record) {
            return null;
        }
        const modulePath = resolvePluginRuntimeModulePath(record, params.entryBaseName, params.required
            ? () => {
                throw new Error(`${missingLabel} is unavailable: missing ${params.entryBaseName} for plugin '${params.pluginId}'`);
            }
            : undefined);
        if (!modulePath) {
            return null;
        }
        if (cachedModule && cachedModulePath === modulePath) {
            return cachedModule;
        }
        const loaded = loadPluginBoundaryModuleWithJiti(modulePath, loaders);
        cachedModulePath = modulePath;
        cachedModule = loaded;
        return loaded;
    };
}
