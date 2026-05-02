"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetOutboundChannelResolutionStateForTest = resetOutboundChannelResolutionStateForTest;
exports.normalizeDeliverableOutboundChannel = normalizeDeliverableOutboundChannel;
exports.resolveOutboundChannelPlugin = resolveOutboundChannelPlugin;
const index_js_1 = require("../../channels/plugins/index.js");
const runtime_js_1 = require("../../plugins/runtime.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const channel_bootstrap_runtime_js_1 = require("./channel-bootstrap.runtime.js");
function resetOutboundChannelResolutionStateForTest() {
    (0, channel_bootstrap_runtime_js_1.resetOutboundChannelBootstrapStateForTests)();
}
function normalizeDeliverableOutboundChannel(raw) {
    const normalized = (0, message_channel_js_1.normalizeMessageChannel)(raw);
    if (!normalized || !(0, message_channel_js_1.isDeliverableMessageChannel)(normalized)) {
        return undefined;
    }
    return normalized;
}
function maybeBootstrapChannelPlugin(params) {
    (0, channel_bootstrap_runtime_js_1.bootstrapOutboundChannelPlugin)(params);
}
function resolveDirectFromActiveRegistry(channel) {
    const activeRegistry = (0, runtime_js_1.getActivePluginRegistry)();
    if (!activeRegistry) {
        return undefined;
    }
    for (const entry of activeRegistry.channels) {
        const plugin = entry?.plugin;
        if (plugin?.id === channel) {
            return plugin;
        }
    }
    return undefined;
}
function resolveOutboundChannelPlugin(params) {
    const normalized = normalizeDeliverableOutboundChannel(params.channel);
    if (!normalized) {
        return undefined;
    }
    const resolveLoaded = () => (0, index_js_1.getLoadedChannelPlugin)(normalized);
    const resolve = () => (0, index_js_1.getChannelPlugin)(normalized);
    const current = resolveLoaded();
    if (current) {
        return current;
    }
    const directCurrent = resolveDirectFromActiveRegistry(normalized);
    if (directCurrent) {
        return directCurrent;
    }
    maybeBootstrapChannelPlugin({ channel: normalized, cfg: params.cfg });
    return resolveLoaded() ?? resolveDirectFromActiveRegistry(normalized) ?? resolve();
}
