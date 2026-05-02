"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createChannelRegistryLoader = createChannelRegistryLoader;
const runtime_js_1 = require("../../plugins/runtime.js");
function createChannelRegistryLoader(resolveValue) {
    const cache = new Map();
    let lastRegistry = null;
    return async (id) => {
        const registry = (0, runtime_js_1.getActivePluginChannelRegistry)();
        if (registry !== lastRegistry) {
            cache.clear();
            lastRegistry = registry;
        }
        const cached = cache.get(id);
        if (cached) {
            return cached;
        }
        const pluginEntry = registry?.channels.find((entry) => entry.plugin.id === id);
        if (!pluginEntry) {
            return undefined;
        }
        const resolved = resolveValue(pluginEntry);
        if (resolved) {
            cache.set(id, resolved);
        }
        return resolved;
    };
}
