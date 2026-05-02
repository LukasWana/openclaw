"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tryResolveLoadedOutboundTarget = tryResolveLoadedOutboundTarget;
const registry_loaded_read_js_1 = require("../../channels/plugins/registry-loaded-read.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const targets_resolve_shared_js_1 = require("./targets-resolve-shared.js");
function resolveLoadedOutboundChannelPlugin(channel) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalString)(channel);
    if (!normalized) {
        return undefined;
    }
    return (0, registry_loaded_read_js_1.getLoadedChannelPluginForRead)(normalized);
}
function tryResolveLoadedOutboundTarget(params) {
    return (0, targets_resolve_shared_js_1.resolveOutboundTargetWithPlugin)({
        plugin: resolveLoadedOutboundChannelPlugin(params.channel),
        target: params,
    });
}
