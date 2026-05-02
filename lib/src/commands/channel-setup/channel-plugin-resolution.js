"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCatalogChannelEntry = resolveCatalogChannelEntry;
exports.resolveInstallableChannelPlugin = resolveInstallableChannelPlugin;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const catalog_js_1 = require("../../channels/plugins/catalog.js");
const index_js_1 = require("../../channels/plugins/index.js");
const config_state_js_1 = require("../../plugins/config-state.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const clack_prompter_js_1 = require("../../wizard/clack-prompter.js");
const plugin_install_js_1 = require("./plugin-install.js");
function resolveWorkspaceDir(cfg) {
    return (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
}
function resolveResolvedChannelId(params) {
    const normalized = (0, index_js_1.normalizeChannelId)(params.rawChannel);
    if (normalized) {
        return normalized;
    }
    if (!params.catalogEntry) {
        return undefined;
    }
    return (0, index_js_1.normalizeChannelId)(params.catalogEntry.id) ?? params.catalogEntry.id;
}
function resolveCatalogChannelEntry(raw, cfg) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!trimmed) {
        return undefined;
    }
    const workspaceDir = cfg ? resolveWorkspaceDir(cfg) : undefined;
    return (0, catalog_js_1.listChannelPluginCatalogEntries)({ workspaceDir }).find((entry) => {
        if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.id) === trimmed) {
            return true;
        }
        return (entry.meta.aliases ?? []).some((alias) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(alias) === trimmed);
    });
}
function findScopedChannelPlugin(snapshot, channelId) {
    return (snapshot.channels.find((entry) => entry.plugin.id === channelId)?.plugin ??
        snapshot.channelSetups.find((entry) => entry.plugin.id === channelId)?.plugin);
}
function isTrustedWorkspaceChannelCatalogEntry(entry, cfg) {
    if (entry?.origin !== "workspace") {
        return true;
    }
    if (!entry.pluginId) {
        return false;
    }
    const plugins = cfg.plugins;
    if (plugins?.enabled === false) {
        return false;
    }
    const pluginEntry = plugins?.entries?.[entry.pluginId];
    if (pluginEntry?.enabled === false) {
        return false;
    }
    if (plugins?.deny?.length) {
        return (0, config_state_js_1.resolveEnableState)(entry.pluginId, "workspace", (0, config_state_js_1.normalizePluginsConfig)(cfg.plugins))
            .enabled;
    }
    if (plugins?.allow?.includes(entry.pluginId)) {
        return true;
    }
    if (pluginEntry?.enabled === true && !plugins?.allow?.length) {
        return true;
    }
    return (0, config_state_js_1.resolveEnableState)(entry.pluginId, "workspace", (0, config_state_js_1.normalizePluginsConfig)(cfg.plugins))
        .enabled;
}
function resolveTrustedCatalogEntry(params) {
    if (isTrustedWorkspaceChannelCatalogEntry(params.catalogEntry, params.cfg)) {
        return params.catalogEntry;
    }
    if (params.rawChannel) {
        const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.rawChannel);
        if (!trimmed) {
            return undefined;
        }
        return (0, catalog_js_1.listChannelPluginCatalogEntries)({
            workspaceDir: params.workspaceDir,
            excludeWorkspace: true,
        }).find((entry) => {
            if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.id) === trimmed) {
                return true;
            }
            return (entry.meta.aliases ?? []).some((alias) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(alias) === trimmed);
        });
    }
    if (!params.channelId) {
        return undefined;
    }
    return (0, catalog_js_1.getChannelPluginCatalogEntry)(params.channelId, {
        workspaceDir: params.workspaceDir,
        excludeWorkspace: true,
    });
}
function loadScopedChannelPlugin(params) {
    const snapshot = (0, plugin_install_js_1.loadChannelSetupPluginRegistrySnapshotForChannel)({
        cfg: params.cfg,
        runtime: params.runtime,
        channel: params.channelId,
        ...(params.pluginId ? { pluginId: params.pluginId } : {}),
        workspaceDir: params.workspaceDir,
    });
    return findScopedChannelPlugin(snapshot, params.channelId);
}
async function resolveInstallableChannelPlugin(params) {
    const supports = params.supports ?? (() => true);
    let nextCfg = params.cfg;
    const workspaceDir = resolveWorkspaceDir(nextCfg);
    const unresolvedCatalogEntry = (params.rawChannel ? resolveCatalogChannelEntry(params.rawChannel, nextCfg) : undefined) ??
        (params.channelId
            ? (0, catalog_js_1.getChannelPluginCatalogEntry)(params.channelId, {
                workspaceDir,
            })
            : undefined);
    const catalogEntry = resolveTrustedCatalogEntry({
        rawChannel: params.rawChannel,
        channelId: params.channelId,
        cfg: nextCfg,
        workspaceDir,
        catalogEntry: unresolvedCatalogEntry,
    });
    const channelId = params.channelId ??
        resolveResolvedChannelId({
            rawChannel: params.rawChannel,
            catalogEntry,
        });
    if (!channelId) {
        return {
            cfg: nextCfg,
            catalogEntry,
            configChanged: false,
        };
    }
    const existing = (0, index_js_1.getChannelPlugin)(channelId);
    if (existing && supports(existing)) {
        return {
            cfg: nextCfg,
            channelId,
            plugin: existing,
            catalogEntry,
            configChanged: false,
        };
    }
    const resolvedPluginId = catalogEntry?.pluginId;
    if (catalogEntry) {
        const scoped = loadScopedChannelPlugin({
            cfg: nextCfg,
            runtime: params.runtime,
            channelId,
            pluginId: resolvedPluginId,
            workspaceDir,
        });
        if (scoped && supports(scoped)) {
            return {
                cfg: nextCfg,
                channelId,
                plugin: scoped,
                catalogEntry,
                configChanged: false,
            };
        }
        if (params.allowInstall !== false) {
            const installResult = await (0, plugin_install_js_1.ensureChannelSetupPluginInstalled)({
                cfg: nextCfg,
                entry: catalogEntry,
                prompter: params.prompter ?? (0, clack_prompter_js_1.createClackPrompter)(),
                runtime: params.runtime,
                workspaceDir,
            });
            nextCfg = installResult.cfg;
            const installedPluginId = installResult.pluginId ?? resolvedPluginId;
            const installedPlugin = installResult.installed
                ? loadScopedChannelPlugin({
                    cfg: nextCfg,
                    runtime: params.runtime,
                    channelId,
                    pluginId: installedPluginId,
                    workspaceDir: resolveWorkspaceDir(nextCfg),
                })
                : undefined;
            return {
                cfg: nextCfg,
                channelId,
                plugin: installedPlugin ?? existing,
                catalogEntry: installedPluginId && catalogEntry.pluginId !== installedPluginId
                    ? { ...catalogEntry, pluginId: installedPluginId }
                    : catalogEntry,
                configChanged: nextCfg !== params.cfg,
            };
        }
    }
    return {
        cfg: nextCfg,
        channelId,
        plugin: existing,
        catalogEntry,
        configChanged: false,
    };
}
