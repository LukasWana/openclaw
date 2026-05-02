"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionResetPolicy = exports.resolveDailyResetAtMs = exports.evaluateSessionFreshness = exports.DEFAULT_RESET_MODE = exports.DEFAULT_RESET_AT_HOUR = void 0;
exports.isThreadSessionKey = isThreadSessionKey;
exports.resolveSessionResetType = resolveSessionResetType;
exports.resolveThreadFlag = resolveThreadFlag;
exports.resolveChannelResetConfig = resolveChannelResetConfig;
const session_thread_info_loaded_js_1 = require("../../channels/plugins/session-thread-info-loaded.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
var reset_policy_js_1 = require("./reset-policy.js");
Object.defineProperty(exports, "DEFAULT_RESET_AT_HOUR", { enumerable: true, get: function () { return reset_policy_js_1.DEFAULT_RESET_AT_HOUR; } });
Object.defineProperty(exports, "DEFAULT_RESET_MODE", { enumerable: true, get: function () { return reset_policy_js_1.DEFAULT_RESET_MODE; } });
Object.defineProperty(exports, "evaluateSessionFreshness", { enumerable: true, get: function () { return reset_policy_js_1.evaluateSessionFreshness; } });
Object.defineProperty(exports, "resolveDailyResetAtMs", { enumerable: true, get: function () { return reset_policy_js_1.resolveDailyResetAtMs; } });
Object.defineProperty(exports, "resolveSessionResetPolicy", { enumerable: true, get: function () { return reset_policy_js_1.resolveSessionResetPolicy; } });
const GROUP_SESSION_MARKERS = [":group:", ":channel:"];
function isThreadSessionKey(sessionKey) {
    return Boolean((0, session_thread_info_loaded_js_1.resolveLoadedSessionThreadInfo)(sessionKey).threadId);
}
function resolveSessionResetType(params) {
    if (params.isThread || isThreadSessionKey(params.sessionKey)) {
        return "thread";
    }
    if (params.isGroup) {
        return "group";
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.sessionKey);
    if (GROUP_SESSION_MARKERS.some((marker) => normalized.includes(marker))) {
        return "group";
    }
    return "direct";
}
function resolveThreadFlag(params) {
    if (params.messageThreadId != null) {
        return true;
    }
    if (params.threadLabel?.trim()) {
        return true;
    }
    if (params.threadStarterBody?.trim()) {
        return true;
    }
    if (params.parentSessionKey?.trim()) {
        return true;
    }
    return isThreadSessionKey(params.sessionKey);
}
function resolveChannelResetConfig(params) {
    const resetByChannel = params.sessionCfg?.resetByChannel;
    if (!resetByChannel) {
        return undefined;
    }
    const normalized = (0, message_channel_js_1.normalizeMessageChannel)(params.channel);
    const fallback = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.channel);
    const key = normalized ?? fallback;
    if (!key) {
        return undefined;
    }
    return resetByChannel[key];
}
