"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensurePluginAllowlisted = ensurePluginAllowlisted;
function ensurePluginAllowlisted(cfg, pluginId) {
    const allow = cfg.plugins?.allow;
    if (!Array.isArray(allow) || allow.includes(pluginId)) {
        return cfg;
    }
    return {
        ...cfg,
        plugins: {
            ...cfg.plugins,
            allow: [...allow, pluginId],
        },
    };
}
