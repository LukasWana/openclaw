"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listGatewayAgentChannelValues = exports.listGatewayAgentChannelAliases = exports.listGatewayMessageChannels = exports.listDeliverableMessageChannels = void 0;
exports.normalizeMessageChannel = normalizeMessageChannel;
exports.isGatewayMessageChannel = isGatewayMessageChannel;
exports.isDeliverableMessageChannel = isDeliverableMessageChannel;
exports.resolveGatewayMessageChannel = resolveGatewayMessageChannel;
exports.resolveMessageChannel = resolveMessageChannel;
const ids_js_1 = require("../channels/ids.js");
const registry_js_1 = require("../channels/registry.js");
const message_channel_constants_js_1 = require("./message-channel-constants.js");
const message_channel_core_js_1 = require("./message-channel-core.js");
function normalizeMessageChannel(raw) {
    return (0, message_channel_core_js_1.normalizeMessageChannel)(raw);
}
const listPluginChannelIds = () => {
    return (0, registry_js_1.listRegisteredChannelPluginIds)();
};
const listPluginChannelAliases = () => {
    return (0, registry_js_1.listRegisteredChannelPluginAliases)();
};
const listDeliverableMessageChannels = () => Array.from(new Set([...ids_js_1.CHANNEL_IDS, ...listPluginChannelIds()]));
exports.listDeliverableMessageChannels = listDeliverableMessageChannels;
const listGatewayMessageChannels = () => [
    ...(0, exports.listDeliverableMessageChannels)(),
    message_channel_constants_js_1.INTERNAL_MESSAGE_CHANNEL,
];
exports.listGatewayMessageChannels = listGatewayMessageChannels;
const listGatewayAgentChannelAliases = () => Array.from(new Set([...(0, ids_js_1.listChatChannelAliases)(), ...listPluginChannelAliases()]));
exports.listGatewayAgentChannelAliases = listGatewayAgentChannelAliases;
const listGatewayAgentChannelValues = () => Array.from(new Set([...(0, exports.listGatewayMessageChannels)(), "last", ...(0, exports.listGatewayAgentChannelAliases)()]));
exports.listGatewayAgentChannelValues = listGatewayAgentChannelValues;
function isGatewayMessageChannel(value) {
    return (0, exports.listGatewayMessageChannels)().includes(value);
}
function isDeliverableMessageChannel(value) {
    return (0, exports.listDeliverableMessageChannels)().includes(value);
}
function resolveGatewayMessageChannel(raw) {
    const normalized = normalizeMessageChannel(raw);
    if (!normalized) {
        return undefined;
    }
    return isGatewayMessageChannel(normalized) ? normalized : undefined;
}
function resolveMessageChannel(primary, fallback) {
    return normalizeMessageChannel(primary) ?? normalizeMessageChannel(fallback);
}
