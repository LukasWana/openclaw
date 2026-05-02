"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildSessionStartHookPayload = buildSessionStartHookPayload;
exports.buildSessionEndHookPayload = buildSessionEndHookPayload;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
function buildSessionHookContext(params) {
    return {
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        agentId: (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: params.sessionKey, config: params.cfg }),
    };
}
function buildSessionStartHookPayload(params) {
    return {
        event: {
            sessionId: params.sessionId,
            sessionKey: params.sessionKey,
            resumedFrom: params.resumedFrom,
        },
        context: buildSessionHookContext({
            sessionId: params.sessionId,
            sessionKey: params.sessionKey,
            cfg: params.cfg,
        }),
    };
}
function buildSessionEndHookPayload(params) {
    return {
        event: {
            sessionId: params.sessionId,
            sessionKey: params.sessionKey,
            messageCount: params.messageCount ?? 0,
            durationMs: params.durationMs,
            reason: params.reason,
            sessionFile: params.sessionFile,
            transcriptArchived: params.transcriptArchived,
            nextSessionId: params.nextSessionId,
            nextSessionKey: params.nextSessionKey,
        },
        context: buildSessionHookContext({
            sessionId: params.sessionId,
            sessionKey: params.sessionKey,
            cfg: params.cfg,
        }),
    };
}
