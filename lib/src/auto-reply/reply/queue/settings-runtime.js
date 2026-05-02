"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveQueueSettings = resolveQueueSettings;
const index_js_1 = require("../../../channels/plugins/index.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const settings_js_1 = require("./settings.js");
function resolvePluginDebounce(channelKey) {
    if (!channelKey) {
        return undefined;
    }
    const plugin = (0, index_js_1.getChannelPlugin)(channelKey);
    const value = plugin?.defaults?.queue?.debounceMs;
    return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : undefined;
}
function resolveQueueSettings(params) {
    const channelKey = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.channel);
    return (0, settings_js_1.resolveQueueSettings)({
        ...params,
        pluginDebounceMs: params.pluginDebounceMs ?? resolvePluginDebounce(channelKey),
    });
}
