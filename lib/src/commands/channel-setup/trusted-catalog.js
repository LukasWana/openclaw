"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTrustedChannelPluginCatalogEntry = getTrustedChannelPluginCatalogEntry;
exports.listTrustedChannelPluginCatalogEntries = listTrustedChannelPluginCatalogEntries;
exports.listSetupDiscoveryChannelPluginCatalogEntries = listSetupDiscoveryChannelPluginCatalogEntries;
const catalog_js_1 = require("../../channels/plugins/catalog.js");
const plugin_auto_enable_js_1 = require("../../config/plugin-auto-enable.js");
const config_state_js_1 = require("../../plugins/config-state.js");
function resolveEffectiveTrustConfig(cfg, env) {
    return (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
        config: cfg,
        env: env ?? process.env,
    }).config;
}
function isTrustedWorkspaceChannelCatalogEntry(entry, cfg, env) {
    if (entry?.origin !== "workspace") {
        return true;
    }
    if (!entry.pluginId) {
        return false;
    }
    const effectiveConfig = resolveEffectiveTrustConfig(cfg, env);
    return (0, config_state_js_1.resolveEnableState)(entry.pluginId, "workspace", (0, config_state_js_1.normalizePluginsConfig)(effectiveConfig.plugins)).enabled;
}
function getTrustedChannelPluginCatalogEntry(channelId, params) {
    const candidate = (0, catalog_js_1.getChannelPluginCatalogEntry)(channelId, {
        workspaceDir: params.workspaceDir,
    });
    if (isTrustedWorkspaceChannelCatalogEntry(candidate, params.cfg, params.env)) {
        return candidate;
    }
    return (0, catalog_js_1.getChannelPluginCatalogEntry)(channelId, {
        workspaceDir: params.workspaceDir,
        excludeWorkspace: true,
    });
}
function listTrustedChannelPluginCatalogEntries(params) {
    const unfiltered = (0, catalog_js_1.listChannelPluginCatalogEntries)({
        workspaceDir: params.workspaceDir,
    });
    const fallbackById = new Map((0, catalog_js_1.listChannelPluginCatalogEntries)({
        workspaceDir: params.workspaceDir,
        excludeWorkspace: true,
    }).map((entry) => [entry.id, entry]));
    return unfiltered.flatMap((entry) => {
        if (isTrustedWorkspaceChannelCatalogEntry(entry, params.cfg, params.env)) {
            return [entry];
        }
        const fallback = fallbackById.get(entry.id);
        return fallback ? [fallback] : [];
    });
}
function listSetupDiscoveryChannelPluginCatalogEntries(params) {
    const unfiltered = (0, catalog_js_1.listChannelPluginCatalogEntries)({
        workspaceDir: params.workspaceDir,
    });
    const fallbackById = new Map((0, catalog_js_1.listChannelPluginCatalogEntries)({
        workspaceDir: params.workspaceDir,
        excludeWorkspace: true,
    }).map((entry) => [entry.id, entry]));
    return unfiltered.flatMap((entry) => {
        if (isTrustedWorkspaceChannelCatalogEntry(entry, params.cfg, params.env)) {
            return [entry];
        }
        const fallback = fallbackById.get(entry.id);
        return fallback ? [fallback] : [entry];
    });
}
