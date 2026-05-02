"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCronAgentSessionKey = resolveCronAgentSessionKey;
const main_session_js_1 = require("../../config/sessions/main-session.js");
const session_key_js_1 = require("../../routing/session-key.js");
function resolveCronAgentSessionKey(params) {
    const raw = (0, session_key_js_1.toAgentStoreSessionKey)({
        agentId: params.agentId,
        requestKey: params.sessionKey.trim(),
        mainKey: params.mainKey,
    });
    // Canonicalize so "agent:<id>:main" → "agent:<id>:<configuredMainKey>"
    // when cfg.session.mainKey differs from "main". Without this, cron sessions
    // are orphaned when read paths use the configured mainKey alias (#29683).
    return (0, main_session_js_1.canonicalizeMainSessionAlias)({
        cfg: params.cfg,
        agentId: params.agentId,
        sessionKey: raw,
    });
}
