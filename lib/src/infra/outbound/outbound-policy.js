"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.enforceCrossContextPolicy = enforceCrossContextPolicy;
exports.buildCrossContextDecoration = buildCrossContextDecoration;
exports.shouldApplyCrossContextMarker = shouldApplyCrossContextMarker;
exports.applyCrossContextDecoration = applyCrossContextDecoration;
const channel_adapters_js_1 = require("./channel-adapters.js");
const target_normalization_js_1 = require("./target-normalization.js");
const target_resolver_js_1 = require("./target-resolver.js");
const CONTEXT_GUARDED_ACTIONS = new Set([
    "send",
    "poll",
    "reply",
    "sendWithEffect",
    "sendAttachment",
    "upload-file",
    "thread-create",
    "thread-reply",
    "sticker",
]);
const CONTEXT_MARKER_ACTIONS = new Set([
    "send",
    "poll",
    "reply",
    "sendWithEffect",
    "sendAttachment",
    "upload-file",
    "thread-reply",
    "sticker",
]);
function resolveContextGuardTarget(action, params) {
    if (!CONTEXT_GUARDED_ACTIONS.has(action)) {
        return undefined;
    }
    if (action === "thread-reply" || action === "thread-create") {
        if (typeof params.channelId === "string") {
            return params.channelId;
        }
        if (typeof params.to === "string") {
            return params.to;
        }
        return undefined;
    }
    if (typeof params.to === "string") {
        return params.to;
    }
    if (typeof params.channelId === "string") {
        return params.channelId;
    }
    return undefined;
}
function normalizeTarget(channel, raw) {
    return (0, target_normalization_js_1.normalizeTargetForProvider)(channel, raw) ?? raw.trim();
}
function isCrossContextTarget(params) {
    const currentTarget = params.toolContext?.currentChannelId?.trim();
    if (!currentTarget) {
        return false;
    }
    const normalizedTarget = normalizeTarget(params.channel, params.target);
    const normalizedCurrent = normalizeTarget(params.channel, currentTarget);
    if (!normalizedTarget || !normalizedCurrent) {
        return false;
    }
    return normalizedTarget !== normalizedCurrent;
}
function enforceCrossContextPolicy(params) {
    const currentTarget = params.toolContext?.currentChannelId?.trim();
    if (!currentTarget) {
        return;
    }
    if (!CONTEXT_GUARDED_ACTIONS.has(params.action)) {
        return;
    }
    if (params.cfg.tools?.message?.allowCrossContextSend) {
        return;
    }
    const currentProvider = params.toolContext?.currentChannelProvider;
    const allowWithinProvider = params.cfg.tools?.message?.crossContext?.allowWithinProvider !== false;
    const allowAcrossProviders = params.cfg.tools?.message?.crossContext?.allowAcrossProviders === true;
    if (currentProvider && currentProvider !== params.channel) {
        if (!allowAcrossProviders) {
            throw new Error(`Cross-context messaging denied: action=${params.action} target provider "${params.channel}" while bound to "${currentProvider}".`);
        }
        return;
    }
    if (allowWithinProvider) {
        return;
    }
    const target = resolveContextGuardTarget(params.action, params.args);
    if (!target) {
        return;
    }
    if (!isCrossContextTarget({ channel: params.channel, target, toolContext: params.toolContext })) {
        return;
    }
    throw new Error(`Cross-context messaging denied: action=${params.action} target="${target}" while bound to "${currentTarget}" (channel=${params.channel}).`);
}
async function buildCrossContextDecoration(params) {
    if (!params.toolContext?.currentChannelId) {
        return null;
    }
    // Skip decoration for direct tool sends (agent composing, not forwarding)
    if (params.toolContext.skipCrossContextDecoration) {
        return null;
    }
    if (!isCrossContextTarget(params)) {
        return null;
    }
    const markerConfig = params.cfg.tools?.message?.crossContext?.marker;
    if (markerConfig?.enabled === false) {
        return null;
    }
    const currentName = (await (0, target_resolver_js_1.lookupDirectoryDisplay)({
        cfg: params.cfg,
        channel: params.channel,
        targetId: params.toolContext.currentChannelId,
        accountId: params.accountId ?? undefined,
    })) ?? params.toolContext.currentChannelId;
    // Don't force group formatting here; currentChannelId can be a DM or a group.
    const originLabel = (0, target_resolver_js_1.formatTargetDisplay)({
        channel: params.channel,
        target: params.toolContext.currentChannelId,
        display: currentName,
    });
    const prefixTemplate = markerConfig?.prefix ?? "[from {channel}] ";
    const suffixTemplate = markerConfig?.suffix ?? "";
    const prefix = prefixTemplate.replaceAll("{channel}", originLabel);
    const suffix = suffixTemplate.replaceAll("{channel}", originLabel);
    const adapter = (0, channel_adapters_js_1.getChannelMessageAdapter)(params.channel);
    const componentsBuilder = adapter.supportsComponentsV2
        ? adapter.buildCrossContextComponents
            ? (message) => adapter.buildCrossContextComponents({
                originLabel,
                message,
                cfg: params.cfg,
                accountId: params.accountId ?? undefined,
            })
            : undefined
        : undefined;
    return { prefix, suffix, componentsBuilder };
}
function shouldApplyCrossContextMarker(action) {
    return CONTEXT_MARKER_ACTIONS.has(action);
}
function applyCrossContextDecoration(params) {
    const useComponents = params.preferComponents && params.decoration.componentsBuilder;
    if (useComponents) {
        return {
            message: params.message,
            componentsBuilder: params.decoration.componentsBuilder,
            usedComponents: true,
        };
    }
    const message = `${params.decoration.prefix}${params.message}${params.decoration.suffix}`;
    return { message, usedComponents: false };
}
