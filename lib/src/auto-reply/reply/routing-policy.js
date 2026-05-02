"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveReplyRoutingDecision = resolveReplyRoutingDecision;
const message_channel_js_1 = require("../../utils/message-channel.js");
function resolveReplyRoutingDecision(params) {
    const originatingChannel = (0, message_channel_js_1.normalizeMessageChannel)(params.originatingChannel);
    const providerChannel = (0, message_channel_js_1.normalizeMessageChannel)(params.provider);
    const surfaceChannel = (0, message_channel_js_1.normalizeMessageChannel)(params.surface);
    const currentSurface = providerChannel ?? surfaceChannel;
    const isInternalWebchatTurn = currentSurface === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL &&
        (surfaceChannel === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL || !surfaceChannel) &&
        params.explicitDeliverRoute !== true;
    const shouldRouteToOriginating = Boolean(!params.suppressDirectUserDelivery &&
        !isInternalWebchatTurn &&
        params.isRoutableChannel(originatingChannel) &&
        params.originatingTo &&
        originatingChannel !== currentSurface);
    return {
        originatingChannel,
        currentSurface,
        isInternalWebchatTurn,
        shouldRouteToOriginating,
        shouldSuppressTyping: params.suppressDirectUserDelivery === true ||
            shouldRouteToOriginating ||
            originatingChannel === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
    };
}
