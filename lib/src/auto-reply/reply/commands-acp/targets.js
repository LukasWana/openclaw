"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBoundAcpThreadSessionKey = resolveBoundAcpThreadSessionKey;
exports.resolveAcpTargetSessionKey = resolveAcpTargetSessionKey;
const call_js_1 = require("../../../gateway/call.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const acp_reset_target_js_1 = require("../acp-reset-target.js");
const shared_js_1 = require("../commands-subagents/shared.js");
const context_js_1 = require("./context.js");
const shared_js_2 = require("./shared.js");
async function resolveSessionKeyByToken(token) {
    const trimmed = token.trim();
    if (!trimmed) {
        return null;
    }
    const attempts = [{ key: trimmed }];
    if (shared_js_2.SESSION_ID_RE.test(trimmed)) {
        attempts.push({ sessionId: trimmed });
    }
    attempts.push({ label: trimmed });
    for (const params of attempts) {
        try {
            const resolved = await (0, call_js_1.callGateway)({
                method: "sessions.resolve",
                params,
                timeoutMs: 8000,
            });
            const key = (0, string_coerce_js_1.normalizeOptionalString)(resolved?.key) ?? "";
            if (key) {
                return key;
            }
        }
        catch {
            // Try next resolver strategy.
        }
    }
    return null;
}
function resolveBoundAcpThreadSessionKey(params) {
    const commandTargetSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.ctx.CommandTargetSessionKey) ?? "";
    const activeSessionKey = commandTargetSessionKey || ((0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey) ?? "");
    const bindingContext = (0, context_js_1.resolveAcpCommandBindingContext)(params);
    return (0, acp_reset_target_js_1.resolveEffectiveResetTargetSessionKey)({
        cfg: params.cfg,
        channel: bindingContext.channel,
        accountId: bindingContext.accountId,
        conversationId: bindingContext.conversationId,
        parentConversationId: bindingContext.parentConversationId,
        activeSessionKey,
        allowNonAcpBindingSessionKey: true,
        skipConfiguredFallbackWhenActiveSessionNonAcp: false,
    });
}
async function resolveAcpTargetSessionKey(params) {
    const token = (0, string_coerce_js_1.normalizeOptionalString)(params.token) ?? "";
    if (token) {
        const resolved = await resolveSessionKeyByToken(token);
        if (!resolved) {
            return {
                ok: false,
                error: `Unable to resolve session target: ${token}`,
            };
        }
        return { ok: true, sessionKey: resolved };
    }
    const threadBound = resolveBoundAcpThreadSessionKey(params.commandParams);
    if (threadBound) {
        return {
            ok: true,
            sessionKey: threadBound,
        };
    }
    const fallback = (0, shared_js_1.resolveRequesterSessionKey)(params.commandParams, {
        preferCommandTarget: true,
    });
    if (!fallback) {
        return {
            ok: false,
            error: "Missing session key.",
        };
    }
    return {
        ok: true,
        sessionKey: fallback,
    };
}
