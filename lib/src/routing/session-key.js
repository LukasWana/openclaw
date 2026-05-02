"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_MAIN_KEY = exports.DEFAULT_AGENT_ID = exports.normalizeOptionalAccountId = exports.normalizeAccountId = exports.DEFAULT_ACCOUNT_ID = exports.parseAgentSessionKey = exports.isSubagentSessionKey = exports.isAcpSessionKey = exports.isCronSessionKey = exports.getSubagentDepth = void 0;
exports.scopedHeartbeatWakeOptions = scopedHeartbeatWakeOptions;
exports.normalizeMainKey = normalizeMainKey;
exports.toAgentRequestSessionKey = toAgentRequestSessionKey;
exports.toAgentStoreSessionKey = toAgentStoreSessionKey;
exports.resolveAgentIdFromSessionKey = resolveAgentIdFromSessionKey;
exports.classifySessionKeyShape = classifySessionKeyShape;
exports.normalizeAgentId = normalizeAgentId;
exports.isValidAgentId = isValidAgentId;
exports.sanitizeAgentId = sanitizeAgentId;
exports.buildAgentMainSessionKey = buildAgentMainSessionKey;
exports.buildAgentPeerSessionKey = buildAgentPeerSessionKey;
exports.buildGroupHistoryKey = buildGroupHistoryKey;
exports.resolveThreadSessionKeys = resolveThreadSessionKeys;
const session_key_utils_js_1 = require("../sessions/session-key-utils.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const account_id_js_1 = require("./account-id.js");
var session_key_utils_js_2 = require("../sessions/session-key-utils.js");
Object.defineProperty(exports, "getSubagentDepth", { enumerable: true, get: function () { return session_key_utils_js_2.getSubagentDepth; } });
Object.defineProperty(exports, "isCronSessionKey", { enumerable: true, get: function () { return session_key_utils_js_2.isCronSessionKey; } });
Object.defineProperty(exports, "isAcpSessionKey", { enumerable: true, get: function () { return session_key_utils_js_2.isAcpSessionKey; } });
Object.defineProperty(exports, "isSubagentSessionKey", { enumerable: true, get: function () { return session_key_utils_js_2.isSubagentSessionKey; } });
Object.defineProperty(exports, "parseAgentSessionKey", { enumerable: true, get: function () { return session_key_utils_js_2.parseAgentSessionKey; } });
var account_id_js_2 = require("./account-id.js");
Object.defineProperty(exports, "DEFAULT_ACCOUNT_ID", { enumerable: true, get: function () { return account_id_js_2.DEFAULT_ACCOUNT_ID; } });
Object.defineProperty(exports, "normalizeAccountId", { enumerable: true, get: function () { return account_id_js_2.normalizeAccountId; } });
Object.defineProperty(exports, "normalizeOptionalAccountId", { enumerable: true, get: function () { return account_id_js_2.normalizeOptionalAccountId; } });
exports.DEFAULT_AGENT_ID = "main";
exports.DEFAULT_MAIN_KEY = "main";
// Pre-compiled regex
const VALID_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const INVALID_CHARS_RE = /[^a-z0-9_-]+/g;
const LEADING_DASH_RE = /^-+/;
const TRAILING_DASH_RE = /-+$/;
function normalizeToken(value) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value);
}
function scopedHeartbeatWakeOptions(sessionKey, wakeOptions) {
    return (0, session_key_utils_js_1.parseAgentSessionKey)(sessionKey) ? { ...wakeOptions, sessionKey } : wakeOptions;
}
function normalizeMainKey(value) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value) || exports.DEFAULT_MAIN_KEY;
}
function toAgentRequestSessionKey(storeKey) {
    const raw = (storeKey ?? "").trim();
    if (!raw) {
        return undefined;
    }
    return (0, session_key_utils_js_1.parseAgentSessionKey)(raw)?.rest ?? raw;
}
function toAgentStoreSessionKey(params) {
    const raw = (params.requestKey ?? "").trim();
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (!raw || lowered === exports.DEFAULT_MAIN_KEY) {
        return buildAgentMainSessionKey({ agentId: params.agentId, mainKey: params.mainKey });
    }
    const parsed = (0, session_key_utils_js_1.parseAgentSessionKey)(raw);
    if (parsed) {
        return `agent:${parsed.agentId}:${parsed.rest}`;
    }
    if (lowered.startsWith("agent:")) {
        return lowered;
    }
    return `agent:${normalizeAgentId(params.agentId)}:${lowered}`;
}
function resolveAgentIdFromSessionKey(sessionKey) {
    const parsed = (0, session_key_utils_js_1.parseAgentSessionKey)(sessionKey);
    return normalizeAgentId(parsed?.agentId ?? exports.DEFAULT_AGENT_ID);
}
function classifySessionKeyShape(sessionKey) {
    const raw = (sessionKey ?? "").trim();
    if (!raw) {
        return "missing";
    }
    if ((0, session_key_utils_js_1.parseAgentSessionKey)(raw)) {
        return "agent";
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw).startsWith("agent:")
        ? "malformed_agent"
        : "legacy_or_alias";
}
function normalizeAgentId(value) {
    const trimmed = (value ?? "").trim();
    if (!trimmed) {
        return exports.DEFAULT_AGENT_ID;
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    // Keep it path-safe + shell-friendly.
    if (VALID_ID_RE.test(trimmed)) {
        return normalized;
    }
    // Best-effort fallback: collapse invalid characters to "-"
    return (normalized
        .replace(INVALID_CHARS_RE, "-")
        .replace(LEADING_DASH_RE, "")
        .replace(TRAILING_DASH_RE, "")
        .slice(0, 64) || exports.DEFAULT_AGENT_ID);
}
function isValidAgentId(value) {
    const trimmed = (value ?? "").trim();
    return Boolean(trimmed) && VALID_ID_RE.test(trimmed);
}
function sanitizeAgentId(value) {
    return normalizeAgentId(value);
}
function buildAgentMainSessionKey(params) {
    const agentId = normalizeAgentId(params.agentId);
    const mainKey = normalizeMainKey(params.mainKey);
    return `agent:${agentId}:${mainKey}`;
}
function buildAgentPeerSessionKey(params) {
    const peerKind = params.peerKind ?? "direct";
    if (peerKind === "direct") {
        const dmScope = params.dmScope ?? "main";
        let peerId = (params.peerId ?? "").trim();
        const linkedPeerId = dmScope === "main"
            ? null
            : resolveLinkedPeerId({
                identityLinks: params.identityLinks,
                channel: params.channel,
                peerId,
            });
        if (linkedPeerId) {
            peerId = linkedPeerId;
        }
        peerId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(peerId);
        if (dmScope === "per-account-channel-peer" && peerId) {
            const channel = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.channel) || "unknown";
            const accountId = (0, account_id_js_1.normalizeAccountId)(params.accountId);
            return `agent:${normalizeAgentId(params.agentId)}:${channel}:${accountId}:direct:${peerId}`;
        }
        if (dmScope === "per-channel-peer" && peerId) {
            const channel = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.channel) || "unknown";
            return `agent:${normalizeAgentId(params.agentId)}:${channel}:direct:${peerId}`;
        }
        if (dmScope === "per-peer" && peerId) {
            return `agent:${normalizeAgentId(params.agentId)}:direct:${peerId}`;
        }
        return buildAgentMainSessionKey({
            agentId: params.agentId,
            mainKey: params.mainKey,
        });
    }
    const channel = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.channel) || "unknown";
    const peerId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.peerId) || "unknown";
    return `agent:${normalizeAgentId(params.agentId)}:${channel}:${peerKind}:${peerId}`;
}
function resolveLinkedPeerId(params) {
    const identityLinks = params.identityLinks;
    if (!identityLinks) {
        return null;
    }
    const peerId = params.peerId.trim();
    if (!peerId) {
        return null;
    }
    const candidates = new Set();
    const rawCandidate = normalizeToken(peerId);
    if (rawCandidate) {
        candidates.add(rawCandidate);
    }
    const channel = normalizeToken(params.channel);
    if (channel) {
        const scopedCandidate = normalizeToken(`${channel}:${peerId}`);
        if (scopedCandidate) {
            candidates.add(scopedCandidate);
        }
    }
    if (candidates.size === 0) {
        return null;
    }
    for (const [canonical, ids] of Object.entries(identityLinks)) {
        const canonicalName = canonical.trim();
        if (!canonicalName) {
            continue;
        }
        if (!Array.isArray(ids)) {
            continue;
        }
        for (const id of ids) {
            const normalized = normalizeToken(id);
            if (normalized && candidates.has(normalized)) {
                return canonicalName;
            }
        }
    }
    return null;
}
function buildGroupHistoryKey(params) {
    const channel = normalizeToken(params.channel) || "unknown";
    const accountId = (0, account_id_js_1.normalizeAccountId)(params.accountId);
    const peerId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.peerId) || "unknown";
    return `${channel}:${accountId}:${params.peerKind}:${peerId}`;
}
function resolveThreadSessionKeys(params) {
    const threadId = (params.threadId ?? "").trim();
    if (!threadId) {
        return { sessionKey: params.baseSessionKey, parentSessionKey: undefined };
    }
    const normalizedThread = params.normalizeThreadId?.(threadId) ?? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(threadId);
    const useSuffix = params.useSuffix ?? true;
    const sessionKey = useSuffix
        ? `${params.baseSessionKey}:thread:${normalizedThread}`
        : params.baseSessionKey;
    return { sessionKey, parentSessionKey: params.parentSessionKey };
}
