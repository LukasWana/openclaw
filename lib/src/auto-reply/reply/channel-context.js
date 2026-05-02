"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCommandSurfaceChannel = resolveCommandSurfaceChannel;
exports.resolveChannelAccountId = resolveChannelAccountId;
const runtime_js_1 = require("../../plugins/runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveCommandSurfaceChannel(params) {
    const channel = params.ctx.OriginatingChannel ??
        params.command.channel ??
        params.ctx.Surface ??
        params.ctx.Provider;
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel) ?? "";
}
function resolveChannelAccountId(params) {
    const accountId = (0, string_coerce_js_1.normalizeOptionalString)(params.ctx.AccountId) ?? "";
    if (accountId) {
        return accountId;
    }
    const channel = resolveCommandSurfaceChannel(params);
    const plugin = (0, runtime_js_1.getActivePluginChannelRegistry)()?.channels.find((entry) => entry.plugin.id === channel)?.plugin;
    const configuredDefault = (0, string_coerce_js_1.normalizeOptionalString)(plugin?.config.defaultAccountId?.(params.cfg));
    return configuredDefault || "default";
}
