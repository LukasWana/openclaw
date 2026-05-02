"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectBundledChannelConfigs = collectBundledChannelConfigs;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const config_schema_js_1 = require("../channels/plugins/config-schema.js");
const bundled_plugin_scan_js_1 = require("./bundled-plugin-scan.js");
const jiti_loader_cache_js_1 = require("./jiti-loader-cache.js");
const public_surface_runtime_js_1 = require("./public-surface-runtime.js");
const SOURCE_CONFIG_SCHEMA_CANDIDATES = [
    node_path_1.default.join("src", "config-schema.ts"),
    node_path_1.default.join("src", "config-schema.js"),
    node_path_1.default.join("src", "config-schema.mts"),
    node_path_1.default.join("src", "config-schema.mjs"),
    node_path_1.default.join("src", "config-schema.cts"),
    node_path_1.default.join("src", "config-schema.cjs"),
];
const PUBLIC_CONFIG_SURFACE_BASENAMES = ["channel-config-api", "runtime-api", "api"];
const jitiLoaders = new Map();
function isBuiltChannelConfigSchema(value) {
    if (!value || typeof value !== "object") {
        return false;
    }
    const candidate = value;
    return Boolean(candidate.schema && typeof candidate.schema === "object");
}
function resolveConfigSchemaExport(imported) {
    for (const [name, value] of Object.entries(imported)) {
        if (name.endsWith("ChannelConfigSchema") && isBuiltChannelConfigSchema(value)) {
            return value;
        }
    }
    for (const [name, value] of Object.entries(imported)) {
        if (!name.endsWith("ConfigSchema") || name.endsWith("AccountConfigSchema")) {
            continue;
        }
        if (isBuiltChannelConfigSchema(value)) {
            return value;
        }
        if (value && typeof value === "object") {
            return (0, config_schema_js_1.buildChannelConfigSchema)(value);
        }
    }
    for (const value of Object.values(imported)) {
        if (isBuiltChannelConfigSchema(value)) {
            return value;
        }
    }
    return null;
}
function getJiti(modulePath) {
    return (0, jiti_loader_cache_js_1.getCachedPluginJitiLoader)({
        cache: jitiLoaders,
        modulePath,
        importerUrl: import.meta.url,
        preferBuiltDist: true,
        jitiFilename: import.meta.url,
    });
}
function resolveChannelConfigSchemaModulePath(pluginDir) {
    for (const relativePath of SOURCE_CONFIG_SCHEMA_CANDIDATES) {
        const candidate = node_path_1.default.join(pluginDir, relativePath);
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    for (const basename of PUBLIC_CONFIG_SURFACE_BASENAMES) {
        for (const extension of public_surface_runtime_js_1.PUBLIC_SURFACE_SOURCE_EXTENSIONS) {
            const candidate = node_path_1.default.join(pluginDir, `${basename}${extension}`);
            if (node_fs_1.default.existsSync(candidate)) {
                return candidate;
            }
        }
    }
    return undefined;
}
function loadChannelConfigSurfaceModuleSync(modulePath) {
    try {
        const imported = getJiti(modulePath)(modulePath);
        return resolveConfigSchemaExport(imported);
    }
    catch {
        return null;
    }
}
function resolvePackageChannelMeta(packageManifest, channelId) {
    const channelMeta = packageManifest?.channel;
    return channelMeta?.id?.trim() === channelId ? channelMeta : undefined;
}
function collectBundledChannelConfigs(params) {
    const channelIds = (0, bundled_plugin_scan_js_1.normalizeBundledPluginStringList)(params.manifest.channels);
    const existingChannelConfigs = params.manifest.channelConfigs && Object.keys(params.manifest.channelConfigs).length > 0
        ? { ...params.manifest.channelConfigs }
        : {};
    if (channelIds.length === 0) {
        return Object.keys(existingChannelConfigs).length > 0 ? existingChannelConfigs : undefined;
    }
    const surfaceModulePath = resolveChannelConfigSchemaModulePath(params.pluginDir);
    const surface = surfaceModulePath ? loadChannelConfigSurfaceModuleSync(surfaceModulePath) : null;
    for (const channelId of channelIds) {
        const existing = existingChannelConfigs[channelId];
        const channelMeta = resolvePackageChannelMeta(params.packageManifest, channelId);
        const preferOver = (0, bundled_plugin_scan_js_1.normalizeBundledPluginStringList)(channelMeta?.preferOver);
        const uiHints = surface?.uiHints || existing?.uiHints
            ? {
                ...(surface?.uiHints && Object.keys(surface.uiHints).length > 0 ? surface.uiHints : {}),
                ...(existing?.uiHints && Object.keys(existing.uiHints).length > 0
                    ? existing.uiHints
                    : {}),
            }
            : undefined;
        if (!surface?.schema && !existing?.schema) {
            continue;
        }
        existingChannelConfigs[channelId] = {
            schema: surface?.schema ?? existing?.schema ?? {},
            ...(uiHints && Object.keys(uiHints).length > 0 ? { uiHints } : {}),
            ...((surface?.runtime ?? existing?.runtime)
                ? { runtime: surface?.runtime ?? existing?.runtime }
                : {}),
            ...(((0, bundled_plugin_scan_js_1.trimBundledPluginString)(existing?.label) ?? (0, bundled_plugin_scan_js_1.trimBundledPluginString)(channelMeta?.label))
                ? {
                    label: (0, bundled_plugin_scan_js_1.trimBundledPluginString)(existing?.label) ??
                        (0, bundled_plugin_scan_js_1.trimBundledPluginString)(channelMeta?.label),
                }
                : {}),
            ...(((0, bundled_plugin_scan_js_1.trimBundledPluginString)(existing?.description) ??
                (0, bundled_plugin_scan_js_1.trimBundledPluginString)(channelMeta?.blurb))
                ? {
                    description: (0, bundled_plugin_scan_js_1.trimBundledPluginString)(existing?.description) ??
                        (0, bundled_plugin_scan_js_1.trimBundledPluginString)(channelMeta?.blurb),
                }
                : {}),
            ...(existing?.preferOver?.length
                ? { preferOver: existing.preferOver }
                : preferOver.length > 0
                    ? { preferOver }
                    : {}),
        };
    }
    return Object.keys(existingChannelConfigs).length > 0 ? existingChannelConfigs : undefined;
}
