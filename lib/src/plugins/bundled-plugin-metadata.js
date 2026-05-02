"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearBundledPluginMetadataCache = clearBundledPluginMetadataCache;
exports.listBundledPluginMetadata = listBundledPluginMetadata;
exports.findBundledPluginMetadataById = findBundledPluginMetadataById;
exports.resolveBundledPluginWorkspaceSourcePath = resolveBundledPluginWorkspaceSourcePath;
exports.resolveBundledPluginGeneratedPath = resolveBundledPluginGeneratedPath;
exports.resolveBundledPluginRepoEntryPath = resolveBundledPluginRepoEntryPath;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const bundled_channel_config_metadata_js_1 = require("./bundled-channel-config-metadata.js");
const bundled_plugin_scan_js_1 = require("./bundled-plugin-scan.js");
const manifest_js_1 = require("./manifest.js");
const sdk_alias_js_1 = require("./sdk-alias.js");
const OPENCLAW_PACKAGE_ROOT = (0, sdk_alias_js_1.resolveLoaderPackageRoot)({
    modulePath: (0, node_url_1.fileURLToPath)(import.meta.url),
    moduleUrl: import.meta.url,
}) ?? (0, node_url_1.fileURLToPath)(new URL("../..", import.meta.url));
const CURRENT_MODULE_PATH = (0, node_url_1.fileURLToPath)(import.meta.url);
const RUNNING_FROM_BUILT_ARTIFACT = CURRENT_MODULE_PATH.includes(`${node_path_1.default.sep}dist${node_path_1.default.sep}`) ||
    CURRENT_MODULE_PATH.includes(`${node_path_1.default.sep}dist-runtime${node_path_1.default.sep}`);
const bundledPluginMetadataCache = new Map();
function clearBundledPluginMetadataCache() {
    bundledPluginMetadataCache.clear();
}
function readPackageManifest(pluginDir) {
    const packagePath = node_path_1.default.join(pluginDir, "package.json");
    if (!node_fs_1.default.existsSync(packagePath)) {
        return undefined;
    }
    try {
        return JSON.parse(node_fs_1.default.readFileSync(packagePath, "utf-8"));
    }
    catch {
        return undefined;
    }
}
function resolveBundledPluginMetadataScanDir(packageRoot, scanDir) {
    if (scanDir) {
        return node_path_1.default.resolve(scanDir);
    }
    return (0, bundled_plugin_scan_js_1.resolveBundledPluginScanDir)({
        packageRoot,
        runningFromBuiltArtifact: RUNNING_FROM_BUILT_ARTIFACT,
    });
}
function resolveBundledPluginLookupParams(params) {
    return params.scanDir ? params : { rootDir: params.rootDir };
}
function collectBundledPluginMetadata(packageRoot, includeChannelConfigs, includeSyntheticChannelConfigs, scanDir) {
    const resolvedScanDir = resolveBundledPluginMetadataScanDir(packageRoot, scanDir);
    if (!resolvedScanDir || !node_fs_1.default.existsSync(resolvedScanDir)) {
        return [];
    }
    const entries = [];
    for (const dirName of node_fs_1.default
        .readdirSync(resolvedScanDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .toSorted((left, right) => left.localeCompare(right))) {
        const pluginDir = node_path_1.default.join(resolvedScanDir, dirName);
        const manifestResult = (0, manifest_js_1.loadPluginManifest)(pluginDir, false);
        if (!manifestResult.ok) {
            continue;
        }
        const packageJson = readPackageManifest(pluginDir);
        const packageManifest = (0, manifest_js_1.getPackageManifestMetadata)(packageJson);
        const extensions = (0, bundled_plugin_scan_js_1.normalizeBundledPluginStringList)(packageManifest?.extensions);
        if (extensions.length === 0) {
            continue;
        }
        const sourceEntry = (0, bundled_plugin_scan_js_1.trimBundledPluginString)(extensions[0]);
        const builtEntry = (0, bundled_plugin_scan_js_1.rewriteBundledPluginEntryToBuiltPath)(sourceEntry);
        if (!sourceEntry || !builtEntry) {
            continue;
        }
        const setupSourcePath = (0, bundled_plugin_scan_js_1.trimBundledPluginString)(packageManifest?.setupEntry);
        const setupSource = setupSourcePath && (0, bundled_plugin_scan_js_1.rewriteBundledPluginEntryToBuiltPath)(setupSourcePath)
            ? {
                source: setupSourcePath,
                built: (0, bundled_plugin_scan_js_1.rewriteBundledPluginEntryToBuiltPath)(setupSourcePath),
            }
            : undefined;
        const publicSurfaceArtifacts = (0, bundled_plugin_scan_js_1.collectBundledPluginPublicSurfaceArtifacts)({
            pluginDir,
            sourceEntry,
            ...(setupSourcePath ? { setupEntry: setupSourcePath } : {}),
        });
        const runtimeSidecarArtifacts = (0, bundled_plugin_scan_js_1.collectBundledPluginRuntimeSidecarArtifacts)(publicSurfaceArtifacts);
        const channelConfigs = includeChannelConfigs && includeSyntheticChannelConfigs
            ? (0, bundled_channel_config_metadata_js_1.collectBundledChannelConfigs)({
                pluginDir,
                manifest: manifestResult.manifest,
                packageManifest,
            })
            : manifestResult.manifest.channelConfigs;
        entries.push({
            dirName,
            idHint: (0, bundled_plugin_scan_js_1.deriveBundledPluginIdHint)({
                entryPath: sourceEntry,
                manifestId: manifestResult.manifest.id,
                packageName: (0, bundled_plugin_scan_js_1.trimBundledPluginString)(packageJson?.name),
                hasMultipleExtensions: extensions.length > 1,
            }),
            source: {
                source: sourceEntry,
                built: builtEntry,
            },
            ...(setupSource ? { setupSource } : {}),
            ...(publicSurfaceArtifacts ? { publicSurfaceArtifacts } : {}),
            ...(runtimeSidecarArtifacts ? { runtimeSidecarArtifacts } : {}),
            ...((0, bundled_plugin_scan_js_1.trimBundledPluginString)(packageJson?.name)
                ? { packageName: (0, bundled_plugin_scan_js_1.trimBundledPluginString)(packageJson?.name) }
                : {}),
            ...((0, bundled_plugin_scan_js_1.trimBundledPluginString)(packageJson?.version)
                ? { packageVersion: (0, bundled_plugin_scan_js_1.trimBundledPluginString)(packageJson?.version) }
                : {}),
            ...((0, bundled_plugin_scan_js_1.trimBundledPluginString)(packageJson?.description)
                ? { packageDescription: (0, bundled_plugin_scan_js_1.trimBundledPluginString)(packageJson?.description) }
                : {}),
            ...(packageManifest ? { packageManifest } : {}),
            manifest: {
                ...manifestResult.manifest,
                ...(channelConfigs ? { channelConfigs } : {}),
            },
        });
    }
    return entries;
}
function listBundledPluginMetadata(params) {
    const rootDir = node_path_1.default.resolve(params?.rootDir ?? OPENCLAW_PACKAGE_ROOT);
    const scanDir = params?.scanDir ? node_path_1.default.resolve(params.scanDir) : undefined;
    const includeChannelConfigs = params?.includeChannelConfigs ?? !RUNNING_FROM_BUILT_ARTIFACT;
    const includeSyntheticChannelConfigs = params?.includeSyntheticChannelConfigs ?? includeChannelConfigs;
    const cacheKey = JSON.stringify({
        rootDir,
        scanDir,
        includeChannelConfigs,
        includeSyntheticChannelConfigs,
    });
    const cached = bundledPluginMetadataCache.get(cacheKey);
    if (cached) {
        return cached;
    }
    const entries = Object.freeze(collectBundledPluginMetadata(rootDir, includeChannelConfigs, includeSyntheticChannelConfigs, scanDir));
    bundledPluginMetadataCache.set(cacheKey, entries);
    return entries;
}
function findBundledPluginMetadataById(pluginId, params) {
    return listBundledPluginMetadata(params).find((entry) => entry.manifest.id === pluginId);
}
function resolveBundledPluginWorkspaceSourcePath(params) {
    const metadata = findBundledPluginMetadataById(params.pluginId, resolveBundledPluginLookupParams({
        rootDir: params.rootDir,
        scanDir: params.scanDir,
    }));
    if (!metadata) {
        return null;
    }
    if (params.scanDir) {
        return node_path_1.default.resolve(params.scanDir, metadata.dirName);
    }
    return node_path_1.default.resolve(params.rootDir, "extensions", metadata.dirName);
}
function listBundledPluginEntryBaseDirs(params) {
    const baseDirs = [
        ...(params.scanDir ? [node_path_1.default.resolve(params.scanDir, params.pluginDirName ?? "")] : []),
        node_path_1.default.resolve(params.rootDir, "dist", "extensions", params.pluginDirName ?? ""),
        node_path_1.default.resolve(params.rootDir, "extensions", params.pluginDirName ?? ""),
    ];
    return baseDirs.filter((entry, index, all) => all.indexOf(entry) === index);
}
function resolveBundledPluginGeneratedPath(rootDir, entry, pluginDirName, scanDir) {
    if (!entry) {
        return null;
    }
    const entryOrder = [entry.built, entry.source].filter((candidate) => typeof candidate === "string" && candidate.length > 0);
    const baseDirs = listBundledPluginEntryBaseDirs({
        rootDir,
        pluginDirName,
        ...(scanDir ? { scanDir } : {}),
    });
    for (const baseDir of baseDirs) {
        for (const entryPath of entryOrder) {
            const candidate = node_path_1.default.resolve(baseDir, normalizeRelativePluginEntryPath(entryPath));
            if (node_fs_1.default.existsSync(candidate)) {
                return candidate;
            }
        }
    }
    return null;
}
function normalizeRelativePluginEntryPath(entryPath) {
    return entryPath.replace(/^\.\//u, "");
}
function resolveBundledPluginRepoEntryPath(params) {
    const metadata = findBundledPluginMetadataById(params.pluginId, resolveBundledPluginLookupParams({
        rootDir: params.rootDir,
        scanDir: params.scanDir,
    }));
    if (!metadata) {
        return null;
    }
    const entryOrder = params.preferBuilt
        ? [metadata.source.built, metadata.source.source]
        : [metadata.source.source, metadata.source.built];
    const baseDirs = listBundledPluginEntryBaseDirs({
        rootDir: params.rootDir,
        pluginDirName: metadata.dirName,
        ...(params.scanDir ? { scanDir: params.scanDir } : {}),
    });
    for (const baseDir of baseDirs) {
        for (const entryPath of entryOrder) {
            const candidate = node_path_1.default.resolve(baseDir, normalizeRelativePluginEntryPath(entryPath));
            if (node_fs_1.default.existsSync(candidate)) {
                return candidate;
            }
        }
    }
    return null;
}
