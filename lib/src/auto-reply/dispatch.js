"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withReplyDispatcher = void 0;
exports.dispatchInboundMessage = dispatchInboundMessage;
exports.dispatchInboundMessageWithBufferedDispatcher = dispatchInboundMessageWithBufferedDispatcher;
exports.dispatchInboundMessageWithDispatcher = dispatchInboundMessageWithDispatcher;
const dispatch_dispatcher_js_1 = require("./dispatch-dispatcher.js");
const dispatch_from_config_js_1 = require("./reply/dispatch-from-config.js");
const inbound_context_js_1 = require("./reply/inbound-context.js");
const reply_dispatcher_js_1 = require("./reply/reply-dispatcher.js");
var dispatch_dispatcher_js_2 = require("./dispatch-dispatcher.js");
Object.defineProperty(exports, "withReplyDispatcher", { enumerable: true, get: function () { return dispatch_dispatcher_js_2.withReplyDispatcher; } });
async function dispatchInboundMessage(params) {
    const finalized = (0, inbound_context_js_1.finalizeInboundContext)(params.ctx);
    return await (0, dispatch_dispatcher_js_1.withReplyDispatcher)({
        dispatcher: params.dispatcher,
        run: () => (0, dispatch_from_config_js_1.dispatchReplyFromConfig)({
            ctx: finalized,
            cfg: params.cfg,
            dispatcher: params.dispatcher,
            replyOptions: params.replyOptions,
            replyResolver: params.replyResolver,
        }),
    });
}
async function dispatchInboundMessageWithBufferedDispatcher(params) {
    const { dispatcher, replyOptions, markDispatchIdle, markRunComplete } = (0, reply_dispatcher_js_1.createReplyDispatcherWithTyping)(params.dispatcherOptions);
    try {
        return await dispatchInboundMessage({
            ctx: params.ctx,
            cfg: params.cfg,
            dispatcher,
            replyResolver: params.replyResolver,
            replyOptions: {
                ...params.replyOptions,
                ...replyOptions,
            },
        });
    }
    finally {
        markRunComplete();
        markDispatchIdle();
    }
}
async function dispatchInboundMessageWithDispatcher(params) {
    const dispatcher = (0, reply_dispatcher_js_1.createReplyDispatcher)(params.dispatcherOptions);
    return await dispatchInboundMessage({
        ctx: params.ctx,
        cfg: params.cfg,
        dispatcher,
        replyResolver: params.replyResolver,
        replyOptions: params.replyOptions,
    });
}
