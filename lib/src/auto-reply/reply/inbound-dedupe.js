"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildInboundDedupeKey = buildInboundDedupeKey;
exports.shouldSkipDuplicateInbound = shouldSkipDuplicateInbound;
exports.claimInboundDedupe = claimInboundDedupe;
exports.commitInboundDedupe = commitInboundDedupe;
exports.releaseInboundDedupe = releaseInboundDedupe;
exports.resetInboundDedupe = resetInboundDedupe;
const globals_js_1 = require("../../globals.js");
const dedupe_js_1 = require("../../infra/dedupe.js");
const session_key_utils_js_1 = require("../../sessions/session-key-utils.js");
const global_singleton_js_1 = require("../../shared/global-singleton.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const DEFAULT_INBOUND_DEDUPE_TTL_MS = 20 * 60000;
const DEFAULT_INBOUND_DEDUPE_MAX = 5000;
/**
 * Keep inbound dedupe shared across bundled chunks so the same provider
 * message cannot bypass dedupe by entering through a different chunk copy.
 */
const INBOUND_DEDUPE_CACHE_KEY = Symbol.for("openclaw.inboundDedupeCache");
const INBOUND_DEDUPE_INFLIGHT_KEY = Symbol.for("openclaw.inboundDedupeInflight");
const inboundDedupeCache = (0, dedupe_js_1.resolveGlobalDedupeCache)(INBOUND_DEDUPE_CACHE_KEY, {
    ttlMs: DEFAULT_INBOUND_DEDUPE_TTL_MS,
    maxSize: DEFAULT_INBOUND_DEDUPE_MAX,
});
const inboundDedupeInFlight = (0, global_singleton_js_1.resolveGlobalSingleton)(INBOUND_DEDUPE_INFLIGHT_KEY, () => new Set());
const resolveInboundPeerId = (ctx) => ctx.OriginatingTo ?? ctx.To ?? ctx.From ?? ctx.SessionKey;
function resolveInboundDedupeSessionScope(ctx) {
    const sessionKey = (ctx.CommandSource === "native"
        ? (0, string_coerce_js_1.normalizeOptionalString)(ctx.CommandTargetSessionKey)
        : undefined) ||
        (0, string_coerce_js_1.normalizeOptionalString)(ctx.SessionKey) ||
        "";
    if (!sessionKey) {
        return "";
    }
    const parsed = (0, session_key_utils_js_1.parseAgentSessionKey)(sessionKey);
    if (!parsed) {
        return sessionKey;
    }
    // The same physical inbound message should never run twice for the same
    // agent, even if a routing bug presents it under both main and direct keys.
    return `agent:${parsed.agentId}`;
}
function buildInboundDedupeKey(ctx) {
    const provider = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(ctx.OriginatingChannel ?? ctx.Provider ?? ctx.Surface) || "";
    const messageId = (0, string_coerce_js_1.normalizeOptionalString)(ctx.MessageSid);
    if (!provider || !messageId) {
        return null;
    }
    const peerId = resolveInboundPeerId(ctx);
    if (!peerId) {
        return null;
    }
    const sessionScope = resolveInboundDedupeSessionScope(ctx);
    const accountId = (0, string_coerce_js_1.normalizeOptionalString)(ctx.AccountId) ?? "";
    const threadId = ctx.MessageThreadId !== undefined && ctx.MessageThreadId !== null
        ? String(ctx.MessageThreadId)
        : "";
    return [provider, accountId, sessionScope, peerId, threadId, messageId].filter(Boolean).join("|");
}
function shouldSkipDuplicateInbound(ctx, opts) {
    const key = buildInboundDedupeKey(ctx);
    if (!key) {
        return false;
    }
    const cache = opts?.cache ?? inboundDedupeCache;
    const skipped = cache.check(key, opts?.now);
    if (skipped && (0, globals_js_1.shouldLogVerbose)()) {
        (0, globals_js_1.logVerbose)(`inbound dedupe: skipped ${key}`);
    }
    return skipped;
}
function claimInboundDedupe(ctx, opts) {
    const key = buildInboundDedupeKey(ctx);
    if (!key) {
        return { status: "invalid" };
    }
    const cache = opts?.cache ?? inboundDedupeCache;
    if (cache.peek(key, opts?.now)) {
        return { status: "duplicate", key };
    }
    const inFlight = opts?.inFlight ?? inboundDedupeInFlight;
    if (inFlight.has(key)) {
        return { status: "inflight", key };
    }
    inFlight.add(key);
    return { status: "claimed", key };
}
function commitInboundDedupe(key, opts) {
    const cache = opts?.cache ?? inboundDedupeCache;
    cache.check(key, opts?.now);
    const inFlight = opts?.inFlight ?? inboundDedupeInFlight;
    inFlight.delete(key);
}
function releaseInboundDedupe(key, opts) {
    const inFlight = opts?.inFlight ?? inboundDedupeInFlight;
    inFlight.delete(key);
}
function resetInboundDedupe() {
    inboundDedupeCache.clear();
    inboundDedupeInFlight.clear();
}
