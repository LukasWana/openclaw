"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dispatchChannelMessageAction = dispatchChannelMessageAction;
const index_js_1 = require("./index.js");
function requiresTrustedRequesterSender(ctx) {
    const plugin = (0, index_js_1.getChannelPlugin)(ctx.channel);
    return Boolean(plugin?.actions?.requiresTrustedRequesterSender?.({
        action: ctx.action,
        toolContext: ctx.toolContext,
    }));
}
async function dispatchChannelMessageAction(ctx) {
    if (requiresTrustedRequesterSender(ctx) && !ctx.requesterSenderId?.trim()) {
        throw new Error(`Trusted sender identity is required for ${ctx.channel}:${ctx.action} in tool-driven contexts.`);
    }
    const plugin = (0, index_js_1.getChannelPlugin)(ctx.channel);
    if (!plugin?.actions?.handleAction) {
        return null;
    }
    if (plugin.actions.supportsAction && !plugin.actions.supportsAction({ action: ctx.action })) {
        return null;
    }
    return await plugin.actions.handleAction(ctx);
}
