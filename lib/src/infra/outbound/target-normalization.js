"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.normalizeChannelTargetInput = normalizeChannelTargetInput;
exports.normalizeTargetForProvider = normalizeTargetForProvider;
exports.resolveNormalizedTargetInput = resolveNormalizedTargetInput;
exports.looksLikeTargetId = looksLikeTargetId;
exports.maybeResolvePluginMessagingTarget = maybeResolvePluginMessagingTarget;
exports.buildTargetResolverSignature = buildTargetResolverSignature;
const registry_loaded_read_js_1 = require("../../channels/plugins/registry-loaded-read.js");
const runtime_js_1 = require("../../plugins/runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function normalizeChannelTargetInput(raw) {
    return raw.trim();
}
const targetNormalizerCacheByChannelId = new Map();
function resetTargetNormalizerCacheForTests() {
    targetNormalizerCacheByChannelId.clear();
}
exports.__testing = {
    resetTargetNormalizerCacheForTests,
};
function resolveTargetNormalizer(channelId) {
    const version = (0, runtime_js_1.getActivePluginChannelRegistryVersion)();
    const cached = targetNormalizerCacheByChannelId.get(channelId);
    if (cached && cached.version === version) {
        return cached.normalizer;
    }
    const plugin = (0, registry_loaded_read_js_1.getLoadedChannelPluginForRead)(channelId);
    const normalizer = plugin?.messaging?.normalizeTarget;
    targetNormalizerCacheByChannelId.set(channelId, {
        version,
        normalizer,
    });
    return normalizer;
}
function normalizeTargetForProvider(provider, raw) {
    if (!raw) {
        return undefined;
    }
    const fallback = (0, string_coerce_js_1.normalizeOptionalString)(raw);
    if (!fallback) {
        return undefined;
    }
    const providerId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(provider);
    const normalizer = providerId ? resolveTargetNormalizer(providerId) : undefined;
    return (0, string_coerce_js_1.normalizeOptionalString)(normalizer?.(raw) ?? fallback);
}
function resolveNormalizedTargetInput(provider, raw) {
    const trimmed = normalizeChannelTargetInput(raw ?? "");
    if (!trimmed) {
        return undefined;
    }
    return {
        raw: trimmed,
        normalized: normalizeTargetForProvider(provider, trimmed) ?? trimmed,
    };
}
function looksLikeTargetId(params) {
    const normalizedInput = params.normalized ?? normalizeTargetForProvider(params.channel, params.raw);
    const lookup = (0, registry_loaded_read_js_1.getLoadedChannelPluginForRead)(params.channel)?.messaging?.targetResolver
        ?.looksLikeId;
    if (lookup) {
        return lookup(params.raw, normalizedInput ?? params.raw);
    }
    if (/^(channel|group|user):/i.test(params.raw)) {
        return true;
    }
    if (/^[@#]/.test(params.raw)) {
        return true;
    }
    if (/^\+?\d{6,}$/.test(params.raw)) {
        return true;
    }
    if (params.raw.includes("@thread")) {
        return true;
    }
    return /^(conversation|user):/i.test(params.raw);
}
async function maybeResolvePluginMessagingTarget(params) {
    const normalizedInput = resolveNormalizedTargetInput(params.channel, params.input);
    if (!normalizedInput) {
        return undefined;
    }
    const resolver = (0, registry_loaded_read_js_1.getLoadedChannelPluginForRead)(params.channel)?.messaging?.targetResolver;
    if (!resolver?.resolveTarget) {
        return undefined;
    }
    if (params.requireIdLike &&
        !looksLikeTargetId({
            channel: params.channel,
            raw: normalizedInput.raw,
            normalized: normalizedInput.normalized,
        })) {
        return undefined;
    }
    const resolved = await resolver.resolveTarget({
        cfg: params.cfg,
        accountId: params.accountId,
        input: normalizedInput.raw,
        normalized: normalizedInput.normalized,
        preferredKind: params.preferredKind,
    });
    if (!resolved) {
        return undefined;
    }
    return {
        to: resolved.to,
        kind: resolved.kind,
        display: resolved.display,
        source: resolved.source ?? "normalized",
    };
}
function buildTargetResolverSignature(channel) {
    const plugin = (0, registry_loaded_read_js_1.getLoadedChannelPluginForRead)(channel);
    const resolver = plugin?.messaging?.targetResolver;
    const hint = resolver?.hint ?? "";
    const looksLike = resolver?.looksLikeId;
    const source = looksLike ? looksLike.toString() : "";
    return hashSignature(`${hint}|${source}`);
}
function hashSignature(value) {
    let hash = 5381;
    for (let i = 0; i < value.length; i += 1) {
        hash = ((hash << 5) + hash) ^ value.charCodeAt(i);
    }
    return (hash >>> 0).toString(36);
}
