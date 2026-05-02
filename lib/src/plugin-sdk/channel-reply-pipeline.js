"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTypingCallbacks = exports.createReplyPrefixOptions = exports.createReplyPrefixContext = void 0;
exports.createChannelReplyPipeline = createChannelReplyPipeline;
const index_js_1 = require("../channels/plugins/index.js");
const reply_prefix_js_1 = require("../channels/reply-prefix.js");
Object.defineProperty(exports, "createReplyPrefixContext", { enumerable: true, get: function () { return reply_prefix_js_1.createReplyPrefixContext; } });
Object.defineProperty(exports, "createReplyPrefixOptions", { enumerable: true, get: function () { return reply_prefix_js_1.createReplyPrefixOptions; } });
const typing_js_1 = require("../channels/typing.js");
Object.defineProperty(exports, "createTypingCallbacks", { enumerable: true, get: function () { return typing_js_1.createTypingCallbacks; } });
function createChannelReplyPipeline(params) {
    const channelId = params.channel
        ? ((0, index_js_1.normalizeChannelId)(params.channel) ?? params.channel)
        : undefined;
    let plugin;
    let pluginTransformResolved = false;
    const resolvePluginTransform = () => {
        if (pluginTransformResolved) {
            return plugin?.messaging?.transformReplyPayload;
        }
        pluginTransformResolved = true;
        plugin = channelId ? (0, index_js_1.getChannelPlugin)(channelId) : undefined;
        return plugin?.messaging?.transformReplyPayload;
    };
    const transformReplyPayload = params.transformReplyPayload
        ? params.transformReplyPayload
        : channelId
            ? (payload) => resolvePluginTransform()?.({
                payload,
                cfg: params.cfg,
                accountId: params.accountId,
            }) ?? payload
            : undefined;
    return {
        ...(0, reply_prefix_js_1.createReplyPrefixOptions)({
            cfg: params.cfg,
            agentId: params.agentId,
            channel: params.channel,
            accountId: params.accountId,
        }),
        ...(transformReplyPayload ? { transformReplyPayload } : {}),
        ...(params.typingCallbacks
            ? { typingCallbacks: params.typingCallbacks }
            : params.typing
                ? { typingCallbacks: (0, typing_js_1.createTypingCallbacks)(params.typing) }
                : {}),
    };
}
