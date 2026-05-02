"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveQueueSettings = resolveQueueSettings;
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const normalize_js_1 = require("./normalize.js");
const state_js_1 = require("./state.js");
function defaultQueueModeForChannel(_channel) {
    return "collect";
}
/** Resolve per-channel debounce override from debounceMsByChannel map. */
function resolveChannelDebounce(byChannel, channelKey) {
    if (!channelKey || !byChannel) {
        return undefined;
    }
    const value = byChannel[channelKey];
    return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : undefined;
}
function resolveQueueSettings(params) {
    const channelKey = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.channel);
    const queueCfg = params.cfg.messages?.queue;
    const providerModeRaw = channelKey && queueCfg?.byChannel
        ? queueCfg.byChannel[channelKey]
        : undefined;
    const resolvedMode = params.inlineMode ??
        (0, normalize_js_1.normalizeQueueMode)(params.sessionEntry?.queueMode) ??
        (0, normalize_js_1.normalizeQueueMode)(providerModeRaw) ??
        (0, normalize_js_1.normalizeQueueMode)(queueCfg?.mode) ??
        defaultQueueModeForChannel(channelKey);
    const debounceRaw = params.inlineOptions?.debounceMs ??
        params.sessionEntry?.queueDebounceMs ??
        resolveChannelDebounce(queueCfg?.debounceMsByChannel, channelKey) ??
        params.pluginDebounceMs ??
        queueCfg?.debounceMs ??
        state_js_1.DEFAULT_QUEUE_DEBOUNCE_MS;
    const capRaw = params.inlineOptions?.cap ??
        params.sessionEntry?.queueCap ??
        queueCfg?.cap ??
        state_js_1.DEFAULT_QUEUE_CAP;
    const dropRaw = params.inlineOptions?.dropPolicy ??
        params.sessionEntry?.queueDrop ??
        (0, normalize_js_1.normalizeQueueDropPolicy)(queueCfg?.drop) ??
        state_js_1.DEFAULT_QUEUE_DROP;
    return {
        mode: resolvedMode,
        debounceMs: typeof debounceRaw === "number" ? Math.max(0, debounceRaw) : undefined,
        cap: typeof capRaw === "number" ? Math.max(1, Math.floor(capRaw)) : undefined,
        dropPolicy: dropRaw,
    };
}
