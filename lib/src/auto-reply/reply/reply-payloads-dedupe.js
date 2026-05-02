"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.filterMessagingToolDuplicates = filterMessagingToolDuplicates;
exports.filterMessagingToolMediaDuplicates = filterMessagingToolMediaDuplicates;
exports.shouldSuppressMessagingToolReplies = shouldSuppressMessagingToolReplies;
const pi_embedded_helpers_js_1 = require("../../agents/pi-embedded-helpers.js");
const index_js_1 = require("../../channels/plugins/index.js");
const registry_js_1 = require("../../channels/registry.js");
const target_normalization_js_1 = require("../../infra/outbound/target-normalization.js");
const account_id_js_1 = require("../../routing/account-id.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function filterMessagingToolDuplicates(params) {
    const { payloads, sentTexts } = params;
    if (sentTexts.length === 0) {
        return payloads;
    }
    return payloads.filter((payload) => !(0, pi_embedded_helpers_js_1.isMessagingToolDuplicate)(payload.text ?? "", sentTexts));
}
function filterMessagingToolMediaDuplicates(params) {
    const normalizeMediaForDedupe = (value) => {
        const trimmed = value.trim();
        if (!trimmed) {
            return "";
        }
        if (!(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed).startsWith("file://")) {
            return trimmed;
        }
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol === "file:") {
                return decodeURIComponent(parsed.pathname || "");
            }
        }
        catch {
            // Keep fallback below for non-URL-like inputs.
        }
        return trimmed.replace(/^file:\/\//i, "");
    };
    const { payloads, sentMediaUrls } = params;
    if (sentMediaUrls.length === 0) {
        return payloads;
    }
    const sentSet = new Set(sentMediaUrls.map(normalizeMediaForDedupe).filter(Boolean));
    return payloads.map((payload) => {
        const mediaUrl = payload.mediaUrl;
        const mediaUrls = payload.mediaUrls;
        const stripSingle = mediaUrl && sentSet.has(normalizeMediaForDedupe(mediaUrl));
        const filteredUrls = mediaUrls?.filter((u) => !sentSet.has(normalizeMediaForDedupe(u)));
        if (!stripSingle && (!mediaUrls || filteredUrls?.length === mediaUrls.length)) {
            return payload;
        }
        return {
            ...payload,
            mediaUrl: stripSingle ? undefined : mediaUrl,
            mediaUrls: filteredUrls?.length ? filteredUrls : undefined,
        };
    });
}
function normalizeProviderForComparison(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    const normalizedChannel = (0, registry_js_1.normalizeAnyChannelId)(trimmed);
    if (normalizedChannel) {
        return normalizedChannel;
    }
    return lowered;
}
function normalizeThreadIdForComparison(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    if (/^-?\d+$/.test(trimmed)) {
        return String(Number.parseInt(trimmed, 10));
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
}
function resolveTargetProviderForComparison(params) {
    const targetProvider = normalizeProviderForComparison(params.targetProvider);
    if (!targetProvider || targetProvider === "message") {
        return params.currentProvider;
    }
    return targetProvider;
}
function targetsMatchForSuppression(params) {
    const pluginMatch = (0, index_js_1.getChannelPlugin)(params.provider)?.outbound?.targetsMatchForReplySuppression;
    if (pluginMatch) {
        return pluginMatch({
            originTarget: params.originTarget,
            targetKey: params.targetKey,
            targetThreadId: normalizeThreadIdForComparison(params.targetThreadId),
        });
    }
    return params.targetKey === params.originTarget;
}
function shouldSuppressMessagingToolReplies(params) {
    const provider = normalizeProviderForComparison(params.messageProvider);
    if (!provider) {
        return false;
    }
    const originRawTarget = (0, string_coerce_js_1.normalizeOptionalString)(params.originatingTo);
    const originAccount = (0, account_id_js_1.normalizeOptionalAccountId)(params.accountId);
    const sentTargets = params.messagingToolSentTargets ?? [];
    if (sentTargets.length === 0) {
        return false;
    }
    return sentTargets.some((target) => {
        const targetProvider = resolveTargetProviderForComparison({
            currentProvider: provider,
            targetProvider: target?.provider,
        });
        if (targetProvider !== provider) {
            return false;
        }
        const targetAccount = (0, account_id_js_1.normalizeOptionalAccountId)(target.accountId);
        if (originAccount && targetAccount && originAccount !== targetAccount) {
            return false;
        }
        const targetRaw = (0, string_coerce_js_1.normalizeOptionalString)(target.to);
        if (originRawTarget && targetRaw === originRawTarget && !target.threadId) {
            return true;
        }
        const originTarget = (0, target_normalization_js_1.normalizeTargetForProvider)(provider, originRawTarget);
        if (!originTarget) {
            return false;
        }
        const targetKey = (0, target_normalization_js_1.normalizeTargetForProvider)(targetProvider, targetRaw);
        if (!targetKey) {
            return false;
        }
        return targetsMatchForSuppression({
            provider,
            originTarget,
            targetKey,
            targetThreadId: target.threadId,
        });
    });
}
