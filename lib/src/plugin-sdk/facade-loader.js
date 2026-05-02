"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createLazyFacadeObjectValue = createLazyFacadeObjectValue;
exports.createLazyFacadeArrayValue = createLazyFacadeArrayValue;
exports.loadFacadeModuleAtLocationSync = loadFacadeModuleAtLocationSync;
exports.loadBundledPluginPublicSurfaceModuleSync = loadBundledPluginPublicSurfaceModuleSync;
exports.loadBundledPluginPublicSurfaceModule = loadBundledPluginPublicSurfaceModule;
exports.listImportedBundledPluginFacadeIds = listImportedBundledPluginFacadeIds;
exports.resetFacadeLoaderStateForTest = resetFacadeLoaderStateForTest;
exports.setFacadeLoaderJitiFactoryForTest = setFacadeLoaderJitiFactoryForTest;
const node_fs_1 = __importDefault(require("node:fs"));
const node_module_1 = require("node:module");
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const bundled_dir_js_1 = require("../plugins/bundled-dir.js");
const jiti_loader_cache_js_1 = require("../plugins/jiti-loader-cache.js");
const public_surface_runtime_js_1 = require("../plugins/public-surface-runtime.js");
const sdk_alias_js_1 = require("../plugins/sdk-alias.js");
const CURRENT_MODULE_PATH = (0, node_url_1.fileURLToPath)(import.meta.url);
const nodeRequire = (0, node_module_1.createRequire)(import.meta.url);
const jitiLoaders = new Map();
const loadedFacadeModules = new Map();
const loadedFacadePluginIds = new Set();
const cachedFacadeModuleLocationsByKey = new Map();
let facadeLoaderJitiFactory;
let cachedOpenClawPackageRoot;
function getJitiFactory() {
    if (facadeLoaderJitiFactory) {
        return facadeLoaderJitiFactory;
    }
    const { createJiti } = nodeRequire("jiti");
    facadeLoaderJitiFactory = createJiti;
    return facadeLoaderJitiFactory;
}
function getOpenClawPackageRoot() {
    if (cachedOpenClawPackageRoot) {
        return cachedOpenClawPackageRoot;
    }
    cachedOpenClawPackageRoot =
        (0, sdk_alias_js_1.resolveLoaderPackageRoot)({
            modulePath: (0, node_url_1.fileURLToPath)(import.meta.url),
            moduleUrl: import.meta.url,
        }) ?? (0, node_url_1.fileURLToPath)(new URL("../..", import.meta.url));
    return cachedOpenClawPackageRoot;
}
function createFacadeResolutionKey(params) {
    const bundledPluginsDir = (0, bundled_dir_js_1.resolveBundledPluginsDir)(params.env ?? process.env);
    return `${params.dirName}::${params.artifactBasename}::${bundledPluginsDir ? node_path_1.default.resolve(bundledPluginsDir) : "<default>"}`;
}
function resolveFacadeModuleLocationUncached(params) {
    const bundledPluginsDir = (0, bundled_dir_js_1.resolveBundledPluginsDir)(params.env ?? process.env);
    const preferSource = !CURRENT_MODULE_PATH.includes(`${node_path_1.default.sep}dist${node_path_1.default.sep}`);
    if (preferSource) {
        const modulePath = (0, public_surface_runtime_js_1.resolveBundledPluginSourcePublicSurfacePath)({
            ...params,
            sourceRoot: bundledPluginsDir ?? node_path_1.default.resolve(getOpenClawPackageRoot(), "extensions"),
        }) ??
            (0, public_surface_runtime_js_1.resolveBundledPluginPublicSurfacePath)({
                rootDir: getOpenClawPackageRoot(),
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
                    : getOpenClawPackageRoot(),
            };
        }
        return null;
    }
    const modulePath = (0, public_surface_runtime_js_1.resolveBundledPluginPublicSurfacePath)({
        rootDir: getOpenClawPackageRoot(),
        env: params.env,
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
            : getOpenClawPackageRoot(),
    };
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
function getJiti(modulePath) {
    return (0, jiti_loader_cache_js_1.getCachedPluginJitiLoader)({
        cache: jitiLoaders,
        modulePath,
        importerUrl: import.meta.url,
        preferBuiltDist: true,
        jitiFilename: import.meta.url,
        createLoader: getJitiFactory(),
    });
}
function createLazyFacadeValueLoader(load) {
    let loaded = false;
    let value;
    return () => {
        if (!loaded) {
            value = load();
            loaded = true;
        }
        return value;
    };
}
function createLazyFacadeProxyValue(params) {
    const resolve = createLazyFacadeValueLoader(params.load);
    return new Proxy(params.target, {
        defineProperty(_target, property, descriptor) {
            return Reflect.defineProperty(resolve(), property, descriptor);
        },
        deleteProperty(_target, property) {
            return Reflect.deleteProperty(resolve(), property);
        },
        get(_target, property, receiver) {
            return Reflect.get(resolve(), property, receiver);
        },
        getOwnPropertyDescriptor(_target, property) {
            return Reflect.getOwnPropertyDescriptor(resolve(), property);
        },
        getPrototypeOf() {
            return Reflect.getPrototypeOf(resolve());
        },
        has(_target, property) {
            return Reflect.has(resolve(), property);
        },
        isExtensible() {
            return Reflect.isExtensible(resolve());
        },
        ownKeys() {
            return Reflect.ownKeys(resolve());
        },
        preventExtensions() {
            return Reflect.preventExtensions(resolve());
        },
        set(_target, property, value, receiver) {
            return Reflect.set(resolve(), property, value, receiver);
        },
        setPrototypeOf(_target, prototype) {
            return Reflect.setPrototypeOf(resolve(), prototype);
        },
    });
}
function createLazyFacadeObjectValue(load) {
    return createLazyFacadeProxyValue({ load, target: {} });
}
function createLazyFacadeArrayValue(load) {
    return createLazyFacadeProxyValue({ load, target: [] });
}
function loadFacadeModuleAtLocationSync(params) {
    const cached = loadedFacadeModules.get(params.location.modulePath);
    if (cached) {
        return cached;
    }
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath: params.location.modulePath,
        rootPath: params.location.boundaryRoot,
        boundaryLabel: params.location.boundaryRoot === getOpenClawPackageRoot()
            ? "OpenClaw package root"
            : (() => {
                const bundledDir = (0, bundled_dir_js_1.resolveBundledPluginsDir)();
                return bundledDir &&
                    node_path_1.default.resolve(params.location.boundaryRoot) === node_path_1.default.resolve(bundledDir)
                    ? "bundled plugin directory"
                    : "plugin root";
            })(),
        rejectHardlinks: false,
    });
    if (!opened.ok) {
        throw new Error(`Unable to open bundled plugin public surface ${params.location.modulePath}`, {
            cause: opened.error,
        });
    }
    node_fs_1.default.closeSync(opened.fd);
    const sentinel = {};
    loadedFacadeModules.set(params.location.modulePath, sentinel);
    let loaded;
    try {
        loaded =
            params.loadModule?.(params.location.modulePath) ??
                getJiti(params.location.modulePath)(params.location.modulePath);
        Object.assign(sentinel, loaded);
        loadedFacadePluginIds.add(typeof params.trackedPluginId === "function"
            ? params.trackedPluginId()
            : params.trackedPluginId);
    }
    catch (err) {
        loadedFacadeModules.delete(params.location.modulePath);
        throw err;
    }
    return sentinel;
}
function loadBundledPluginPublicSurfaceModuleSync(params) {
    const location = resolveFacadeModuleLocation(params);
    if (!location) {
        throw new Error(`Unable to resolve bundled plugin public surface ${params.dirName}/${params.artifactBasename}`);
    }
    return loadFacadeModuleAtLocationSync({
        location,
        trackedPluginId: params.trackedPluginId ?? params.dirName,
    });
}
async function loadBundledPluginPublicSurfaceModule(params) {
    const location = resolveFacadeModuleLocation(params);
    if (!location) {
        throw new Error(`Unable to resolve bundled plugin public surface ${params.dirName}/${params.artifactBasename}`);
    }
    const cached = loadedFacadeModules.get(location.modulePath);
    if (cached) {
        return cached;
    }
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath: location.modulePath,
        rootPath: location.boundaryRoot,
        boundaryLabel: location.boundaryRoot === getOpenClawPackageRoot() ? "OpenClaw package root" : "plugin root",
        rejectHardlinks: false,
    });
    if (!opened.ok) {
        throw new Error(`Unable to open bundled plugin public surface ${location.modulePath}`, {
            cause: opened.error,
        });
    }
    node_fs_1.default.closeSync(opened.fd);
    try {
        const loaded = (await Promise.resolve(`${(0, node_url_1.pathToFileURL)(location.modulePath).href}`).then(s => __importStar(require(s))));
        loadedFacadeModules.set(location.modulePath, loaded);
        loadedFacadePluginIds.add(typeof params.trackedPluginId === "function"
            ? params.trackedPluginId()
            : (params.trackedPluginId ?? params.dirName));
        return loaded;
    }
    catch {
        return loadFacadeModuleAtLocationSync({
            location,
            trackedPluginId: params.trackedPluginId ?? params.dirName,
        });
    }
}
function listImportedBundledPluginFacadeIds() {
    return [...loadedFacadePluginIds].toSorted((left, right) => left.localeCompare(right));
}
function resetFacadeLoaderStateForTest() {
    loadedFacadeModules.clear();
    loadedFacadePluginIds.clear();
    jitiLoaders.clear();
    cachedFacadeModuleLocationsByKey.clear();
    facadeLoaderJitiFactory = undefined;
    cachedOpenClawPackageRoot = undefined;
}
function setFacadeLoaderJitiFactoryForTest(factory) {
    facadeLoaderJitiFactory = factory;
}
