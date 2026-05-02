"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseExplicitTargetForLoadedChannel = parseExplicitTargetForLoadedChannel;
exports.resolveComparableTargetForLoadedChannel = resolveComparableTargetForLoadedChannel;
exports.comparableChannelTargetsMatch = comparableChannelTargetsMatch;
exports.comparableChannelTargetsShareRoute = comparableChannelTargetsShareRoute;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const registry_loaded_read_js_1 = require("./registry-loaded-read.js");
function parseExplicitTargetForLoadedChannel(channel, rawTarget) {
    const resolvedChannel = (0, string_coerce_js_1.normalizeOptionalString)(channel);
    if (!resolvedChannel) {
        return null;
    }
    return ((0, registry_loaded_read_js_1.getLoadedChannelPluginForRead)(resolvedChannel)?.messaging?.parseExplicitTarget?.({
        raw: rawTarget,
    }) ?? null);
}
function resolveComparableTargetForLoadedChannel(params) {
    const rawTo = (0, string_coerce_js_1.normalizeOptionalString)(params.rawTarget);
    if (!rawTo) {
        return null;
    }
    const parsed = parseExplicitTargetForLoadedChannel(params.channel, rawTo);
    const fallbackThreadId = (0, string_coerce_js_1.normalizeOptionalThreadValue)(params.fallbackThreadId);
    return {
        rawTo,
        to: parsed?.to ?? rawTo,
        threadId: (0, string_coerce_js_1.normalizeOptionalThreadValue)(parsed?.threadId ?? fallbackThreadId),
        chatType: parsed?.chatType,
    };
}
function comparableChannelTargetsMatch(params) {
    const left = params.left;
    const right = params.right;
    if (!left || !right) {
        return false;
    }
    return left.to === right.to && left.threadId === right.threadId;
}
function comparableChannelTargetsShareRoute(params) {
    const left = params.left;
    const right = params.right;
    if (!left || !right) {
        return false;
    }
    if (left.to !== right.to) {
        return false;
    }
    if (left.threadId == null || right.threadId == null) {
        return true;
    }
    return left.threadId === right.threadId;
}
