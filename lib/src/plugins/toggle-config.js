"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setPluginEnabledInConfig = setPluginEnabledInConfig;
const ids_js_1 = require("../channels/ids.js");
function setPluginEnabledInConfig(config, pluginId, enabled) {
    const builtInChannelId = (0, ids_js_1.normalizeChatChannelId)(pluginId);
    const resolvedId = builtInChannelId ?? pluginId;
    const next = {
        ...config,
        plugins: {
            ...config.plugins,
            entries: {
                ...config.plugins?.entries,
                [resolvedId]: {
                    ...config.plugins?.entries?.[resolvedId],
                    enabled,
                },
            },
        },
    };
    if (!builtInChannelId) {
        return next;
    }
    const channels = config.channels;
    const existing = channels?.[builtInChannelId];
    const existingRecord = existing && typeof existing === "object" && !Array.isArray(existing)
        ? existing
        : {};
    return {
        ...next,
        channels: {
            ...config.channels,
            [builtInChannelId]: {
                ...existingRecord,
                enabled,
            },
        },
    };
}
