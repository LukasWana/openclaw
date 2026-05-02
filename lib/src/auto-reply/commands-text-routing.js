"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isNativeCommandSurface = isNativeCommandSurface;
exports.shouldHandleTextCommands = shouldHandleTextCommands;
const index_js_1 = require("../channels/plugins/index.js");
const runtime_js_1 = require("../plugins/runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
let cachedNativeCommandSurfaces = null;
let cachedNativeCommandSurfacesVersion = -1;
let cachedNativeCommandSurfacesRegistry = null;
function isNativeCommandSurface(surface) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(surface);
    if (!normalized) {
        return false;
    }
    const activeRegistry = (0, runtime_js_1.requireActivePluginChannelRegistry)();
    const registryVersion = (0, runtime_js_1.getActivePluginChannelRegistryVersion)();
    if (!cachedNativeCommandSurfaces ||
        cachedNativeCommandSurfacesVersion !== registryVersion ||
        cachedNativeCommandSurfacesRegistry !== activeRegistry) {
        cachedNativeCommandSurfaces = new Set((0, index_js_1.listChannelPlugins)()
            .filter((plugin) => plugin.capabilities?.nativeCommands === true)
            .map((plugin) => plugin.id));
        cachedNativeCommandSurfacesVersion = registryVersion;
        cachedNativeCommandSurfacesRegistry = activeRegistry;
    }
    return cachedNativeCommandSurfaces.has(normalized);
}
function shouldHandleTextCommands(params) {
    if (params.commandSource === "native") {
        return true;
    }
    if (params.cfg.commands?.text !== false) {
        return true;
    }
    return !isNativeCommandSurface(params.surface);
}
