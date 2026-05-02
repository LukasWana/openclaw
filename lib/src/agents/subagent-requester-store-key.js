"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveRequesterStoreKey = resolveRequesterStoreKey;
const main_session_js_1 = require("../config/sessions/main-session.js");
const session_key_js_1 = require("../routing/session-key.js");
function resolveRequesterStoreKey(cfg, requesterSessionKey) {
    const raw = (requesterSessionKey ?? "").trim();
    if (!raw) {
        return raw;
    }
    if (raw === "global" || raw === "unknown") {
        return raw;
    }
    if (raw.startsWith("agent:")) {
        return raw;
    }
    const mainKey = (0, session_key_js_1.normalizeMainKey)(cfg?.session?.mainKey);
    if (raw === "main" || raw === mainKey) {
        return (0, main_session_js_1.resolveMainSessionKey)(cfg);
    }
    const agentId = (0, main_session_js_1.resolveAgentIdFromSessionKey)(raw);
    return `agent:${agentId}:${raw}`;
}
