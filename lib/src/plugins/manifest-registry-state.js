"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pluginManifestRegistryCache = void 0;
exports.clearPluginManifestRegistryCache = clearPluginManifestRegistryCache;
exports.pluginManifestRegistryCache = new Map();
function clearPluginManifestRegistryCache() {
    exports.pluginManifestRegistryCache.clear();
}
