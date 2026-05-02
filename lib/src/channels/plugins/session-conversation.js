"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionConversation = resolveSessionConversation;
exports.resolveSessionConversationRef = resolveSessionConversationRef;
exports.resolveSessionThreadInfo = resolveSessionThreadInfo;
exports.resolveSessionParentSessionKey = resolveSessionParentSessionKey;
const runtime_snapshot_js_1 = require("../../config/runtime-snapshot.js");
const facade_runtime_js_1 = require("../../plugin-sdk/facade-runtime.js");
const runtime_js_1 = require("../../plugins/runtime.js");
const session_key_utils_js_1 = require("../../sessions/session-key-utils.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const registry_js_1 = require("../registry.js");
const registry_js_2 = require("./registry.js");
const SESSION_KEY_API_ARTIFACT_BASENAME = "session-key-api.js";
const bundledSessionConversationFallbackCache = new Map();
function normalizeResolvedChannel(channel) {
    return ((0, registry_js_2.normalizeChannelId)(channel) ??
        (0, registry_js_1.normalizeChannelId)(channel) ??
        (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel) ??
        "");
}
function getMessagingAdapter(channel) {
    const normalizedChannel = normalizeResolvedChannel(channel);
    try {
        return (0, registry_js_2.getLoadedChannelPlugin)(normalizedChannel)?.messaging;
    }
    catch {
        return undefined;
    }
}
function dedupeConversationIds(values) {
    const seen = new Set();
    const resolved = [];
    for (const value of values) {
        if (typeof value !== "string") {
            continue;
        }
        const trimmed = value.trim();
        if (!trimmed || seen.has(trimmed)) {
            continue;
        }
        seen.add(trimmed);
        resolved.push(trimmed);
    }
    return resolved;
}
function buildGenericConversationResolution(rawId) {
    const trimmed = rawId.trim();
    if (!trimmed) {
        return null;
    }
    const parsed = (0, session_key_utils_js_1.parseThreadSessionSuffix)(trimmed);
    const id = (parsed.baseSessionKey ?? trimmed).trim();
    if (!id) {
        return null;
    }
    return {
        id,
        threadId: parsed.threadId,
        baseConversationId: id,
        parentConversationCandidates: dedupeConversationIds(parsed.threadId ? [parsed.baseSessionKey] : []),
    };
}
function normalizeSessionConversationResolution(resolved) {
    if (!resolved?.id?.trim()) {
        return null;
    }
    return {
        id: resolved.id.trim(),
        threadId: (0, string_coerce_js_1.normalizeOptionalString)(resolved.threadId),
        baseConversationId: (0, string_coerce_js_1.normalizeOptionalString)(resolved.baseConversationId) ??
            dedupeConversationIds(resolved.parentConversationCandidates ?? []).at(-1) ??
            resolved.id.trim(),
        parentConversationCandidates: dedupeConversationIds(resolved.parentConversationCandidates ?? []),
        hasExplicitParentConversationCandidates: Object.hasOwn(resolved, "parentConversationCandidates"),
    };
}
function resolveBundledSessionConversationFallback(params) {
    if (isBundledSessionConversationFallbackDisabled(params.channel)) {
        return null;
    }
    const dirName = normalizeResolvedChannel(params.channel);
    const version = (0, runtime_js_1.getActivePluginChannelRegistryVersion)();
    let cached = bundledSessionConversationFallbackCache.get(dirName);
    if (!cached || cached.version !== version) {
        let resolveSessionConversation = null;
        try {
            const loaded = (0, facade_runtime_js_1.tryLoadActivatedBundledPluginPublicSurfaceModuleSync)({
                dirName,
                artifactBasename: SESSION_KEY_API_ARTIFACT_BASENAME,
            });
            resolveSessionConversation =
                typeof loaded?.resolveSessionConversation === "function"
                    ? loaded.resolveSessionConversation
                    : null;
        }
        catch {
            resolveSessionConversation = null;
        }
        cached = {
            version,
            resolveSessionConversation,
        };
        bundledSessionConversationFallbackCache.set(dirName, cached);
    }
    if (typeof cached.resolveSessionConversation !== "function") {
        return null;
    }
    return normalizeSessionConversationResolution(cached.resolveSessionConversation({
        kind: params.kind,
        rawId: params.rawId,
    }));
}
function isBundledSessionConversationFallbackDisabled(channel) {
    const snapshot = (0, runtime_snapshot_js_1.getRuntimeConfigSnapshot)();
    if (!snapshot?.plugins) {
        return false;
    }
    if (snapshot.plugins.enabled === false) {
        return true;
    }
    const entry = snapshot.plugins.entries?.[normalizeResolvedChannel(channel)];
    return !!entry && typeof entry === "object" && entry.enabled === false;
}
function shouldProbeBundledSessionConversationFallback(rawId) {
    return rawId.includes(":");
}
function resolveSessionConversationResolution(params) {
    const rawId = params.rawId.trim();
    if (!rawId) {
        return null;
    }
    const messaging = getMessagingAdapter(params.channel);
    const pluginResolved = normalizeSessionConversationResolution(messaging?.resolveSessionConversation?.({
        kind: params.kind,
        rawId,
    }));
    const shouldTryBundledFallback = params.bundledFallback !== false &&
        !messaging &&
        shouldProbeBundledSessionConversationFallback(rawId);
    const resolved = pluginResolved ??
        (shouldTryBundledFallback
            ? resolveBundledSessionConversationFallback({
                channel: params.channel,
                kind: params.kind,
                rawId,
            })
            : null) ??
        buildGenericConversationResolution(rawId);
    if (!resolved) {
        return null;
    }
    const parentConversationCandidates = dedupeConversationIds(pluginResolved?.hasExplicitParentConversationCandidates
        ? resolved.parentConversationCandidates
        : (messaging?.resolveParentConversationCandidates?.({
            kind: params.kind,
            rawId,
        }) ?? resolved.parentConversationCandidates));
    const baseConversationId = parentConversationCandidates.at(-1) ?? resolved.baseConversationId ?? resolved.id;
    return {
        ...resolved,
        baseConversationId,
        parentConversationCandidates,
    };
}
function resolveSessionConversation(params) {
    return resolveSessionConversationResolution(params);
}
function buildBaseSessionKey(raw, id) {
    return `${raw.prefix}:${id}`;
}
function resolveSessionConversationRef(sessionKey, opts = {}) {
    const raw = (0, session_key_utils_js_1.parseRawSessionConversationRef)(sessionKey);
    if (!raw) {
        return null;
    }
    const resolved = resolveSessionConversation({
        ...raw,
        bundledFallback: opts.bundledFallback,
    });
    if (!resolved) {
        return null;
    }
    return {
        channel: normalizeResolvedChannel(raw.channel),
        kind: raw.kind,
        rawId: raw.rawId,
        id: resolved.id,
        threadId: resolved.threadId,
        baseSessionKey: buildBaseSessionKey(raw, resolved.id),
        baseConversationId: resolved.baseConversationId,
        parentConversationCandidates: resolved.parentConversationCandidates,
    };
}
function resolveSessionThreadInfo(sessionKey, opts = {}) {
    const resolved = resolveSessionConversationRef(sessionKey, opts);
    if (!resolved) {
        return (0, session_key_utils_js_1.parseThreadSessionSuffix)(sessionKey);
    }
    return {
        baseSessionKey: resolved.threadId
            ? resolved.baseSessionKey
            : (0, string_coerce_js_1.normalizeOptionalString)(sessionKey),
        threadId: resolved.threadId,
    };
}
function resolveSessionParentSessionKey(sessionKey) {
    const { baseSessionKey, threadId } = resolveSessionThreadInfo(sessionKey);
    if (!threadId) {
        return null;
    }
    return baseSessionKey ?? null;
}
