"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.listConfiguredMessageChannels = listConfiguredMessageChannels;
exports.resolveMessageChannelSelection = resolveMessageChannelSelection;
const index_js_1 = require("../../channels/plugins/index.js");
const runtime_js_1 = require("../../runtime.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const errors_js_1 = require("../errors.js");
const channel_resolution_js_1 = require("./channel-resolution.js");
const getMessageChannels = () => (0, message_channel_js_1.listDeliverableMessageChannels)();
function isKnownChannel(value) {
    return getMessageChannels().includes(value);
}
function resolveKnownChannel(value) {
    const normalized = (0, message_channel_js_1.normalizeMessageChannel)(value);
    if (!normalized) {
        return undefined;
    }
    if (!(0, message_channel_js_1.isDeliverableMessageChannel)(normalized)) {
        return undefined;
    }
    if (!isKnownChannel(normalized)) {
        return undefined;
    }
    return normalized;
}
function resolveAvailableKnownChannel(params) {
    const normalized = resolveKnownChannel(params.value);
    if (!normalized) {
        return undefined;
    }
    return (0, channel_resolution_js_1.resolveOutboundChannelPlugin)({
        channel: normalized,
        cfg: params.cfg,
    })
        ? normalized
        : undefined;
}
function isAccountEnabled(account) {
    if (!account || typeof account !== "object") {
        return true;
    }
    const enabled = account.enabled;
    return enabled !== false;
}
const loggedChannelSelectionErrors = new Set();
function logChannelSelectionError(params) {
    const message = (0, errors_js_1.formatErrorMessage)(params.error);
    const key = `${params.pluginId}:${params.accountId}:${params.operation}:${message}`;
    if (loggedChannelSelectionErrors.has(key)) {
        return;
    }
    loggedChannelSelectionErrors.add(key);
    runtime_js_1.defaultRuntime.error?.(`[channel-selection] ${params.pluginId}(${params.accountId}) ${params.operation} failed: ${message}`);
}
async function isPluginConfigured(plugin, cfg) {
    const accountIds = plugin.config.listAccountIds(cfg);
    if (accountIds.length === 0) {
        return false;
    }
    for (const accountId of accountIds) {
        let account;
        try {
            account = plugin.config.resolveAccount(cfg, accountId);
        }
        catch (error) {
            logChannelSelectionError({
                pluginId: plugin.id,
                accountId,
                operation: "resolveAccount",
                error,
            });
            continue;
        }
        const enabled = plugin.config.isEnabled
            ? plugin.config.isEnabled(account, cfg)
            : isAccountEnabled(account);
        if (!enabled) {
            continue;
        }
        if (!plugin.config.isConfigured) {
            return true;
        }
        let configured = false;
        try {
            configured = await plugin.config.isConfigured(account, cfg);
        }
        catch (error) {
            logChannelSelectionError({
                pluginId: plugin.id,
                accountId,
                operation: "isConfigured",
                error,
            });
            continue;
        }
        if (configured) {
            return true;
        }
    }
    return false;
}
async function listConfiguredMessageChannels(cfg) {
    const channels = [];
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        if (!isKnownChannel(plugin.id)) {
            continue;
        }
        if (await isPluginConfigured(plugin, cfg)) {
            channels.push(plugin.id);
        }
    }
    return channels;
}
async function resolveMessageChannelSelection(params) {
    const normalized = (0, message_channel_js_1.normalizeMessageChannel)(params.channel);
    if (normalized) {
        const availableExplicit = resolveAvailableKnownChannel({
            cfg: params.cfg,
            value: normalized,
        });
        if (!availableExplicit) {
            const fallback = resolveAvailableKnownChannel({
                cfg: params.cfg,
                value: params.fallbackChannel,
            });
            if (fallback) {
                return {
                    channel: fallback,
                    configured: [],
                    source: "tool-context-fallback",
                };
            }
            if (!isKnownChannel(normalized)) {
                throw new Error(`Unknown channel: ${normalized}`);
            }
            throw new Error(`Channel is unavailable: ${normalized}`);
        }
        return {
            channel: availableExplicit,
            configured: [],
            source: "explicit",
        };
    }
    const fallback = resolveAvailableKnownChannel({
        cfg: params.cfg,
        value: params.fallbackChannel,
    });
    if (fallback) {
        return {
            channel: fallback,
            configured: [],
            source: "tool-context-fallback",
        };
    }
    const configured = await listConfiguredMessageChannels(params.cfg);
    if (configured.length === 1) {
        return { channel: configured[0], configured, source: "single-configured" };
    }
    if (configured.length === 0) {
        throw new Error("Channel is required (no configured channels detected).");
    }
    throw new Error(`Channel is required when multiple channels are configured: ${configured.join(", ")}`);
}
exports.__testing = {
    resetLoggedChannelSelectionErrors() {
        loggedChannelSelectionErrors.clear();
    },
};
