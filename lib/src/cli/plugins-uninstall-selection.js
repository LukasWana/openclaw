"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePluginUninstallId = resolvePluginUninstallId;
const clawhub_spec_js_1 = require("../infra/clawhub-spec.js");
function resolvePluginUninstallId(params) {
    const rawId = params.rawId.trim();
    const plugin = params.plugins.find((entry) => entry.id === rawId || entry.name === rawId);
    if (plugin) {
        return { pluginId: plugin.id, plugin };
    }
    for (const [pluginId, install] of Object.entries(params.config.plugins?.installs ?? {})) {
        if (install.spec === rawId ||
            install.resolvedSpec === rawId ||
            install.resolvedName === rawId ||
            install.marketplacePlugin === rawId) {
            return { pluginId };
        }
    }
    const requestedClawHub = (0, clawhub_spec_js_1.parseClawHubPluginSpec)(rawId);
    if (requestedClawHub) {
        for (const [pluginId, install] of Object.entries(params.config.plugins?.installs ?? {})) {
            const installedClawHubName = install.clawhubPackage ??
                (0, clawhub_spec_js_1.parseClawHubPluginSpec)(install.spec ?? "")?.name ??
                (0, clawhub_spec_js_1.parseClawHubPluginSpec)(install.resolvedSpec ?? "")?.name;
            if (installedClawHubName === requestedClawHub.name) {
                return { pluginId };
            }
        }
    }
    return { pluginId: rawId };
}
