"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAcpAgentFromSessionKey = resolveAcpAgentFromSessionKey;
exports.resolveMissingMetaError = resolveMissingMetaError;
exports.resolveAcpSessionResolutionError = resolveAcpSessionResolutionError;
exports.requireReadySessionMeta = requireReadySessionMeta;
exports.normalizeSessionKey = normalizeSessionKey;
exports.canonicalizeAcpSessionKey = canonicalizeAcpSessionKey;
exports.normalizeActorKey = normalizeActorKey;
exports.normalizeAcpErrorCode = normalizeAcpErrorCode;
exports.createUnsupportedControlError = createUnsupportedControlError;
exports.resolveRuntimeIdleTtlMs = resolveRuntimeIdleTtlMs;
exports.hasLegacyAcpIdentityProjection = hasLegacyAcpIdentityProjection;
const main_session_js_1 = require("../../config/sessions/main-session.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const errors_js_1 = require("../runtime/errors.js");
function resolveAcpAgentFromSessionKey(sessionKey, fallback = "main") {
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(sessionKey);
    return (0, session_key_js_1.normalizeAgentId)(parsed?.agentId ?? fallback);
}
function resolveMissingMetaError(sessionKey) {
    return new errors_js_1.AcpRuntimeError("ACP_SESSION_INIT_FAILED", `ACP metadata is missing for ${sessionKey}. Recreate this ACP session with /acp spawn and rebind the thread.`);
}
function resolveAcpSessionResolutionError(resolution) {
    if (resolution.kind === "ready") {
        return null;
    }
    if (resolution.kind === "stale") {
        return resolution.error;
    }
    return new errors_js_1.AcpRuntimeError("ACP_SESSION_INIT_FAILED", `Session is not ACP-enabled: ${resolution.sessionKey}`);
}
function requireReadySessionMeta(resolution) {
    if (resolution.kind === "ready") {
        return resolution.meta;
    }
    throw resolveAcpSessionResolutionError(resolution);
}
function normalizeSessionKey(sessionKey) {
    return sessionKey.trim();
}
function canonicalizeAcpSessionKey(params) {
    const normalized = normalizeSessionKey(params.sessionKey);
    if (!normalized) {
        return "";
    }
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalized);
    if (lowered === "global" || lowered === "unknown") {
        return lowered;
    }
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(lowered);
    if (parsed) {
        return (0, main_session_js_1.canonicalizeMainSessionAlias)({
            cfg: params.cfg,
            agentId: parsed.agentId,
            sessionKey: lowered,
        });
    }
    const mainKey = (0, session_key_js_1.normalizeMainKey)(params.cfg.session?.mainKey);
    if (lowered === "main" || lowered === mainKey) {
        return (0, main_session_js_1.resolveMainSessionKey)(params.cfg);
    }
    return lowered;
}
function normalizeActorKey(sessionKey) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey);
}
function normalizeAcpErrorCode(code) {
    if (!code) {
        return "ACP_TURN_FAILED";
    }
    const normalized = code.trim().toUpperCase();
    for (const allowed of errors_js_1.ACP_ERROR_CODES) {
        if (allowed === normalized) {
            return allowed;
        }
    }
    return "ACP_TURN_FAILED";
}
function createUnsupportedControlError(params) {
    return new errors_js_1.AcpRuntimeError("ACP_BACKEND_UNSUPPORTED_CONTROL", `ACP backend "${params.backend}" does not support ${params.control}.`);
}
function resolveRuntimeIdleTtlMs(cfg) {
    const ttlMinutes = cfg.acp?.runtime?.ttlMinutes;
    if (typeof ttlMinutes !== "number" || !Number.isFinite(ttlMinutes) || ttlMinutes <= 0) {
        return 0;
    }
    return Math.round(ttlMinutes * 60 * 1000);
}
function hasLegacyAcpIdentityProjection(meta) {
    const raw = meta;
    return (Object.hasOwn(raw, "backendSessionId") ||
        Object.hasOwn(raw, "agentSessionId") ||
        Object.hasOwn(raw, "sessionIdsProvisional"));
}
