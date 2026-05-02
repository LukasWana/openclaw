"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createChannelOutboundRuntimeSend = createChannelOutboundRuntimeSend;
const load_js_1 = require("../../channels/plugins/outbound/load.js");
const config_js_1 = require("../../config/config.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveRuntimeThreadId(opts) {
    return opts.messageThreadId ?? opts.threadId ?? undefined;
}
function resolveRuntimeReplyToId(opts) {
    const raw = opts.replyToMessageId ?? opts.replyToId;
    return raw == null ? undefined : (0, string_coerce_js_1.normalizeOptionalString)(String(raw));
}
function createChannelOutboundRuntimeSend(params) {
    return {
        sendMessage: async (to, text, opts = {}) => {
            const outbound = await (0, load_js_1.loadChannelOutboundAdapter)(params.channelId);
            const threadId = resolveRuntimeThreadId(opts);
            const replyToId = resolveRuntimeReplyToId(opts);
            const buildContext = () => ({
                cfg: opts.cfg ?? (0, config_js_1.loadConfig)(),
                to,
                text,
                mediaUrl: opts.mediaUrl,
                mediaAccess: opts.mediaAccess,
                mediaLocalRoots: opts.mediaLocalRoots,
                mediaReadFile: opts.mediaReadFile,
                accountId: opts.accountId,
                threadId,
                replyToId,
                silent: opts.silent,
                forceDocument: opts.forceDocument,
                gifPlayback: opts.gifPlayback,
                gatewayClientScopes: opts.gatewayClientScopes,
            });
            const hasMedia = Boolean(opts.mediaUrl);
            if (hasMedia && outbound?.sendMedia) {
                return await outbound.sendMedia(buildContext());
            }
            if (!outbound?.sendText) {
                throw new Error(params.unavailableMessage);
            }
            return await outbound.sendText(buildContext());
        },
    };
}
