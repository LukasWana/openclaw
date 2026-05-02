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
exports.resolveBundledProviderCatalogEntries = resolveBundledProviderCatalogEntries;
exports.loadBundledProviderCatalogModules = loadBundledProviderCatalogModules;
exports.loadBundledProviderCatalogExportMap = loadBundledProviderCatalogExportMap;
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const bundled_plugin_metadata_js_1 = require("../plugins/bundled-plugin-metadata.js");
const public_surface_runtime_js_1 = require("../plugins/public-surface-runtime.js");
const PROVIDER_CATALOG_ARTIFACT_BASENAME = "provider-catalog.js";
const DEFAULT_PROVIDER_CATALOG_ROOT = node_path_1.default.resolve(import.meta.dirname, "../..");
let providerCatalogEntriesCache = null;
let providerCatalogModulesPromise = null;
let providerCatalogExportMapPromise = null;
function resolveBundledProviderCatalogEntries(params) {
    const rootDir = params?.rootDir ?? DEFAULT_PROVIDER_CATALOG_ROOT;
    if (rootDir === DEFAULT_PROVIDER_CATALOG_ROOT && providerCatalogEntriesCache) {
        return providerCatalogEntriesCache;
    }
    const entries = [];
    for (const entry of (0, bundled_plugin_metadata_js_1.listBundledPluginMetadata)({ rootDir })) {
        if (!entry.publicSurfaceArtifacts?.includes(PROVIDER_CATALOG_ARTIFACT_BASENAME)) {
            continue;
        }
        const artifactPath = (0, public_surface_runtime_js_1.resolveBundledPluginPublicSurfacePath)({
            rootDir,
            dirName: entry.dirName,
            artifactBasename: PROVIDER_CATALOG_ARTIFACT_BASENAME,
        });
        if (!artifactPath) {
            continue;
        }
        entries.push({
            dirName: entry.dirName,
            pluginId: entry.manifest.id,
            providers: entry.manifest.providers ?? [],
            artifactPath,
        });
    }
    entries.sort((left, right) => left.dirName.localeCompare(right.dirName));
    if (rootDir === DEFAULT_PROVIDER_CATALOG_ROOT) {
        providerCatalogEntriesCache = entries;
    }
    return entries;
}
async function loadBundledProviderCatalogModules(params) {
    const rootDir = params?.rootDir ?? DEFAULT_PROVIDER_CATALOG_ROOT;
    if (rootDir === DEFAULT_PROVIDER_CATALOG_ROOT && providerCatalogModulesPromise) {
        return providerCatalogModulesPromise;
    }
    const loadPromise = (async () => {
        const entries = resolveBundledProviderCatalogEntries({ rootDir });
        const modules = await Promise.all(entries.map(async (entry) => {
            const module = (await Promise.resolve(`${(0, node_url_1.pathToFileURL)(entry.artifactPath).href}`).then(s => __importStar(require(s))));
            return [entry.dirName, module];
        }));
        return Object.freeze(Object.fromEntries(modules));
    })();
    if (rootDir === DEFAULT_PROVIDER_CATALOG_ROOT) {
        providerCatalogModulesPromise = loadPromise;
    }
    return loadPromise;
}
async function loadBundledProviderCatalogExportMap(params) {
    const rootDir = params?.rootDir ?? DEFAULT_PROVIDER_CATALOG_ROOT;
    if (rootDir === DEFAULT_PROVIDER_CATALOG_ROOT && providerCatalogExportMapPromise) {
        return providerCatalogExportMapPromise;
    }
    const loadPromise = (async () => {
        const modules = await loadBundledProviderCatalogModules({ rootDir });
        const exports = {};
        const exportOwners = new Map();
        for (const [dirName, module] of Object.entries(modules)) {
            for (const [exportName, exportValue] of Object.entries(module)) {
                if (exportName === "default") {
                    continue;
                }
                const existingOwner = exportOwners.get(exportName);
                if (existingOwner && existingOwner !== dirName) {
                    throw new Error(`Duplicate provider catalog export "${exportName}" from folders "${existingOwner}" and "${dirName}"`);
                }
                exportOwners.set(exportName, dirName);
                exports[exportName] = exportValue;
            }
        }
        return Object.freeze(exports);
    })();
    if (rootDir === DEFAULT_PROVIDER_CATALOG_ROOT) {
        providerCatalogExportMapPromise = loadPromise;
    }
    return loadPromise;
}
