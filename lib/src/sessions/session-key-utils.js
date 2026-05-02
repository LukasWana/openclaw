"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseAgentSessionKey = parseAgentSessionKey;
exports.isCronRunSessionKey = isCronRunSessionKey;
exports.isCronSessionKey = isCronSessionKey;
exports.isSubagentSessionKey = isSubagentSessionKey;
exports.getSubagentDepth = getSubagentDepth;
exports.isAcpSessionKey = isAcpSessionKey;
exports.parseThreadSessionSuffix = parseThreadSessionSuffix;
exports.parseRawSessionConversationRef = parseRawSessionConversationRef;
exports.resolveThreadParentSessionKey = resolveThreadParentSessionKey;
const string_coerce_js_1 = require("../shared/string-coerce.js");
/**
 * Parse agent-scoped session keys in a canonical, case-insensitive way.
 * Returned values are normalized to lowercase for stable comparisons/routing.
 */
function parseAgentSessionKey(sessionKey) {
    const raw = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(sessionKey);
    if (!raw) {
        return null;
    }
    const parts = raw.split(":").filter(Boolean);
    if (parts.length < 3) {
        return null;
    }
    if (parts[0] !== "agent") {
        return null;
    }
    const agentId = (0, string_coerce_js_1.normalizeOptionalString)(parts[1]);
    const rest = parts.slice(2).join(":");
    if (!agentId || !rest) {
        return null;
    }
    return { agentId, rest };
}
function isCronRunSessionKey(sessionKey) {
    const parsed = parseAgentSessionKey(sessionKey);
    if (!parsed) {
        return false;
    }
    return /^cron:[^:]+:run:[^:]+$/.test(parsed.rest);
}
function isCronSessionKey(sessionKey) {
    const parsed = parseAgentSessionKey(sessionKey);
    if (!parsed) {
        return false;
    }
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(parsed.rest)?.startsWith("cron:") === true;
}
function isSubagentSessionKey(sessionKey) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(sessionKey);
    if (!raw) {
        return false;
    }
    if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw)?.startsWith("subagent:")) {
        return true;
    }
    const parsed = parseAgentSessionKey(raw);
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(parsed?.rest)?.startsWith("subagent:") === true;
}
function getSubagentDepth(sessionKey) {
    const raw = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(sessionKey);
    if (!raw) {
        return 0;
    }
    return raw.split(":subagent:").length - 1;
}
function isAcpSessionKey(sessionKey) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(sessionKey);
    if (!raw) {
        return false;
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (normalized.startsWith("acp:")) {
        return true;
    }
    const parsed = parseAgentSessionKey(raw);
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(parsed?.rest)?.startsWith("acp:") === true;
}
function parseThreadSessionSuffix(sessionKey) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(sessionKey);
    if (!raw) {
        return { baseSessionKey: undefined, threadId: undefined };
    }
    const lowerRaw = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    const threadMarker = ":thread:";
    const threadIndex = lowerRaw.lastIndexOf(threadMarker);
    const markerIndex = threadIndex;
    const marker = threadMarker;
    const baseSessionKey = markerIndex === -1 ? raw : raw.slice(0, markerIndex);
    const threadIdRaw = markerIndex === -1 ? undefined : raw.slice(markerIndex + marker.length);
    const threadId = (0, string_coerce_js_1.normalizeOptionalString)(threadIdRaw);
    return { baseSessionKey, threadId };
}
function parseRawSessionConversationRef(sessionKey) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(sessionKey);
    if (!raw) {
        return null;
    }
    const rawParts = raw.split(":").filter(Boolean);
    const bodyStartIndex = rawParts.length >= 3 && (0, string_coerce_js_1.normalizeOptionalLowercaseString)(rawParts[0]) === "agent" ? 2 : 0;
    const parts = rawParts.slice(bodyStartIndex);
    if (parts.length < 3) {
        return null;
    }
    const channel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(parts[0]);
    const kind = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(parts[1]);
    if (!channel || (kind !== "group" && kind !== "channel")) {
        return null;
    }
    const rawId = (0, string_coerce_js_1.normalizeOptionalString)(parts.slice(2).join(":"));
    const prefix = (0, string_coerce_js_1.normalizeOptionalString)(rawParts.slice(0, bodyStartIndex + 2).join(":"));
    if (!rawId || !prefix) {
        return null;
    }
    return { channel, kind, rawId, prefix };
}
function resolveThreadParentSessionKey(sessionKey) {
    const { baseSessionKey, threadId } = parseThreadSessionSuffix(sessionKey);
    if (!threadId) {
        return null;
    }
    const parent = (0, string_coerce_js_1.normalizeOptionalString)(baseSessionKey);
    if (!parent) {
        return null;
    }
    return parent;
}
