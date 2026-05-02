"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listChannelSetupPlugins = listChannelSetupPlugins;
exports.listActiveChannelSetupPlugins = listActiveChannelSetupPlugins;
exports.getChannelSetupPlugin = getChannelSetupPlugin;
const runtime_js_1 = require("../../plugins/runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const registry_js_1 = require("../registry.js");
const bundled_js_1 = require("./bundled.js");
const EMPTY_CHANNEL_SETUP_CACHE = {
    registryVersion: -1,
    registryRef: null,
    sorted: [],
    byId: new Map(),
};
let cachedChannelSetupPlugins = EMPTY_CHANNEL_SETUP_CACHE;
function dedupeSetupPlugins(plugins) {
    const seen = new Set();
    const resolved = [];
    for (const plugin of plugins) {
        const id = (0, string_coerce_js_1.normalizeOptionalString)(plugin.id) ?? "";
        if (!id || seen.has(id)) {
            continue;
        }
        seen.add(id);
        resolved.push(plugin);
    }
    return resolved;
}
function sortChannelSetupPlugins(plugins) {
    return dedupeSetupPlugins(plugins).toSorted((a, b) => {
        const indexA = registry_js_1.CHAT_CHANNEL_ORDER.indexOf(a.id);
        const indexB = registry_js_1.CHAT_CHANNEL_ORDER.indexOf(b.id);
        const orderA = a.meta.order ?? (indexA === -1 ? 999 : indexA);
        const orderB = b.meta.order ?? (indexB === -1 ? 999 : indexB);
        if (orderA !== orderB) {
            return orderA - orderB;
        }
        return a.id.localeCompare(b.id);
    });
}
function resolveCachedChannelSetupPlugins() {
    const registry = (0, runtime_js_1.requireActivePluginRegistry)();
    const registryVersion = (0, runtime_js_1.getActivePluginRegistryVersion)();
    const cached = cachedChannelSetupPlugins;
    if (cached.registryVersion === registryVersion && cached.registryRef === registry) {
        return cached;
    }
    const registryPlugins = (registry.channelSetups ?? []).map((entry) => entry.plugin);
    const sorted = sortChannelSetupPlugins(registryPlugins.length > 0 ? registryPlugins : (0, bundled_js_1.listBundledChannelSetupPlugins)());
    const byId = new Map();
    for (const plugin of sorted) {
        byId.set(plugin.id, plugin);
    }
    const next = {
        registryVersion,
        registryRef: registry,
        sorted,
        byId,
    };
    cachedChannelSetupPlugins = next;
    return next;
}
function listChannelSetupPlugins() {
    return resolveCachedChannelSetupPlugins().sorted.slice();
}
function listActiveChannelSetupPlugins() {
    const registry = (0, runtime_js_1.getActivePluginChannelRegistry)();
    return sortChannelSetupPlugins((registry?.channelSetups ?? []).map((entry) => entry.plugin));
}
function getChannelSetupPlugin(id) {
    const resolvedId = (0, string_coerce_js_1.normalizeOptionalString)(id) ?? "";
    if (!resolvedId) {
        return undefined;
    }
    return resolveCachedChannelSetupPlugins().byId.get(resolvedId);
}
