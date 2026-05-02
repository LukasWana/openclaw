"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAndApplyOutboundThreadId = resolveAndApplyOutboundThreadId;
exports.prepareOutboundMirrorRoute = prepareOutboundMirrorRoute;
const common_js_1 = require("../../agents/tools/common.js");
function resolveAndApplyOutboundThreadId(actionParams, context) {
    const threadId = (0, common_js_1.readStringParam)(actionParams, "threadId");
    const resolved = threadId ??
        context.resolveAutoThreadId?.({
            cfg: context.cfg,
            accountId: context.accountId,
            to: context.to,
            toolContext: context.toolContext,
            replyToId: (0, common_js_1.readStringParam)(actionParams, "replyTo"),
        });
    if (resolved && !actionParams.threadId) {
        actionParams.threadId = resolved;
    }
    return resolved ?? undefined;
}
async function prepareOutboundMirrorRoute(params) {
    const replyToId = (0, common_js_1.readStringParam)(params.actionParams, "replyTo");
    const resolvedThreadId = resolveAndApplyOutboundThreadId(params.actionParams, {
        cfg: params.cfg,
        to: params.to,
        accountId: params.accountId,
        toolContext: params.toolContext,
        resolveAutoThreadId: params.resolveAutoThreadId,
    });
    const outboundRoute = params.agentId && !params.dryRun
        ? await params.resolveOutboundSessionRoute({
            cfg: params.cfg,
            channel: params.channel,
            agentId: params.agentId,
            accountId: params.accountId,
            target: params.to,
            currentSessionKey: params.currentSessionKey,
            resolvedTarget: params.resolvedTarget,
            replyToId,
            threadId: resolvedThreadId,
        })
        : null;
    if (outboundRoute && params.agentId && !params.dryRun) {
        await params.ensureOutboundSessionEntry({
            cfg: params.cfg,
            channel: params.channel,
            accountId: params.accountId,
            route: outboundRoute,
        });
    }
    if (outboundRoute && !params.dryRun) {
        params.actionParams.__sessionKey = outboundRoute.sessionKey;
    }
    if (params.agentId) {
        params.actionParams.__agentId = params.agentId;
    }
    return {
        resolvedThreadId,
        outboundRoute,
    };
}
