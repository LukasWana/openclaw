"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listChannelPlugins = listChannelPlugins;
exports.getLoadedChannelPlugin = getLoadedChannelPlugin;
exports.getChannelPlugin = getChannelPlugin;
exports.normalizeChannelId = normalizeChannelId;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const registry_js_1 = require("../registry.js");
const bundled_js_1 = require("./bundled.js");
const registry_loaded_js_1 = require("./registry-loaded.js");
function listChannelPlugins() {
    return (0, registry_loaded_js_1.listLoadedChannelPlugins)();
}
function getLoadedChannelPlugin(id) {
    const resolvedId = (0, string_coerce_js_1.normalizeOptionalString)(id) ?? "";
    if (!resolvedId) {
        return undefined;
    }
    return (0, registry_loaded_js_1.getLoadedChannelPluginById)(resolvedId);
}
function getChannelPlugin(id) {
    const resolvedId = (0, string_coerce_js_1.normalizeOptionalString)(id) ?? "";
    if (!resolvedId) {
        return undefined;
    }
    return getLoadedChannelPlugin(resolvedId) ?? (0, bundled_js_1.getBundledChannelPlugin)(resolvedId);
}
function normalizeChannelId(raw) {
    return (0, registry_js_1.normalizeAnyChannelId)(raw);
}
