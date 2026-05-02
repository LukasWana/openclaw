"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCachedPluginJitiLoader = getCachedPluginJitiLoader;
const jiti_1 = require("jiti");
const sdk_alias_js_1 = require("./sdk-alias.js");
function getCachedPluginJitiLoader(params) {
    const defaultConfig = params.aliasMap || typeof params.tryNative === "boolean"
        ? (0, sdk_alias_js_1.resolvePluginLoaderJitiConfig)({
            modulePath: params.modulePath,
            argv1: params.argvEntry ?? process.argv[1],
            moduleUrl: params.importerUrl,
            ...(params.preferBuiltDist ? { preferBuiltDist: true } : {}),
        })
        : null;
    const resolved = defaultConfig
        ? {
            tryNative: params.tryNative ?? defaultConfig.tryNative,
            aliasMap: params.aliasMap ?? defaultConfig.aliasMap,
        }
        : (0, sdk_alias_js_1.resolvePluginLoaderJitiConfig)({
            modulePath: params.modulePath,
            argv1: params.argvEntry ?? process.argv[1],
            moduleUrl: params.importerUrl,
            ...(params.preferBuiltDist ? { preferBuiltDist: true } : {}),
        });
    const { tryNative, aliasMap } = resolved;
    const cacheKey = (0, sdk_alias_js_1.createPluginLoaderJitiCacheKey)({
        tryNative,
        aliasMap,
    });
    const scopedCacheKey = `${params.jitiFilename ?? params.modulePath}::${params.cacheScopeKey ?? cacheKey}`;
    const cached = params.cache.get(scopedCacheKey);
    if (cached) {
        return cached;
    }
    const loader = (params.createLoader ?? jiti_1.createJiti)(params.jitiFilename ?? params.modulePath, {
        ...(0, sdk_alias_js_1.buildPluginLoaderJitiOptions)(aliasMap),
        tryNative,
    });
    params.cache.set(scopedCacheKey, loader);
    return loader;
}
