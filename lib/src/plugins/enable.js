"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.enablePluginInConfig = enablePluginInConfig;
const ids_js_1 = require("../channels/ids.js");
const plugins_allowlist_js_1 = require("../config/plugins-allowlist.js");
const toggle_config_js_1 = require("./toggle-config.js");
function enablePluginInConfig(cfg, pluginId) {
    const builtInChannelId = (0, ids_js_1.normalizeChatChannelId)(pluginId);
    const resolvedId = builtInChannelId ?? pluginId;
    if (cfg.plugins?.enabled === false) {
        return { config: cfg, enabled: false, reason: "plugins disabled" };
    }
    if (cfg.plugins?.deny?.includes(pluginId) || cfg.plugins?.deny?.includes(resolvedId)) {
        return { config: cfg, enabled: false, reason: "blocked by denylist" };
    }
    let next = (0, toggle_config_js_1.setPluginEnabledInConfig)(cfg, resolvedId, true);
    next = (0, plugins_allowlist_js_1.ensurePluginAllowlisted)(next, resolvedId);
    return { config: next, enabled: true };
}
