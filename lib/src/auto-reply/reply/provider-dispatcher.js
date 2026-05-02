"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dispatchReplyWithDispatcher = exports.dispatchReplyWithBufferedBlockDispatcher = void 0;
const dispatch_js_1 = require("../dispatch.js");
const dispatchReplyWithBufferedBlockDispatcher = async (params) => {
    return await (0, dispatch_js_1.dispatchInboundMessageWithBufferedDispatcher)({
        ctx: params.ctx,
        cfg: params.cfg,
        dispatcherOptions: params.dispatcherOptions,
        replyResolver: params.replyResolver,
        replyOptions: params.replyOptions,
    });
};
exports.dispatchReplyWithBufferedBlockDispatcher = dispatchReplyWithBufferedBlockDispatcher;
const dispatchReplyWithDispatcher = async (params) => {
    return await (0, dispatch_js_1.dispatchInboundMessageWithDispatcher)({
        ctx: params.ctx,
        cfg: params.cfg,
        dispatcherOptions: params.dispatcherOptions,
        replyResolver: params.replyResolver,
        replyOptions: params.replyOptions,
    });
};
exports.dispatchReplyWithDispatcher = dispatchReplyWithDispatcher;
