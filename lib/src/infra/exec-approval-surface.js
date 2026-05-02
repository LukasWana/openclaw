"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveExecApprovalInitiatingSurfaceState = resolveExecApprovalInitiatingSurfaceState;
exports.supportsNativeExecApprovalClient = supportsNativeExecApprovalClient;
exports.listNativeExecApprovalClientLabels = listNativeExecApprovalClientLabels;
exports.describeNativeExecApprovalClientSetup = describeNativeExecApprovalClientSetup;
const index_js_1 = require("../channels/plugins/index.js");
const config_js_1 = require("../config/config.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
function labelForChannel(channel) {
    if (channel === "tui") {
        return "terminal UI";
    }
    if (channel === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL) {
        return "Web UI";
    }
    return ((0, index_js_1.getChannelPlugin)(channel ?? "")?.meta.label ??
        (channel ? channel[0]?.toUpperCase() + channel.slice(1) : "this platform"));
}
function hasNativeExecApprovalCapability(channel) {
    const capability = (0, index_js_1.resolveChannelApprovalCapability)((0, index_js_1.getChannelPlugin)(channel ?? ""));
    if (!capability?.native) {
        return false;
    }
    return Boolean(capability.getExecInitiatingSurfaceState || capability.getActionAvailabilityState);
}
function resolveExecApprovalInitiatingSurfaceState(params) {
    const channel = (0, message_channel_js_1.normalizeMessageChannel)(params.channel);
    const channelLabel = labelForChannel(channel);
    const accountId = (0, string_coerce_js_1.normalizeOptionalString)(params.accountId);
    if (!channel || channel === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL || channel === "tui") {
        return { kind: "enabled", channel, channelLabel, accountId };
    }
    const cfg = params.cfg ?? (0, config_js_1.loadConfig)();
    const capability = (0, index_js_1.resolveChannelApprovalCapability)((0, index_js_1.getChannelPlugin)(channel));
    const state = capability?.getExecInitiatingSurfaceState?.({
        cfg,
        accountId: params.accountId,
        action: "approve",
    }) ??
        capability?.getActionAvailabilityState?.({
            cfg,
            accountId: params.accountId,
            action: "approve",
            approvalKind: "exec",
        });
    if (state) {
        return { ...state, channel, channelLabel, accountId };
    }
    if ((0, message_channel_js_1.isDeliverableMessageChannel)(channel)) {
        return { kind: "enabled", channel, channelLabel, accountId };
    }
    return { kind: "unsupported", channel, channelLabel, accountId };
}
function supportsNativeExecApprovalClient(channel) {
    const normalized = (0, message_channel_js_1.normalizeMessageChannel)(channel);
    if (!normalized || normalized === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL || normalized === "tui") {
        return true;
    }
    return hasNativeExecApprovalCapability(normalized);
}
function listNativeExecApprovalClientLabels(params) {
    const excludeChannel = (0, message_channel_js_1.normalizeMessageChannel)(params?.excludeChannel);
    return (0, index_js_1.listChannelPlugins)()
        .filter((plugin) => plugin.id !== excludeChannel)
        .filter((plugin) => hasNativeExecApprovalCapability(plugin.id))
        .map((plugin) => (0, string_coerce_js_1.normalizeOptionalString)(plugin.meta.label))
        .filter((label) => Boolean(label))
        .toSorted((a, b) => a.localeCompare(b));
}
function describeNativeExecApprovalClientSetup(params) {
    const channel = (0, message_channel_js_1.normalizeMessageChannel)(params.channel);
    if (!channel || channel === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL || channel === "tui") {
        return null;
    }
    const channelLabel = (0, string_coerce_js_1.normalizeOptionalString)(params.channelLabel) ?? labelForChannel(channel);
    const accountId = (0, string_coerce_js_1.normalizeOptionalString)(params.accountId);
    return ((0, index_js_1.resolveChannelApprovalCapability)((0, index_js_1.getChannelPlugin)(channel))?.describeExecApprovalSetup?.({
        channel,
        channelLabel,
        accountId,
    }) ?? null);
}
