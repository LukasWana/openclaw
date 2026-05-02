"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.listImportedBundledPluginFacadeIds = exports.createLazyFacadeObjectValue = exports.createLazyFacadeArrayValue = void 0;
exports.loadBundledPluginPublicSurfaceModuleSync = loadBundledPluginPublicSurfaceModuleSync;
exports.canLoadActivatedBundledPluginPublicSurface = canLoadActivatedBundledPluginPublicSurface;
exports.loadActivatedBundledPluginPublicSurfaceModuleSync = loadActivatedBundledPluginPublicSurfaceModuleSync;
exports.tryLoadActivatedBundledPluginPublicSurfaceModuleSync = tryLoadActivatedBundledPluginPublicSurfaceModuleSync;
exports.resetFacadeRuntimeStateForTest = resetFacadeRuntimeStateForTest;
const node_fs_1 = __importDefault(require("node:fs"));
const node_module_1 = require("node:module");
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const bundled_dir_js_1 = require("../plugins/bundled-dir.js");
const jiti_loader_cache_js_1 = require("../plugins/jiti-loader-cache.js");
const public_surface_runtime_js_1 = require("../plugins/public-surface-runtime.js");
const sdk_alias_js_1 = require("../plugins/sdk-alias.js");
const facade_loader_js_1 = require("./facade-loader.js");
var facade_loader_js_2 = require("./facade-loader.js");
Object.defineProperty(exports, "createLazyFacadeArrayValue", { enumerable: true, get: function () { return facade_loader_js_2.createLazyFacadeArrayValue; } });
Object.defineProperty(exports, "createLazyFacadeObjectValue", { enumerable: true, get: function () { return facade_loader_js_2.createLazyFacadeObjectValue; } });
Object.defineProperty(exports, "listImportedBundledPluginFacadeIds", { enumerable: true, get: function () { return facade_loader_js_2.listImportedBundledPluginFacadeIds; } });
const OPENCLAW_PACKAGE_ROOT = (0, sdk_alias_js_1.resolveLoaderPackageRoot)({
    modulePath: (0, node_url_1.fileURLToPath)(import.meta.url),
    moduleUrl: import.meta.url,
}) ?? (0, node_url_1.fileURLToPath)(new URL("../..", import.meta.url));
const CURRENT_MODULE_PATH = (0, node_url_1.fileURLToPath)(import.meta.url);
const OPENCLAW_SOURCE_EXTENSIONS_ROOT = node_path_1.default.resolve(OPENCLAW_PACKAGE_ROOT, "extensions");
const cachedFacadeModuleLocationsByKey = new Map();
function createFacadeResolutionKey(params) {
    const bundledPluginsDir = (0, bundled_dir_js_1.resolveBundledPluginsDir)(params.env ?? process.env);
    return `${params.dirName}::${params.artifactBasename}::${bundledPluginsDir ? node_path_1.default.resolve(bundledPluginsDir) : "<default>"}`;
}
function resolveRegistryPluginModuleLocationFromRegistry(params) {
    const tiers = [
        (plugin) => plugin.id === params.dirName,
        (plugin) => node_path_1.default.basename(plugin.rootDir) === params.dirName,
        (plugin) => plugin.channels.includes(params.dirName),
    ];
    const artifactBasename = (0, public_surface_runtime_js_1.normalizeBundledPluginArtifactSubpath)(params.artifactBasename);
    const sourceBaseName = artifactBasename.replace(/\.js$/u, "");
    for (const matchFn of tiers) {
        for (const record of params.registry.filter(matchFn)) {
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
function resolveRegistryPluginModuleLocation(params) {
    return loadFacadeActivationCheckRuntime().resolveRegistryPluginModuleLocation({
        ...params,
        resolutionKey: createFacadeResolutionKey(params),
    });
}
function resolveFacadeModuleLocationUncached(params) {
    const bundledPluginsDir = (0, bundled_dir_js_1.resolveBundledPluginsDir)(params.env ?? process.env);
    const preferSource = !CURRENT_MODULE_PATH.includes(`${node_path_1.default.sep}dist${node_path_1.default.sep}`);
    if (preferSource) {
        const modulePath = (0, public_surface_runtime_js_1.resolveBundledPluginSourcePublicSurfacePath)({
            ...params,
            sourceRoot: bundledPluginsDir ?? node_path_1.default.resolve(OPENCLAW_PACKAGE_ROOT, "extensions"),
        }) ??
            (0, public_surface_runtime_js_1.resolveBundledPluginPublicSurfacePath)({
                rootDir: OPENCLAW_PACKAGE_ROOT,
                env: params.env,
                ...(bundledPluginsDir ? { bundledPluginsDir } : {}),
                dirName: params.dirName,
                artifactBasename: params.artifactBasename,
            });
        if (modulePath) {
            return {
                modulePath,
                boundaryRoot: bundledPluginsDir && modulePath.startsWith(node_path_1.default.resolve(bundledPluginsDir) + node_path_1.default.sep)
                    ? node_path_1.default.resolve(bundledPluginsDir)
                    : OPENCLAW_PACKAGE_ROOT,
            };
        }
        return resolveRegistryPluginModuleLocation(params);
    }
    const modulePath = (0, public_surface_runtime_js_1.resolveBundledPluginPublicSurfacePath)({
        rootDir: OPENCLAW_PACKAGE_ROOT,
        env: params.env,
        ...(bundledPluginsDir ? { bundledPluginsDir } : {}),
        dirName: params.dirName,
        artifactBasename: params.artifactBasename,
    });
    if (modulePath) {
        return {
            modulePath,
            boundaryRoot: bundledPluginsDir && modulePath.startsWith(node_path_1.default.resolve(bundledPluginsDir) + node_path_1.default.sep)
                ? node_path_1.default.resolve(bundledPluginsDir)
                : OPENCLAW_PACKAGE_ROOT,
        };
    }
    return resolveRegistryPluginModuleLocation(params);
}
function resolveFacadeModuleLocation(params) {
    const key = createFacadeResolutionKey(params);
    if (cachedFacadeModuleLocationsByKey.has(key)) {
        return cachedFacadeModuleLocationsByKey.get(key) ?? null;
    }
    const resolved = resolveFacadeModuleLocationUncached(params);
    cachedFacadeModuleLocationsByKey.set(key, resolved);
    return resolved;
}
const nodeRequire = (0, node_module_1.createRequire)(import.meta.url);
const FACADE_ACTIVATION_CHECK_RUNTIME_CANDIDATES = [
    "./facade-activation-check.runtime.js",
    "./facade-activation-check.runtime.ts",
];
let facadeActivationCheckRuntimeModule;
const facadeActivationCheckRuntimeJitiLoaders = new Map();
function getFacadeActivationCheckRuntimeJiti(modulePath) {
    return (0, jiti_loader_cache_js_1.getCachedPluginJitiLoader)({
        cache: facadeActivationCheckRuntimeJitiLoaders,
        modulePath,
        importerUrl: import.meta.url,
        jitiFilename: import.meta.url,
        aliasMap: {},
        tryNative: false,
    });
}
function loadFacadeActivationCheckRuntimeFromCandidates(loadCandidate) {
    for (const candidate of FACADE_ACTIVATION_CHECK_RUNTIME_CANDIDATES) {
        try {
            return loadCandidate(candidate);
        }
        catch {
            // Try source/runtime candidates in order.
        }
    }
    return undefined;
}
function loadFacadeActivationCheckRuntime() {
    if (facadeActivationCheckRuntimeModule) {
        return facadeActivationCheckRuntimeModule;
    }
    facadeActivationCheckRuntimeModule = loadFacadeActivationCheckRuntimeFromCandidates((candidate) => nodeRequire(candidate));
    if (facadeActivationCheckRuntimeModule) {
        return facadeActivationCheckRuntimeModule;
    }
    facadeActivationCheckRuntimeModule = loadFacadeActivationCheckRuntimeFromCandidates((candidate) => getFacadeActivationCheckRuntimeJiti(candidate)(candidate));
    if (facadeActivationCheckRuntimeModule) {
        return facadeActivationCheckRuntimeModule;
    }
    throw new Error("Unable to load facade activation check runtime");
}
function loadFacadeModuleAtLocationSync(params) {
    return (0, facade_loader_js_1.loadFacadeModuleAtLocationSync)(params);
}
function buildFacadeActivationCheckParams(params, location = resolveFacadeModuleLocation(params)) {
    return {
        ...params,
        location,
        sourceExtensionsRoot: OPENCLAW_SOURCE_EXTENSIONS_ROOT,
        resolutionKey: createFacadeResolutionKey(params),
    };
}
function loadBundledPluginPublicSurfaceModuleSync(params) {
    const location = resolveFacadeModuleLocation(params);
    const trackedPluginId = () => loadFacadeActivationCheckRuntime().resolveTrackedFacadePluginId(buildFacadeActivationCheckParams(params, location));
    if (!location) {
        return (0, facade_loader_js_1.loadBundledPluginPublicSurfaceModuleSync)({
            ...params,
            trackedPluginId,
        });
    }
    return loadFacadeModuleAtLocationSync({
        location,
        trackedPluginId,
    });
}
function canLoadActivatedBundledPluginPublicSurface(params) {
    return loadFacadeActivationCheckRuntime().resolveBundledPluginPublicSurfaceAccess(buildFacadeActivationCheckParams(params)).allowed;
}
function loadActivatedBundledPluginPublicSurfaceModuleSync(params) {
    loadFacadeActivationCheckRuntime().resolveActivatedBundledPluginPublicSurfaceAccessOrThrow(buildFacadeActivationCheckParams(params));
    return loadBundledPluginPublicSurfaceModuleSync(params);
}
function tryLoadActivatedBundledPluginPublicSurfaceModuleSync(params) {
    const access = loadFacadeActivationCheckRuntime().resolveBundledPluginPublicSurfaceAccess(buildFacadeActivationCheckParams(params));
    if (!access.allowed) {
        return null;
    }
    return loadBundledPluginPublicSurfaceModuleSync(params);
}
function resetFacadeRuntimeStateForTest() {
    (0, facade_loader_js_1.resetFacadeLoaderStateForTest)();
    facadeActivationCheckRuntimeModule?.resetFacadeActivationCheckRuntimeStateForTest();
    facadeActivationCheckRuntimeModule = undefined;
    facadeActivationCheckRuntimeJitiLoaders.clear();
    cachedFacadeModuleLocationsByKey.clear();
}
exports.__testing = {
    loadFacadeModuleAtLocationSync,
    resolveRegistryPluginModuleLocationFromRegistry,
    resolveFacadeModuleLocation,
    evaluateBundledPluginPublicSurfaceAccess: ((...args) => loadFacadeActivationCheckRuntime().evaluateBundledPluginPublicSurfaceAccess(...args)),
    throwForBundledPluginPublicSurfaceAccess: ((...args) => loadFacadeActivationCheckRuntime().throwForBundledPluginPublicSurfaceAccess(...args)),
    resolveActivatedBundledPluginPublicSurfaceAccessOrThrow: ((params) => loadFacadeActivationCheckRuntime().resolveActivatedBundledPluginPublicSurfaceAccessOrThrow(buildFacadeActivationCheckParams(params))),
    resolveBundledPluginPublicSurfaceAccess: ((params) => loadFacadeActivationCheckRuntime().resolveBundledPluginPublicSurfaceAccess(buildFacadeActivationCheckParams(params))),
    resolveTrackedFacadePluginId: ((params) => loadFacadeActivationCheckRuntime().resolveTrackedFacadePluginId(buildFacadeActivationCheckParams(params))),
};
