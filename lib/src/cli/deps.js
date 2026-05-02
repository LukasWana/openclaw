"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDefaultDeps = createDefaultDeps;
exports.createOutboundSendDeps = createOutboundSendDeps;
const index_js_1 = require("../channels/plugins/index.js");
const lazy_runtime_js_1 = require("../shared/lazy-runtime.js");
const outbound_send_mapping_js_1 = require("./outbound-send-mapping.js");
const channel_outbound_send_js_1 = require("./send-runtime/channel-outbound-send.js");
// Per-channel module caches for lazy loading.
const senderCache = new Map();
/**
 * Create a lazy-loading send function proxy for a channel.
 * The channel's module is loaded on first call and cached for reuse.
 */
function createLazySender(channelId, loader) {
    const loadRuntimeSend = (0, lazy_runtime_js_1.createLazyRuntimeSurface)(loader, ({ runtimeSend }) => runtimeSend);
    return async (...args) => {
        let cached = senderCache.get(channelId);
        if (!cached) {
            cached = loadRuntimeSend();
            senderCache.set(channelId, cached);
        }
        const runtimeSend = await cached;
        return await runtimeSend.sendMessage(...args);
    };
}
function createDefaultDeps() {
    // Keep the default dependency barrel limited to lazy senders so callers that
    // only need outbound deps do not pull channel runtime boundaries on import.
    const deps = {};
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        deps[plugin.id] = createLazySender(plugin.id, async () => ({
            runtimeSend: (0, channel_outbound_send_js_1.createChannelOutboundRuntimeSend)({
                channelId: plugin.id,
                unavailableMessage: `${plugin.meta.label ?? plugin.id} outbound adapter is unavailable.`,
            }),
        }));
    }
    return deps;
}
function createOutboundSendDeps(deps) {
    return (0, outbound_send_mapping_js_1.createOutboundSendDepsFromCliSource)(deps);
}
