"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listBundledChannelPluginIdsForRoot = listBundledChannelPluginIdsForRoot;
exports.listBundledChannelPluginIds = listBundledChannelPluginIds;
const channel_catalog_registry_js_1 = require("../../plugins/channel-catalog-registry.js");
const bundled_root_js_1 = require("./bundled-root.js");
const bundledChannelPluginIdsByRoot = new Map();
function listBundledChannelPluginIdsForRoot(packageRoot, env = process.env) {
    const cached = bundledChannelPluginIdsByRoot.get(packageRoot);
    if (cached) {
        return [...cached];
    }
    const loaded = (0, channel_catalog_registry_js_1.listChannelCatalogEntries)({ origin: "bundled", env })
        .map((entry) => entry.pluginId)
        .toSorted((left, right) => left.localeCompare(right));
    bundledChannelPluginIdsByRoot.set(packageRoot, loaded);
    return [...loaded];
}
function listBundledChannelPluginIds() {
    return listBundledChannelPluginIdsForRoot((0, bundled_root_js_1.resolveBundledChannelRootScope)().cacheKey);
}
