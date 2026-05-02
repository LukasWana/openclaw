"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLoadedChannelPluginForRead = getLoadedChannelPluginForRead;
const runtime_channel_state_js_1 = require("../../plugins/runtime-channel-state.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function coerceLoadedChannelPlugin(plugin) {
    const id = (0, string_coerce_js_1.normalizeOptionalString)(plugin?.id) ?? "";
    if (!plugin || !id) {
        return undefined;
    }
    if (!plugin.meta || typeof plugin.meta !== "object") {
        plugin.meta = {};
    }
    return plugin;
}
function getLoadedChannelPluginForRead(id) {
    const resolvedId = (0, string_coerce_js_1.normalizeOptionalString)(id) ?? "";
    if (!resolvedId) {
        return undefined;
    }
    const registry = (0, runtime_channel_state_js_1.getActivePluginChannelRegistryFromState)();
    if (!registry || !Array.isArray(registry.channels)) {
        return undefined;
    }
    for (const entry of registry.channels) {
        const plugin = coerceLoadedChannelPlugin(entry?.plugin);
        if (plugin && plugin.id === resolvedId) {
            return plugin;
        }
    }
    return undefined;
}
