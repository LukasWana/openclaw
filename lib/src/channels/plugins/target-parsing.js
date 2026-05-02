"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveComparableTargetForLoadedChannel = exports.parseExplicitTargetForLoadedChannel = exports.comparableChannelTargetsShareRoute = exports.comparableChannelTargetsMatch = void 0;
exports.parseExplicitTargetForChannel = parseExplicitTargetForChannel;
exports.resolveComparableTargetForChannel = resolveComparableTargetForChannel;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const registry_js_1 = require("../registry.js");
const index_js_1 = require("./index.js");
var target_parsing_loaded_js_1 = require("./target-parsing-loaded.js");
Object.defineProperty(exports, "comparableChannelTargetsMatch", { enumerable: true, get: function () { return target_parsing_loaded_js_1.comparableChannelTargetsMatch; } });
Object.defineProperty(exports, "comparableChannelTargetsShareRoute", { enumerable: true, get: function () { return target_parsing_loaded_js_1.comparableChannelTargetsShareRoute; } });
Object.defineProperty(exports, "parseExplicitTargetForLoadedChannel", { enumerable: true, get: function () { return target_parsing_loaded_js_1.parseExplicitTargetForLoadedChannel; } });
Object.defineProperty(exports, "resolveComparableTargetForLoadedChannel", { enumerable: true, get: function () { return target_parsing_loaded_js_1.resolveComparableTargetForLoadedChannel; } });
function parseWithPlugin(getPlugin, rawChannel, rawTarget) {
    const channel = (0, registry_js_1.normalizeChatChannelId)(rawChannel) ?? (0, index_js_1.normalizeChannelId)(rawChannel);
    if (!channel) {
        return null;
    }
    return getPlugin(channel)?.messaging?.parseExplicitTarget?.({ raw: rawTarget }) ?? null;
}
function parseExplicitTargetForChannel(channel, rawTarget) {
    return parseWithPlugin(index_js_1.getChannelPlugin, channel, rawTarget);
}
function resolveComparableTargetForChannel(params) {
    const rawTo = (0, string_coerce_js_1.normalizeOptionalString)(params.rawTarget);
    if (!rawTo) {
        return null;
    }
    const parsed = parseExplicitTargetForChannel(params.channel, rawTo);
    const fallbackThreadId = (0, string_coerce_js_1.normalizeOptionalThreadValue)(params.fallbackThreadId);
    return {
        rawTo,
        to: parsed?.to ?? rawTo,
        threadId: (0, string_coerce_js_1.normalizeOptionalThreadValue)(parsed?.threadId ?? fallbackThreadId),
        chatType: parsed?.chatType,
    };
}
