"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deriveSessionKey = deriveSessionKey;
exports.resolveSessionKey = resolveSessionKey;
const session_key_js_1 = require("../../routing/session-key.js");
const utils_js_1 = require("../../utils.js");
const explicit_session_key_normalization_js_1 = require("./explicit-session-key-normalization.js");
const group_js_1 = require("./group.js");
// Decide which session bucket to use (per-sender vs global).
function deriveSessionKey(scope, ctx) {
    if (scope === "global") {
        return "global";
    }
    const resolvedGroup = (0, group_js_1.resolveGroupSessionKey)(ctx);
    if (resolvedGroup) {
        return resolvedGroup.key;
    }
    const from = ctx.From ? (0, utils_js_1.normalizeE164)(ctx.From) : "";
    return from || "unknown";
}
/**
 * Resolve the session key with a canonical direct-chat bucket (default: "main").
 * All non-group direct chats collapse to this bucket; groups stay isolated.
 */
function resolveSessionKey(scope, ctx, mainKey) {
    const explicit = ctx.SessionKey?.trim();
    if (explicit) {
        return (0, explicit_session_key_normalization_js_1.normalizeExplicitSessionKey)(explicit, ctx);
    }
    const raw = deriveSessionKey(scope, ctx);
    if (scope === "global") {
        return raw;
    }
    const canonicalMainKey = (0, session_key_js_1.normalizeMainKey)(mainKey);
    const canonical = (0, session_key_js_1.buildAgentMainSessionKey)({
        agentId: session_key_js_1.DEFAULT_AGENT_ID,
        mainKey: canonicalMainKey,
    });
    const isGroup = raw.includes(":group:") || raw.includes(":channel:");
    if (!isGroup) {
        return canonical;
    }
    return `agent:${session_key_js_1.DEFAULT_AGENT_ID}:${raw}`;
}
