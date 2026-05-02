"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clampPositiveInteger = clampPositiveInteger;
exports.resolveEffectiveBlockStreamingConfig = resolveEffectiveBlockStreamingConfig;
exports.resolveBlockStreamingChunking = resolveBlockStreamingChunking;
exports.resolveBlockStreamingCoalescing = resolveBlockStreamingCoalescing;
const index_js_1 = require("../../channels/plugins/index.js");
const channel_streaming_js_1 = require("../../plugin-sdk/channel-streaming.js");
const account_lookup_js_1 = require("../../routing/account-lookup.js");
const session_key_js_1 = require("../../routing/session-key.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const chunk_js_1 = require("../chunk.js");
const DEFAULT_BLOCK_STREAM_MIN = 800;
const DEFAULT_BLOCK_STREAM_MAX = 1200;
const DEFAULT_BLOCK_STREAM_COALESCE_IDLE_MS = 1000;
function resolveProviderChunkContext(cfg, provider, accountId) {
    const providerKey = provider
        ? (0, message_channel_js_1.normalizeMessageChannel)(provider)
        : undefined;
    const providerId = providerKey ? (0, index_js_1.normalizeChannelId)(providerKey) : null;
    const providerChunkLimit = providerId
        ? (0, index_js_1.getChannelPlugin)(providerId)?.outbound?.textChunkLimit
        : undefined;
    const textLimit = (0, chunk_js_1.resolveTextChunkLimit)(cfg, providerKey, accountId, {
        fallbackLimit: providerChunkLimit,
    });
    return { providerKey, providerId, textLimit };
}
function resolveProviderBlockStreamingCoalesce(params) {
    const { cfg, providerKey, accountId } = params;
    if (!cfg || !providerKey) {
        return undefined;
    }
    const providerCfg = cfg[providerKey];
    if (!providerCfg || typeof providerCfg !== "object") {
        return undefined;
    }
    const normalizedAccountId = (0, session_key_js_1.normalizeAccountId)(accountId);
    const typed = providerCfg;
    const accountCfg = (0, account_lookup_js_1.resolveAccountEntry)(typed.accounts, normalizedAccountId);
    return ((0, channel_streaming_js_1.resolveChannelStreamingBlockCoalesce)(accountCfg) ??
        (0, channel_streaming_js_1.resolveChannelStreamingBlockCoalesce)(typed) ??
        accountCfg?.blockStreamingCoalesce ??
        typed.blockStreamingCoalesce);
}
function clampPositiveInteger(value, fallback, bounds) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        return fallback;
    }
    const rounded = Math.round(value);
    if (rounded < bounds.min) {
        return bounds.min;
    }
    if (rounded > bounds.max) {
        return bounds.max;
    }
    return rounded;
}
function resolveEffectiveBlockStreamingConfig(params) {
    const { textLimit } = resolveProviderChunkContext(params.cfg, params.provider, params.accountId);
    const chunkingDefaults = params.chunking ?? resolveBlockStreamingChunking(params.cfg, params.provider, params.accountId);
    const chunkingMax = clampPositiveInteger(params.maxChunkChars, chunkingDefaults.maxChars, {
        min: 1,
        max: Math.max(1, textLimit),
    });
    const chunking = {
        ...chunkingDefaults,
        minChars: Math.min(chunkingDefaults.minChars, chunkingMax),
        maxChars: chunkingMax,
    };
    const coalescingDefaults = resolveBlockStreamingCoalescing(params.cfg, params.provider, params.accountId, chunking);
    const coalescingMax = Math.max(1, Math.min(coalescingDefaults?.maxChars ?? chunking.maxChars, chunking.maxChars));
    const coalescingMin = Math.min(coalescingDefaults?.minChars ?? chunking.minChars, coalescingMax);
    const coalescingIdleMs = clampPositiveInteger(params.coalesceIdleMs, coalescingDefaults?.idleMs ?? DEFAULT_BLOCK_STREAM_COALESCE_IDLE_MS, { min: 0, max: 5000 });
    const coalescing = {
        minChars: coalescingMin,
        maxChars: coalescingMax,
        idleMs: coalescingIdleMs,
        joiner: coalescingDefaults?.joiner ??
            (chunking.breakPreference === "sentence"
                ? " "
                : chunking.breakPreference === "newline"
                    ? "\n"
                    : "\n\n"),
        ...(coalescingDefaults?.flushOnEnqueue === true ? { flushOnEnqueue: true } : {}),
    };
    return { chunking, coalescing };
}
function resolveBlockStreamingChunking(cfg, provider, accountId) {
    const { providerKey, textLimit } = resolveProviderChunkContext(cfg, provider, accountId);
    const chunkCfg = cfg?.agents?.defaults?.blockStreamingChunk;
    // When chunkMode="newline", outbound delivery prefers paragraph boundaries.
    // Keep the chunker paragraph-aware during streaming, but still let minChars
    // control when a buffered paragraph is ready to flush.
    const chunkMode = (0, chunk_js_1.resolveChunkMode)(cfg, providerKey, accountId);
    const maxRequested = Math.max(1, Math.floor(chunkCfg?.maxChars ?? DEFAULT_BLOCK_STREAM_MAX));
    const maxChars = Math.max(1, Math.min(maxRequested, textLimit));
    const minFallback = DEFAULT_BLOCK_STREAM_MIN;
    const minRequested = Math.max(1, Math.floor(chunkCfg?.minChars ?? minFallback));
    const minChars = Math.min(minRequested, maxChars);
    const breakPreference = chunkCfg?.breakPreference === "newline" || chunkCfg?.breakPreference === "sentence"
        ? chunkCfg.breakPreference
        : "paragraph";
    return {
        minChars,
        maxChars,
        breakPreference,
        flushOnParagraph: chunkMode === "newline",
    };
}
function resolveBlockStreamingCoalescing(cfg, provider, accountId, chunking) {
    const { providerKey, providerId, textLimit } = resolveProviderChunkContext(cfg, provider, accountId);
    const providerDefaults = providerId
        ? (0, index_js_1.getChannelPlugin)(providerId)?.streaming?.blockStreamingCoalesceDefaults
        : undefined;
    const providerCfg = resolveProviderBlockStreamingCoalesce({
        cfg,
        providerKey,
        accountId,
    });
    const coalesceCfg = providerCfg ?? cfg?.agents?.defaults?.blockStreamingCoalesce;
    const minRequested = Math.max(1, Math.floor(coalesceCfg?.minChars ??
        providerDefaults?.minChars ??
        chunking?.minChars ??
        DEFAULT_BLOCK_STREAM_MIN));
    const maxRequested = Math.max(1, Math.floor(coalesceCfg?.maxChars ?? textLimit));
    const maxChars = Math.max(1, Math.min(maxRequested, textLimit));
    const minChars = Math.min(minRequested, maxChars);
    const idleMs = Math.max(0, Math.floor(coalesceCfg?.idleMs ?? providerDefaults?.idleMs ?? DEFAULT_BLOCK_STREAM_COALESCE_IDLE_MS));
    const preference = chunking?.breakPreference ?? "paragraph";
    const joiner = preference === "sentence" ? " " : preference === "newline" ? "\n" : "\n\n";
    return {
        minChars,
        maxChars,
        idleMs,
        joiner,
    };
}
