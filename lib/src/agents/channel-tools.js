"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.getChannelAgentToolMeta = getChannelAgentToolMeta;
exports.copyChannelAgentToolMeta = copyChannelAgentToolMeta;
exports.listChannelSupportedActions = listChannelSupportedActions;
exports.listAllChannelSupportedActions = listAllChannelSupportedActions;
exports.listChannelAgentTools = listChannelAgentTools;
exports.resolveChannelMessageToolHints = resolveChannelMessageToolHints;
exports.resolveChannelMessageToolCapabilities = resolveChannelMessageToolCapabilities;
exports.resolveChannelReactionGuidance = resolveChannelReactionGuidance;
const index_js_1 = require("../channels/plugins/index.js");
const message_action_discovery_js_1 = require("../channels/plugins/message-action-discovery.js");
const registry_js_1 = require("../channels/registry.js");
const channelAgentToolMeta = new WeakMap();
function getChannelAgentToolMeta(tool) {
    return channelAgentToolMeta.get(tool);
}
function copyChannelAgentToolMeta(source, target) {
    const meta = channelAgentToolMeta.get(source);
    if (meta) {
        channelAgentToolMeta.set(target, meta);
    }
}
/**
 * Get the list of supported message actions for a specific channel.
 * Returns an empty array if channel is not found or has no actions configured.
 */
function listChannelSupportedActions(params) {
    const channelId = (0, message_action_discovery_js_1.resolveMessageActionDiscoveryChannelId)(params.channel);
    if (!channelId) {
        return [];
    }
    const pluginActions = (0, message_action_discovery_js_1.resolveCurrentChannelMessageToolDiscoveryAdapter)(channelId);
    if (!pluginActions?.actions) {
        return [];
    }
    return (0, message_action_discovery_js_1.resolveMessageActionDiscoveryForPlugin)({
        pluginId: pluginActions.pluginId,
        actions: pluginActions.actions,
        context: (0, message_action_discovery_js_1.createMessageActionDiscoveryContext)(params),
        includeActions: true,
    }).actions;
}
/**
 * Get the list of all supported message actions across all configured channels.
 */
function listAllChannelSupportedActions(params) {
    const actions = new Set();
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        const channelActions = (0, message_action_discovery_js_1.resolveMessageActionDiscoveryForPlugin)({
            pluginId: plugin.id,
            actions: plugin.actions,
            context: (0, message_action_discovery_js_1.createMessageActionDiscoveryContext)({
                ...params,
                currentChannelProvider: plugin.id,
            }),
            includeActions: true,
        }).actions;
        for (const action of channelActions) {
            actions.add(action);
        }
    }
    return Array.from(actions);
}
function listChannelAgentTools(params) {
    // Channel docking: aggregate channel-owned tools (login, etc.).
    const tools = [];
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        const entry = plugin.agentTools;
        if (!entry) {
            continue;
        }
        const resolved = typeof entry === "function" ? entry(params) : entry;
        if (Array.isArray(resolved)) {
            for (const tool of resolved) {
                channelAgentToolMeta.set(tool, { channelId: plugin.id });
            }
            tools.push(...resolved);
        }
    }
    return tools;
}
function resolveChannelMessageToolHints(params) {
    const channelId = (0, registry_js_1.normalizeAnyChannelId)(params.channel);
    if (!channelId) {
        return [];
    }
    const resolve = (0, index_js_1.getChannelPlugin)(channelId)?.agentPrompt?.messageToolHints;
    if (!resolve) {
        return [];
    }
    const cfg = params.cfg ?? {};
    return (resolve({ cfg, accountId: params.accountId }) ?? [])
        .map((entry) => entry.trim())
        .filter(Boolean);
}
function resolveChannelMessageToolCapabilities(params) {
    const channelId = (0, registry_js_1.normalizeAnyChannelId)(params.channel);
    if (!channelId) {
        return [];
    }
    const resolve = (0, index_js_1.getChannelPlugin)(channelId)?.agentPrompt?.messageToolCapabilities;
    if (!resolve) {
        return [];
    }
    const cfg = params.cfg ?? {};
    return (resolve({ cfg, accountId: params.accountId }) ?? [])
        .map((entry) => entry.trim())
        .filter(Boolean);
}
function resolveChannelReactionGuidance(params) {
    const channelId = (0, registry_js_1.normalizeAnyChannelId)(params.channel);
    if (!channelId) {
        return undefined;
    }
    const resolve = (0, index_js_1.getChannelPlugin)(channelId)?.agentPrompt?.reactionGuidance;
    if (!resolve) {
        return undefined;
    }
    const cfg = params.cfg ?? {};
    const resolved = resolve({ cfg, accountId: params.accountId });
    if (!resolved?.level) {
        return undefined;
    }
    return {
        level: resolved.level,
        channel: resolved.channelLabel?.trim() || channelId,
    };
}
exports.__testing = {
    resetLoggedListActionErrors() {
        message_action_discovery_js_1.__testing.resetLoggedMessageActionErrors();
    },
};
