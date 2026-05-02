"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMemoryFlushContextWindowTokens = resolveMemoryFlushContextWindowTokens;
exports.shouldRunMemoryFlush = shouldRunMemoryFlush;
exports.shouldRunPreflightCompaction = shouldRunPreflightCompaction;
exports.hasAlreadyFlushedForCurrentCompaction = hasAlreadyFlushedForCurrentCompaction;
exports.computeContextHash = computeContextHash;
const node_crypto_1 = __importDefault(require("node:crypto"));
const context_js_1 = require("../../agents/context.js");
const defaults_js_1 = require("../../agents/defaults.js");
const sessions_js_1 = require("../../config/sessions.js");
function resolveMemoryFlushContextWindowTokens(params) {
    return ((0, context_js_1.resolveContextTokensForModel)({
        cfg: params.cfg,
        provider: params.provider,
        model: params.modelId,
        contextTokensOverride: params.agentCfgContextTokens,
        allowAsyncLoad: false,
    }) ?? defaults_js_1.DEFAULT_CONTEXT_TOKENS);
}
function resolvePositiveTokenCount(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0
        ? Math.floor(value)
        : undefined;
}
function resolveMemoryFlushGateState(params) {
    if (!params.entry) {
        return null;
    }
    const totalTokens = resolvePositiveTokenCount(params.tokenCount) ?? (0, sessions_js_1.resolveFreshSessionTotalTokens)(params.entry);
    if (!totalTokens || totalTokens <= 0) {
        return null;
    }
    const contextWindow = Math.max(1, Math.floor(params.contextWindowTokens));
    const reserveTokens = Math.max(0, Math.floor(params.reserveTokensFloor));
    const softThreshold = Math.max(0, Math.floor(params.softThresholdTokens));
    const threshold = Math.max(0, contextWindow - reserveTokens - softThreshold);
    if (threshold <= 0) {
        return null;
    }
    return { entry: params.entry, totalTokens, threshold };
}
function shouldRunMemoryFlush(params) {
    const state = resolveMemoryFlushGateState(params);
    if (!state || state.totalTokens < state.threshold) {
        return false;
    }
    if (hasAlreadyFlushedForCurrentCompaction(state.entry)) {
        return false;
    }
    return true;
}
function shouldRunPreflightCompaction(params) {
    const state = resolveMemoryFlushGateState(params);
    return Boolean(state && state.totalTokens >= state.threshold);
}
/**
 * Returns true when a memory flush has already been performed for the current
 * compaction cycle. This prevents repeated flush runs within the same cycle —
 * important for both the token-based and transcript-size–based trigger paths.
 */
function hasAlreadyFlushedForCurrentCompaction(entry) {
    const compactionCount = entry.compactionCount ?? 0;
    const lastFlushAt = entry.memoryFlushCompactionCount;
    return typeof lastFlushAt === "number" && lastFlushAt === compactionCount;
}
/**
 * Compute a lightweight content hash from the tail of a session transcript.
 * Used for state-based flush deduplication — if the hash hasn't changed since
 * the last flush, the context is effectively the same and flushing again would
 * produce duplicate memory entries.
 *
 * Hash input: `messages.length` + content of the last 3 user/assistant messages.
 * Algorithm: SHA-256 truncated to 16 hex chars (collision-resistant enough for dedup).
 */
function computeContextHash(messages) {
    const userAssistant = messages.filter((m) => m.role === "user" || m.role === "assistant");
    const tail = userAssistant.slice(-3);
    const payload = `${messages.length}:${tail.map((m, i) => `[${i}:${m.role ?? ""}]${typeof m.content === "string" ? m.content : JSON.stringify(m.content ?? "")}`).join("\x00")}`;
    const hash = node_crypto_1.default.createHash("sha256").update(payload).digest("hex");
    return hash.slice(0, 16);
}
