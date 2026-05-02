"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldShowChannelInSetup = shouldShowChannelInSetup;
exports.listManifestInstalledChannelIds = listManifestInstalledChannelIds;
exports.isCatalogChannelInstalled = isCatalogChannelInstalled;
exports.resolveChannelSetupEntries = resolveChannelSetupEntries;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const chat_meta_js_1 = require("../../channels/chat-meta.js");
const exposure_js_1 = require("../../channels/plugins/exposure.js");
const meta_normalization_js_1 = require("../../channels/plugins/meta-normalization.js");
const plugin_auto_enable_js_1 = require("../../config/plugin-auto-enable.js");
const manifest_registry_js_1 = require("../../plugins/manifest-registry.js");
const trusted_catalog_js_1 = require("./trusted-catalog.js");
function shouldShowChannelInSetup(meta) {
    return (0, exposure_js_1.isChannelVisibleInSetup)(meta);
}
function resolveWorkspaceDir(cfg, workspaceDir) {
    return workspaceDir ?? (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
}
function listManifestInstalledChannelIds(params) {
    const resolvedConfig = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
        config: params.cfg,
        env: params.env ?? process.env,
    }).config;
    const workspaceDir = resolveWorkspaceDir(resolvedConfig, params.workspaceDir);
    return new Set((0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: resolvedConfig,
        workspaceDir,
        env: params.env ?? process.env,
    }).plugins.flatMap((plugin) => plugin.channels));
}
function isCatalogChannelInstalled(params) {
    return listManifestInstalledChannelIds(params).has(params.entry.id);
}
function resolveChannelSetupEntries(params) {
    const workspaceDir = resolveWorkspaceDir(params.cfg, params.workspaceDir);
    const manifestInstalledIds = listManifestInstalledChannelIds({
        cfg: params.cfg,
        workspaceDir,
        env: params.env,
    });
    const installedPluginIds = new Set(params.installedPlugins.map((plugin) => plugin.id));
    // Discovery keeps workspace-only install candidates visible, while the
    // installed bucket must still reflect what setup can safely auto-load.
    const installedCatalogEntriesSource = (0, trusted_catalog_js_1.listTrustedChannelPluginCatalogEntries)({
        cfg: params.cfg,
        workspaceDir,
        env: params.env,
    });
    const installableCatalogEntriesSource = (0, trusted_catalog_js_1.listSetupDiscoveryChannelPluginCatalogEntries)({
        cfg: params.cfg,
        workspaceDir,
        env: params.env,
    });
    const installedCatalogEntries = installedCatalogEntriesSource
        .filter((entry) => !installedPluginIds.has(entry.id) &&
        manifestInstalledIds.has(entry.id) &&
        shouldShowChannelInSetup(entry.meta))
        .map((entry) => ({
        ...entry,
        meta: (0, meta_normalization_js_1.normalizeChannelMeta)({
            id: entry.id,
            meta: entry.meta,
        }),
    }));
    const installableCatalogEntries = installableCatalogEntriesSource
        .filter((entry) => !installedPluginIds.has(entry.id) &&
        !manifestInstalledIds.has(entry.id) &&
        shouldShowChannelInSetup(entry.meta))
        .map((entry) => ({
        ...entry,
        meta: (0, meta_normalization_js_1.normalizeChannelMeta)({
            id: entry.id,
            meta: entry.meta,
        }),
    }));
    const metaById = new Map();
    for (const meta of (0, chat_meta_js_1.listChatChannels)()) {
        metaById.set(meta.id, (0, meta_normalization_js_1.normalizeChannelMeta)({
            id: meta.id,
            meta,
        }));
    }
    for (const plugin of params.installedPlugins) {
        metaById.set(plugin.id, (0, meta_normalization_js_1.normalizeChannelMeta)({
            id: plugin.id,
            meta: plugin.meta,
            existing: metaById.get(plugin.id),
        }));
    }
    for (const entry of installedCatalogEntries) {
        if (!metaById.has(entry.id)) {
            metaById.set(entry.id, (0, meta_normalization_js_1.normalizeChannelMeta)({
                id: entry.id,
                meta: entry.meta,
                existing: metaById.get(entry.id),
            }));
        }
    }
    for (const entry of installableCatalogEntries) {
        if (!metaById.has(entry.id)) {
            metaById.set(entry.id, (0, meta_normalization_js_1.normalizeChannelMeta)({
                id: entry.id,
                meta: entry.meta,
                existing: metaById.get(entry.id),
            }));
        }
    }
    return {
        entries: Array.from(metaById, ([id, meta]) => ({
            id: id,
            meta,
        })).filter((entry) => shouldShowChannelInSetup(entry.meta)),
        installedCatalogEntries,
        installableCatalogEntries,
        installedCatalogById: new Map(installedCatalogEntries.map((entry) => [entry.id, entry])),
        installableCatalogById: new Map(installableCatalogEntries.map((entry) => [entry.id, entry])),
    };
}
