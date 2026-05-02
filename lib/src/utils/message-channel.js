"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeGatewayClientMode = exports.normalizeGatewayClientName = exports.GATEWAY_CLIENT_MODES = exports.GATEWAY_CLIENT_NAMES = exports.INTERNAL_MESSAGE_CHANNEL = exports.resolveMessageChannel = exports.resolveGatewayMessageChannel = exports.normalizeMessageChannel = exports.listGatewayMessageChannels = exports.listGatewayAgentChannelValues = exports.listGatewayAgentChannelAliases = exports.listDeliverableMessageChannels = exports.isGatewayMessageChannel = exports.isDeliverableMessageChannel = void 0;
exports.isGatewayCliClient = isGatewayCliClient;
exports.isOperatorUiClient = isOperatorUiClient;
exports.isBrowserOperatorUiClient = isBrowserOperatorUiClient;
exports.isInternalMessageChannel = isInternalMessageChannel;
exports.isWebchatClient = isWebchatClient;
exports.isMarkdownCapableMessageChannel = isMarkdownCapableMessageChannel;
const chat_meta_js_1 = require("../channels/chat-meta.js");
const registry_js_1 = require("../channels/registry.js");
const client_info_js_1 = require("../gateway/protocol/client-info.js");
Object.defineProperty(exports, "GATEWAY_CLIENT_MODES", { enumerable: true, get: function () { return client_info_js_1.GATEWAY_CLIENT_MODES; } });
Object.defineProperty(exports, "GATEWAY_CLIENT_NAMES", { enumerable: true, get: function () { return client_info_js_1.GATEWAY_CLIENT_NAMES; } });
Object.defineProperty(exports, "normalizeGatewayClientMode", { enumerable: true, get: function () { return client_info_js_1.normalizeGatewayClientMode; } });
Object.defineProperty(exports, "normalizeGatewayClientName", { enumerable: true, get: function () { return client_info_js_1.normalizeGatewayClientName; } });
var message_channel_normalize_js_1 = require("./message-channel-normalize.js");
Object.defineProperty(exports, "isDeliverableMessageChannel", { enumerable: true, get: function () { return message_channel_normalize_js_1.isDeliverableMessageChannel; } });
Object.defineProperty(exports, "isGatewayMessageChannel", { enumerable: true, get: function () { return message_channel_normalize_js_1.isGatewayMessageChannel; } });
Object.defineProperty(exports, "listDeliverableMessageChannels", { enumerable: true, get: function () { return message_channel_normalize_js_1.listDeliverableMessageChannels; } });
Object.defineProperty(exports, "listGatewayAgentChannelAliases", { enumerable: true, get: function () { return message_channel_normalize_js_1.listGatewayAgentChannelAliases; } });
Object.defineProperty(exports, "listGatewayAgentChannelValues", { enumerable: true, get: function () { return message_channel_normalize_js_1.listGatewayAgentChannelValues; } });
Object.defineProperty(exports, "listGatewayMessageChannels", { enumerable: true, get: function () { return message_channel_normalize_js_1.listGatewayMessageChannels; } });
Object.defineProperty(exports, "normalizeMessageChannel", { enumerable: true, get: function () { return message_channel_normalize_js_1.normalizeMessageChannel; } });
Object.defineProperty(exports, "resolveGatewayMessageChannel", { enumerable: true, get: function () { return message_channel_normalize_js_1.resolveGatewayMessageChannel; } });
Object.defineProperty(exports, "resolveMessageChannel", { enumerable: true, get: function () { return message_channel_normalize_js_1.resolveMessageChannel; } });
var message_channel_constants_js_1 = require("./message-channel-constants.js");
Object.defineProperty(exports, "INTERNAL_MESSAGE_CHANNEL", { enumerable: true, get: function () { return message_channel_constants_js_1.INTERNAL_MESSAGE_CHANNEL; } });
const message_channel_constants_js_2 = require("./message-channel-constants.js");
const message_channel_normalize_js_2 = require("./message-channel-normalize.js");
function isGatewayCliClient(client) {
    return (0, client_info_js_1.normalizeGatewayClientMode)(client?.mode) === client_info_js_1.GATEWAY_CLIENT_MODES.CLI;
}
function isOperatorUiClient(client) {
    const clientId = (0, client_info_js_1.normalizeGatewayClientName)(client?.id);
    return clientId === client_info_js_1.GATEWAY_CLIENT_NAMES.CONTROL_UI || clientId === client_info_js_1.GATEWAY_CLIENT_NAMES.TUI;
}
function isBrowserOperatorUiClient(client) {
    const clientId = (0, client_info_js_1.normalizeGatewayClientName)(client?.id);
    return clientId === client_info_js_1.GATEWAY_CLIENT_NAMES.CONTROL_UI;
}
function isInternalMessageChannel(raw) {
    return (0, message_channel_normalize_js_2.normalizeMessageChannel)(raw) === message_channel_constants_js_2.INTERNAL_MESSAGE_CHANNEL;
}
function isWebchatClient(client) {
    const mode = (0, client_info_js_1.normalizeGatewayClientMode)(client?.mode);
    if (mode === client_info_js_1.GATEWAY_CLIENT_MODES.WEBCHAT) {
        return true;
    }
    return (0, client_info_js_1.normalizeGatewayClientName)(client?.id) === client_info_js_1.GATEWAY_CLIENT_NAMES.WEBCHAT_UI;
}
function isMarkdownCapableMessageChannel(raw) {
    const channel = (0, message_channel_normalize_js_2.normalizeMessageChannel)(raw);
    if (!channel) {
        return false;
    }
    if (channel === message_channel_constants_js_2.INTERNAL_MESSAGE_CHANNEL || channel === "tui") {
        return true;
    }
    const builtInChannel = (0, registry_js_1.normalizeChatChannelId)(channel);
    if (builtInChannel) {
        return (0, chat_meta_js_1.getChatChannelMeta)(builtInChannel).markdownCapable === true;
    }
    return (0, registry_js_1.getRegisteredChannelPluginMeta)(channel)?.markdownCapable === true;
}
