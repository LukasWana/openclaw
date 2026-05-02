"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadBundledPluginPublicArtifactModuleSync = loadBundledPluginPublicArtifactModuleSync;
exports.resolveBundledPluginPublicArtifactPath = resolveBundledPluginPublicArtifactPath;
exports.resetBundledPluginPublicArtifactLoaderForTest = resetBundledPluginPublicArtifactLoaderForTest;
const node_fs_1 = __importDefault(require("node:fs"));
const node_module_1 = require("node:module");
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const bundled_dir_js_1 = require("./bundled-dir.js");
const jiti_loader_cache_js_1 = require("./jiti-loader-cache.js");
const public_surface_runtime_js_1 = require("./public-surface-runtime.js");
const sdk_alias_js_1 = require("./sdk-alias.js");
const OPENCLAW_PACKAGE_ROOT = (0, sdk_alias_js_1.resolveLoaderPackageRoot)({
    modulePath: (0, node_url_1.fileURLToPath)(import.meta.url),
    moduleUrl: import.meta.url,
}) ?? (0, node_url_1.fileURLToPath)(new URL("../..", import.meta.url));
const loadedPublicSurfaceModules = new Map();
const sourceArtifactRequire = (0, node_module_1.createRequire)(import.meta.url);
const publicSurfaceLocations = new Map();
const jitiLoaders = new Map();
const sharedBundledPublicSurfaceJitiLoaders = new Map();
function isSourceArtifactPath(modulePath) {
    switch (node_path_1.default.extname(modulePath).toLowerCase()) {
        case ".ts":
        case ".tsx":
        case ".mts":
        case ".cts":
        case ".mtsx":
        case ".ctsx":
            return true;
        default:
            return false;
    }
}
function canUseSourceArtifactRequire(params) {
    return (!params.tryNative &&
        isSourceArtifactPath(params.modulePath) &&
        typeof sourceArtifactRequire.extensions?.[".ts"] === "function");
}
function createResolutionKey(params) {
    const bundledPluginsDir = (0, bundled_dir_js_1.resolveBundledPluginsDir)();
    return `${params.dirName}::${params.artifactBasename}::${bundledPluginsDir ? node_path_1.default.resolve(bundledPluginsDir) : "<default>"}`;
}
function resolvePublicSurfaceLocationUncached(params) {
    const bundledPluginsDir = (0, bundled_dir_js_1.resolveBundledPluginsDir)();
    const modulePath = (0, public_surface_runtime_js_1.resolveBundledPluginPublicSurfacePath)({
        rootDir: OPENCLAW_PACKAGE_ROOT,
        ...(bundledPluginsDir ? { bundledPluginsDir } : {}),
        dirName: params.dirName,
        artifactBasename: params.artifactBasename,
    });
    if (!modulePath) {
        return null;
    }
    return {
        modulePath,
        boundaryRoot: bundledPluginsDir && modulePath.startsWith(node_path_1.default.resolve(bundledPluginsDir) + node_path_1.default.sep)
            ? node_path_1.default.resolve(bundledPluginsDir)
            : OPENCLAW_PACKAGE_ROOT,
    };
}
function resolvePublicSurfaceLocation(params) {
    const key = createResolutionKey(params);
    if (publicSurfaceLocations.has(key)) {
        return publicSurfaceLocations.get(key) ?? null;
    }
    const resolved = resolvePublicSurfaceLocationUncached(params);
    publicSurfaceLocations.set(key, resolved);
    return resolved;
}
function getJiti(modulePath) {
    const tryNative = (0, sdk_alias_js_1.resolvePluginLoaderJitiTryNative)(modulePath, { preferBuiltDist: true });
    const sharedLoader = getSharedBundledPublicSurfaceJiti(modulePath, tryNative);
    if (sharedLoader) {
        return sharedLoader;
    }
    const loader = (0, jiti_loader_cache_js_1.getCachedPluginJitiLoader)({
        cache: jitiLoaders,
        modulePath,
        importerUrl: import.meta.url,
        preferBuiltDist: true,
        jitiFilename: import.meta.url,
    });
    return loader;
}
function loadPublicSurfaceModule(modulePath) {
    const tryNative = (0, sdk_alias_js_1.resolvePluginLoaderJitiTryNative)(modulePath, { preferBuiltDist: true });
    if (canUseSourceArtifactRequire({ modulePath, tryNative })) {
        return sourceArtifactRequire(modulePath);
    }
    return getJiti(modulePath)(modulePath);
}
function getSharedBundledPublicSurfaceJiti(modulePath, tryNative) {
    const bundledPluginsDir = (0, bundled_dir_js_1.resolveBundledPluginsDir)();
    if (!(0, sdk_alias_js_1.isBundledPluginExtensionPath)({
        modulePath,
        openClawPackageRoot: OPENCLAW_PACKAGE_ROOT,
        ...(bundledPluginsDir ? { bundledPluginsDir } : {}),
    })) {
        return null;
    }
    const cacheKey = tryNative ? "bundled:native" : "bundled:source";
    const aliasMap = (0, sdk_alias_js_1.buildPluginLoaderAliasMap)(modulePath, process.argv[1], import.meta.url);
    return (0, jiti_loader_cache_js_1.getCachedPluginJitiLoader)({
        cache: sharedBundledPublicSurfaceJitiLoaders,
        modulePath,
        importerUrl: import.meta.url,
        jitiFilename: import.meta.url,
        cacheScopeKey: cacheKey,
        aliasMap,
        tryNative,
    });
}
function loadBundledPluginPublicArtifactModuleSync(params) {
    const location = resolvePublicSurfaceLocation(params);
    if (!location) {
        throw new Error(`Unable to resolve bundled plugin public surface ${params.dirName}/${params.artifactBasename}`);
    }
    const cached = loadedPublicSurfaceModules.get(location.modulePath);
    if (cached) {
        return cached;
    }
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath: location.modulePath,
        rootPath: location.boundaryRoot,
        boundaryLabel: location.boundaryRoot === OPENCLAW_PACKAGE_ROOT
            ? "OpenClaw package root"
            : "bundled plugin directory",
        rejectHardlinks: false,
    });
    if (!opened.ok) {
        throw new Error(`Unable to open bundled plugin public surface ${params.dirName}/${params.artifactBasename}`, { cause: opened.error });
    }
    node_fs_1.default.closeSync(opened.fd);
    const sentinel = {};
    loadedPublicSurfaceModules.set(location.modulePath, sentinel);
    try {
        const loaded = loadPublicSurfaceModule(location.modulePath);
        Object.assign(sentinel, loaded);
        return sentinel;
    }
    catch (error) {
        loadedPublicSurfaceModules.delete(location.modulePath);
        throw error;
    }
}
function resolveBundledPluginPublicArtifactPath(params) {
    return resolvePublicSurfaceLocation(params)?.modulePath ?? null;
}
function resetBundledPluginPublicArtifactLoaderForTest() {
    loadedPublicSurfaceModules.clear();
    publicSurfaceLocations.clear();
    jitiLoaders.clear();
    sharedBundledPublicSurfaceJitiLoaders.clear();
}
