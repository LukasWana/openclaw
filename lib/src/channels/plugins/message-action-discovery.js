"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.resolveMessageActionDiscoveryChannelId = resolveMessageActionDiscoveryChannelId;
exports.createMessageActionDiscoveryContext = createMessageActionDiscoveryContext;
exports.resolveCurrentChannelMessageToolDiscoveryAdapter = resolveCurrentChannelMessageToolDiscoveryAdapter;
exports.resolveMessageActionDiscoveryForPlugin = resolveMessageActionDiscoveryForPlugin;
exports.listChannelMessageActions = listChannelMessageActions;
exports.listChannelMessageCapabilities = listChannelMessageCapabilities;
exports.listChannelMessageCapabilitiesForChannel = listChannelMessageCapabilitiesForChannel;
exports.resolveChannelMessageToolSchemaProperties = resolveChannelMessageToolSchemaProperties;
exports.resolveChannelMessageToolMediaSourceParamKeys = resolveChannelMessageToolMediaSourceParamKeys;
exports.channelSupportsMessageCapability = channelSupportsMessageCapability;
exports.channelSupportsMessageCapabilityForChannel = channelSupportsMessageCapabilityForChannel;
const errors_js_1 = require("../../infra/errors.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const registry_js_1 = require("../registry.js");
const index_js_1 = require("./index.js");
const message_tool_api_js_1 = require("./message-tool-api.js");
const loggedMessageActionErrors = new Set();
function resolveMessageActionDiscoveryChannelId(raw) {
    return (0, registry_js_1.normalizeAnyChannelId)(raw) ?? (0, string_coerce_js_1.normalizeOptionalString)(raw);
}
function createMessageActionDiscoveryContext(params) {
    const currentChannelProvider = resolveMessageActionDiscoveryChannelId(params.channel ?? params.currentChannelProvider);
    return {
        cfg: params.cfg ?? {},
        currentChannelId: params.currentChannelId,
        currentChannelProvider,
        currentThreadTs: params.currentThreadTs,
        currentMessageId: params.currentMessageId,
        accountId: params.accountId,
        sessionKey: params.sessionKey,
        sessionId: params.sessionId,
        agentId: params.agentId,
        requesterSenderId: params.requesterSenderId,
        senderIsOwner: params.senderIsOwner,
    };
}
function logMessageActionError(params) {
    const message = (0, errors_js_1.formatErrorMessage)(params.error);
    const key = `${params.pluginId}:${params.operation}:${message}`;
    if (loggedMessageActionErrors.has(key)) {
        return;
    }
    loggedMessageActionErrors.add(key);
    const stack = params.error instanceof Error && params.error.stack ? params.error.stack : null;
    runtime_js_1.defaultRuntime.error?.(`[message-action-discovery] ${params.pluginId}.actions.${params.operation} failed: ${stack ?? message}`);
}
function describeMessageToolSafely(params) {
    try {
        return params.describeMessageTool(params.context) ?? null;
    }
    catch (error) {
        logMessageActionError({
            pluginId: params.pluginId,
            operation: "describeMessageTool",
            error,
        });
        return null;
    }
}
function normalizeToolSchemaContributions(value) {
    if (!value) {
        return [];
    }
    return Array.isArray(value) ? value : [value];
}
function normalizeMessageToolMediaSourceParams(mediaSourceParams, action) {
    if (Array.isArray(mediaSourceParams)) {
        return mediaSourceParams;
    }
    if (!mediaSourceParams || typeof mediaSourceParams !== "object") {
        return [];
    }
    const scopedMediaSourceParams = mediaSourceParams;
    if (action) {
        const scoped = scopedMediaSourceParams[action];
        return Array.isArray(scoped) ? scoped : [];
    }
    return Object.values(scopedMediaSourceParams).flatMap((scoped) => Array.isArray(scoped) ? scoped : []);
}
function resolveCurrentChannelMessageToolDiscoveryAdapter(channel) {
    const channelId = resolveMessageActionDiscoveryChannelId(channel);
    if (!channelId) {
        return null;
    }
    const loadedPlugin = (0, index_js_1.getLoadedChannelPlugin)(channelId);
    if (loadedPlugin?.actions) {
        return {
            pluginId: loadedPlugin.id,
            actions: loadedPlugin.actions,
        };
    }
    const bundledActions = (0, message_tool_api_js_1.resolveBundledChannelMessageToolDiscoveryAdapter)(channelId);
    if (bundledActions) {
        return {
            pluginId: channelId,
            actions: bundledActions,
        };
    }
    const plugin = (0, index_js_1.getChannelPlugin)(channelId);
    if (!plugin?.actions) {
        return null;
    }
    return {
        pluginId: plugin.id,
        actions: plugin.actions,
    };
}
function resolveMessageActionDiscoveryForPlugin(params) {
    const adapter = params.actions;
    if (!adapter) {
        return {
            actions: [],
            capabilities: [],
            schemaContributions: [],
            mediaSourceParams: [],
        };
    }
    const described = describeMessageToolSafely({
        pluginId: params.pluginId,
        context: params.context,
        describeMessageTool: adapter.describeMessageTool,
    });
    return {
        actions: params.includeActions && Array.isArray(described?.actions) ? [...described.actions] : [],
        capabilities: params.includeCapabilities && Array.isArray(described?.capabilities)
            ? described.capabilities
            : [],
        schemaContributions: params.includeSchema
            ? normalizeToolSchemaContributions(described?.schema)
            : [],
        mediaSourceParams: normalizeMessageToolMediaSourceParams(described?.mediaSourceParams, params.action),
    };
}
function listChannelMessageActions(cfg) {
    const actions = new Set(["send", "broadcast"]);
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        for (const action of resolveMessageActionDiscoveryForPlugin({
            pluginId: plugin.id,
            actions: plugin.actions,
            context: { cfg },
            includeActions: true,
        }).actions) {
            actions.add(action);
        }
    }
    return Array.from(actions);
}
function listChannelMessageCapabilities(cfg) {
    const capabilities = new Set();
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        for (const capability of resolveMessageActionDiscoveryForPlugin({
            pluginId: plugin.id,
            actions: plugin.actions,
            context: { cfg },
            includeCapabilities: true,
        }).capabilities) {
            capabilities.add(capability);
        }
    }
    return Array.from(capabilities);
}
function listChannelMessageCapabilitiesForChannel(params) {
    const pluginActions = resolveCurrentChannelMessageToolDiscoveryAdapter(params.channel);
    if (!pluginActions) {
        return [];
    }
    return Array.from(resolveMessageActionDiscoveryForPlugin({
        pluginId: pluginActions.pluginId,
        actions: pluginActions.actions,
        context: createMessageActionDiscoveryContext(params),
        includeCapabilities: true,
    }).capabilities);
}
function mergeToolSchemaProperties(target, source) {
    if (!source) {
        return;
    }
    for (const [name, schema] of Object.entries(source)) {
        if (!(name in target)) {
            target[name] = schema;
        }
    }
}
function resolveChannelMessageToolSchemaProperties(params) {
    const properties = {};
    const currentChannel = resolveMessageActionDiscoveryChannelId(params.channel);
    const discoveryBase = createMessageActionDiscoveryContext(params);
    const seenPluginIds = new Set();
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        if (!plugin.actions) {
            continue;
        }
        seenPluginIds.add(plugin.id);
        for (const contribution of resolveMessageActionDiscoveryForPlugin({
            pluginId: plugin.id,
            actions: plugin.actions,
            context: discoveryBase,
            includeSchema: true,
        }).schemaContributions) {
            const visibility = contribution.visibility ?? "current-channel";
            if (currentChannel) {
                if (visibility === "all-configured" || plugin.id === currentChannel) {
                    mergeToolSchemaProperties(properties, contribution.properties);
                }
                continue;
            }
            mergeToolSchemaProperties(properties, contribution.properties);
        }
    }
    if (currentChannel && !seenPluginIds.has(currentChannel)) {
        const currentActions = resolveCurrentChannelMessageToolDiscoveryAdapter(currentChannel);
        if (currentActions?.actions) {
            for (const contribution of resolveMessageActionDiscoveryForPlugin({
                pluginId: currentActions.pluginId,
                actions: currentActions.actions,
                context: discoveryBase,
                includeSchema: true,
            }).schemaContributions) {
                const visibility = contribution.visibility ?? "current-channel";
                if (visibility === "all-configured" || currentActions.pluginId === currentChannel) {
                    mergeToolSchemaProperties(properties, contribution.properties);
                }
            }
        }
    }
    return properties;
}
function resolveChannelMessageToolMediaSourceParamKeys(params) {
    const pluginActions = resolveCurrentChannelMessageToolDiscoveryAdapter(params.channel);
    if (!pluginActions) {
        return [];
    }
    const described = resolveMessageActionDiscoveryForPlugin({
        pluginId: pluginActions.pluginId,
        actions: pluginActions.actions,
        context: createMessageActionDiscoveryContext(params),
        action: params.action,
        includeSchema: false,
    });
    return Array.from(new Set(described.mediaSourceParams));
}
function channelSupportsMessageCapability(cfg, capability) {
    return listChannelMessageCapabilities(cfg).includes(capability);
}
function channelSupportsMessageCapabilityForChannel(params, capability) {
    return listChannelMessageCapabilitiesForChannel(params).includes(capability);
}
exports.__testing = {
    resetLoggedMessageActionErrors() {
        loggedMessageActionErrors.clear();
    },
};
