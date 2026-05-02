"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveRegistryPluginModuleLocation = resolveRegistryPluginModuleLocation;
exports.resolveTrackedFacadePluginId = resolveTrackedFacadePluginId;
exports.resolveBundledPluginPublicSurfaceAccess = resolveBundledPluginPublicSurfaceAccess;
exports.evaluateBundledPluginPublicSurfaceAccess = evaluateBundledPluginPublicSurfaceAccess;
exports.throwForBundledPluginPublicSurfaceAccess = throwForBundledPluginPublicSurfaceAccess;
exports.resolveActivatedBundledPluginPublicSurfaceAccessOrThrow = resolveActivatedBundledPluginPublicSurfaceAccessOrThrow;
exports.resetFacadeActivationCheckRuntimeStateForTest = resetFacadeActivationCheckRuntimeStateForTest;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const json5_1 = __importDefault(require("json5"));
const paths_js_1 = require("../config/paths.js");
const plugin_auto_enable_js_1 = require("../config/plugin-auto-enable.js");
const plugin_auto_enable_shared_js_1 = require("../config/plugin-auto-enable.shared.js");
const runtime_snapshot_js_1 = require("../config/runtime-snapshot.js");
const bundled_dir_js_1 = require("../plugins/bundled-dir.js");
const config_state_js_1 = require("../plugins/config-state.js");
const manifest_registry_js_1 = require("../plugins/manifest-registry.js");
const public_surface_runtime_js_1 = require("../plugins/public-surface-runtime.js");
const ALWAYS_ALLOWED_RUNTIME_DIR_NAMES = new Set([
    "image-generation-core",
    "media-understanding-core",
    "speech-core",
]);
const EMPTY_FACADE_BOUNDARY_CONFIG = {};
let cachedBoundaryRawConfig;
let cachedBoundaryResolvedConfigKey;
let cachedBoundaryConfigFileState;
let cachedBoundaryResolvedConfig;
let cachedManifestRegistryByKey = new Map();
const cachedFacadeManifestRecordsByKey = new Map();
const cachedFacadePublicSurfaceAccessByKey = new Map();
function readFacadeBoundaryConfigSafely() {
    try {
        const runtimeSnapshot = (0, runtime_snapshot_js_1.getRuntimeConfigSnapshot)();
        if (runtimeSnapshot) {
            return { rawConfig: runtimeSnapshot };
        }
        const configPath = (0, paths_js_1.resolveConfigPath)();
        if (!node_fs_1.default.existsSync(configPath)) {
            return { rawConfig: EMPTY_FACADE_BOUNDARY_CONFIG, cacheKey: `missing:${configPath}` };
        }
        const stat = node_fs_1.default.statSync(configPath);
        if (cachedBoundaryConfigFileState &&
            cachedBoundaryConfigFileState.configPath === configPath &&
            cachedBoundaryConfigFileState.mtimeMs === stat.mtimeMs &&
            cachedBoundaryConfigFileState.size === stat.size) {
            return {
                rawConfig: cachedBoundaryConfigFileState.rawConfig,
                cacheKey: `file:${configPath}:${stat.mtimeMs}:${stat.size}`,
            };
        }
        const raw = node_fs_1.default.readFileSync(configPath, "utf8");
        const parsed = json5_1.default.parse(raw);
        const rawConfig = parsed && typeof parsed === "object"
            ? parsed
            : EMPTY_FACADE_BOUNDARY_CONFIG;
        cachedBoundaryConfigFileState = {
            configPath,
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            rawConfig,
        };
        return {
            rawConfig,
            cacheKey: `file:${configPath}:${stat.mtimeMs}:${stat.size}`,
        };
    }
    catch {
        return { rawConfig: EMPTY_FACADE_BOUNDARY_CONFIG };
    }
}
function getFacadeBoundaryResolvedConfig() {
    const readResult = readFacadeBoundaryConfigSafely();
    const { rawConfig } = readResult;
    if (cachedBoundaryResolvedConfig &&
        ((readResult.cacheKey && cachedBoundaryResolvedConfigKey === readResult.cacheKey) ||
            (!readResult.cacheKey && cachedBoundaryRawConfig === rawConfig))) {
        return cachedBoundaryResolvedConfig;
    }
    const autoEnabled = (0, plugin_auto_enable_shared_js_1.configMayNeedPluginAutoEnable)(rawConfig, process.env)
        ? (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
            config: rawConfig,
            env: process.env,
        })
        : {
            config: rawConfig,
            autoEnabledReasons: {},
        };
    const config = autoEnabled.config;
    const resolved = {
        rawConfig,
        config,
        normalizedPluginsConfig: (0, config_state_js_1.normalizePluginsConfig)(config?.plugins),
        activationSource: (0, config_state_js_1.createPluginActivationSource)({ config: rawConfig }),
        autoEnabledReasons: autoEnabled.autoEnabledReasons,
    };
    cachedBoundaryRawConfig = rawConfig;
    cachedBoundaryResolvedConfigKey = readResult.cacheKey;
    cachedBoundaryResolvedConfig = resolved;
    return resolved;
}
function getFacadeManifestRegistry(params) {
    const cached = cachedManifestRegistryByKey.get(params.cacheKey);
    if (cached) {
        return cached;
    }
    const loaded = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: getFacadeBoundaryResolvedConfig().config,
        cache: true,
        ...(params.env ? { env: params.env } : {}),
    }).plugins;
    cachedManifestRegistryByKey.set(params.cacheKey, loaded);
    return loaded;
}
function resolveRegistryPluginModuleLocation(params) {
    const registry = getFacadeManifestRegistry({
        cacheKey: params.resolutionKey,
        ...(params.env ? { env: params.env } : {}),
    });
    const tiers = [
        (plugin) => plugin.id === params.dirName,
        (plugin) => node_path_1.default.basename(plugin.rootDir) === params.dirName,
        (plugin) => plugin.channels.includes(params.dirName),
    ];
    const artifactBasename = (0, public_surface_runtime_js_1.normalizeBundledPluginArtifactSubpath)(params.artifactBasename);
    const sourceBaseName = artifactBasename.replace(/\.js$/u, "");
    for (const matchFn of tiers) {
        for (const record of registry.filter(matchFn)) {
            const rootDir = node_path_1.default.resolve(record.rootDir);
            const builtCandidate = node_path_1.default.join(rootDir, artifactBasename);
            if (node_fs_1.default.existsSync(builtCandidate)) {
                return { modulePath: builtCandidate, boundaryRoot: rootDir };
            }
            for (const ext of public_surface_runtime_js_1.PUBLIC_SURFACE_SOURCE_EXTENSIONS) {
                const sourceCandidate = node_path_1.default.join(rootDir, `${sourceBaseName}${ext}`);
                if (node_fs_1.default.existsSync(sourceCandidate)) {
                    return { modulePath: sourceCandidate, boundaryRoot: rootDir };
                }
            }
        }
    }
    return null;
}
function readBundledPluginManifestRecordFromDir(params) {
    const manifestPath = node_path_1.default.join(params.pluginsRoot, params.resolvedDirName, "openclaw.plugin.json");
    if (!node_fs_1.default.existsSync(manifestPath)) {
        return null;
    }
    try {
        const raw = json5_1.default.parse(node_fs_1.default.readFileSync(manifestPath, "utf8"));
        if (typeof raw.id !== "string" || raw.id.trim().length === 0) {
            return null;
        }
        return {
            id: raw.id,
            origin: "bundled",
            enabledByDefault: raw.enabledByDefault === true,
            rootDir: node_path_1.default.join(params.pluginsRoot, params.resolvedDirName),
            channels: Array.isArray(raw.channels)
                ? raw.channels.filter((entry) => typeof entry === "string")
                : [],
        };
    }
    catch {
        return null;
    }
}
function resolveBundledMetadataManifestRecord(params) {
    if (!params.location) {
        return null;
    }
    if (params.location.modulePath.startsWith(`${params.sourceExtensionsRoot}${node_path_1.default.sep}`)) {
        const relativeToExtensions = node_path_1.default.relative(params.sourceExtensionsRoot, params.location.modulePath);
        const resolvedDirName = relativeToExtensions.split(node_path_1.default.sep)[0];
        if (!resolvedDirName) {
            return null;
        }
        return readBundledPluginManifestRecordFromDir({
            pluginsRoot: params.sourceExtensionsRoot,
            resolvedDirName,
        });
    }
    const bundledPluginsDir = (0, bundled_dir_js_1.resolveBundledPluginsDir)(params.env ?? process.env);
    if (!bundledPluginsDir) {
        return null;
    }
    const normalizedBundledPluginsDir = node_path_1.default.resolve(bundledPluginsDir);
    if (!params.location.modulePath.startsWith(`${normalizedBundledPluginsDir}${node_path_1.default.sep}`)) {
        return null;
    }
    const relativeToBundledDir = node_path_1.default.relative(normalizedBundledPluginsDir, params.location.modulePath);
    const resolvedDirName = relativeToBundledDir.split(node_path_1.default.sep)[0];
    if (!resolvedDirName) {
        return null;
    }
    return readBundledPluginManifestRecordFromDir({
        pluginsRoot: normalizedBundledPluginsDir,
        resolvedDirName,
    });
}
function resolveBundledPluginManifestRecord(params) {
    if (cachedFacadeManifestRecordsByKey.has(params.resolutionKey)) {
        return cachedFacadeManifestRecordsByKey.get(params.resolutionKey) ?? null;
    }
    const metadataRecord = resolveBundledMetadataManifestRecord(params);
    if (metadataRecord) {
        cachedFacadeManifestRecordsByKey.set(params.resolutionKey, metadataRecord);
        return metadataRecord;
    }
    const registry = getFacadeManifestRegistry({
        cacheKey: params.resolutionKey,
        ...(params.env ? { env: params.env } : {}),
    });
    const resolved = (params.location
        ? registry.find((plugin) => {
            const normalizedRootDir = node_path_1.default.resolve(plugin.rootDir);
            const normalizedModulePath = node_path_1.default.resolve(params.location.modulePath);
            return (normalizedModulePath === normalizedRootDir ||
                normalizedModulePath.startsWith(`${normalizedRootDir}${node_path_1.default.sep}`));
        })
        : null) ??
        registry.find((plugin) => plugin.id === params.dirName) ??
        registry.find((plugin) => node_path_1.default.basename(plugin.rootDir) === params.dirName) ??
        registry.find((plugin) => plugin.channels.includes(params.dirName)) ??
        null;
    cachedFacadeManifestRecordsByKey.set(params.resolutionKey, resolved);
    return resolved;
}
function resolveTrackedFacadePluginId(params) {
    return resolveBundledPluginManifestRecord(params)?.id ?? params.dirName;
}
function resolveBundledPluginPublicSurfaceAccess(params) {
    const cached = cachedFacadePublicSurfaceAccessByKey.get(params.resolutionKey);
    if (cached) {
        return cached;
    }
    if (params.artifactBasename === "runtime-api.js" &&
        ALWAYS_ALLOWED_RUNTIME_DIR_NAMES.has(params.dirName)) {
        const resolved = {
            allowed: true,
            pluginId: params.dirName,
        };
        cachedFacadePublicSurfaceAccessByKey.set(params.resolutionKey, resolved);
        return resolved;
    }
    const manifestRecord = resolveBundledPluginManifestRecord(params);
    if (!manifestRecord) {
        const resolved = {
            allowed: false,
            reason: `no bundled plugin manifest found for ${params.dirName}`,
        };
        cachedFacadePublicSurfaceAccessByKey.set(params.resolutionKey, resolved);
        return resolved;
    }
    const { config, normalizedPluginsConfig, activationSource, autoEnabledReasons } = getFacadeBoundaryResolvedConfig();
    const resolved = evaluateBundledPluginPublicSurfaceAccess({
        params,
        manifestRecord,
        config,
        normalizedPluginsConfig,
        activationSource,
        autoEnabledReasons,
    });
    cachedFacadePublicSurfaceAccessByKey.set(params.resolutionKey, resolved);
    return resolved;
}
function evaluateBundledPluginPublicSurfaceAccess(params) {
    const activationState = (0, config_state_js_1.resolveEffectivePluginActivationState)({
        id: params.manifestRecord.id,
        origin: params.manifestRecord.origin,
        config: params.normalizedPluginsConfig,
        rootConfig: params.config,
        enabledByDefault: params.manifestRecord.enabledByDefault,
        activationSource: params.activationSource,
        autoEnabledReason: params.autoEnabledReasons[params.manifestRecord.id]?.[0],
    });
    if (activationState.enabled) {
        return {
            allowed: true,
            pluginId: params.manifestRecord.id,
        };
    }
    return {
        allowed: false,
        pluginId: params.manifestRecord.id,
        reason: activationState.reason ?? "plugin runtime is not activated",
    };
}
function throwForBundledPluginPublicSurfaceAccess(params) {
    const pluginLabel = params.access.pluginId ?? params.request.dirName;
    throw new Error(`Bundled plugin public surface access blocked for "${pluginLabel}" via ${params.request.dirName}/${params.request.artifactBasename}: ${params.access.reason ?? "plugin runtime is not activated"}`);
}
function resolveActivatedBundledPluginPublicSurfaceAccessOrThrow(params) {
    const access = resolveBundledPluginPublicSurfaceAccess(params);
    if (!access.allowed) {
        throwForBundledPluginPublicSurfaceAccess({
            access,
            request: params,
        });
    }
    return access;
}
function resetFacadeActivationCheckRuntimeStateForTest() {
    cachedManifestRegistryByKey.clear();
    cachedBoundaryRawConfig = undefined;
    cachedBoundaryResolvedConfigKey = undefined;
    cachedBoundaryConfigFileState = undefined;
    cachedBoundaryResolvedConfig = undefined;
    cachedFacadeManifestRecordsByKey.clear();
    cachedFacadePublicSurfaceAccessByKey.clear();
}
