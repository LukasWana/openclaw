"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isBinaryThinkingProvider = isBinaryThinkingProvider;
exports.supportsBuiltInXHighThinking = supportsBuiltInXHighThinking;
exports.normalizeThinkLevel = normalizeThinkLevel;
exports.listThinkingLevels = listThinkingLevels;
exports.listThinkingLevelLabels = listThinkingLevelLabels;
exports.formatThinkingLevels = formatThinkingLevels;
exports.formatXHighModelHint = formatXHighModelHint;
exports.resolveThinkingDefaultForModel = resolveThinkingDefaultForModel;
exports.normalizeVerboseLevel = normalizeVerboseLevel;
exports.normalizeTraceLevel = normalizeTraceLevel;
exports.normalizeNoticeLevel = normalizeNoticeLevel;
exports.normalizeUsageDisplay = normalizeUsageDisplay;
exports.resolveResponseUsageMode = resolveResponseUsageMode;
exports.normalizeFastMode = normalizeFastMode;
exports.normalizeElevatedLevel = normalizeElevatedLevel;
exports.resolveElevatedMode = resolveElevatedMode;
exports.normalizeReasoningLevel = normalizeReasoningLevel;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const BASE_THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "adaptive"];
const NO_THINKING_LEVELS = [...BASE_THINKING_LEVELS];
function isBinaryThinkingProvider(provider) {
    void provider;
    return false;
}
function supportsBuiltInXHighThinking(provider, model) {
    void provider;
    void model;
    return false;
}
// Normalize user-provided thinking level strings to the canonical enum.
function normalizeThinkLevel(raw) {
    const key = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!key) {
        return undefined;
    }
    const collapsed = key.replace(/[\s_-]+/g, "");
    if (collapsed === "adaptive" || collapsed === "auto") {
        return "adaptive";
    }
    if (collapsed === "xhigh" || collapsed === "extrahigh") {
        return "xhigh";
    }
    if (["off"].includes(key)) {
        return "off";
    }
    if (["on", "enable", "enabled"].includes(key)) {
        return "low";
    }
    if (["min", "minimal"].includes(key)) {
        return "minimal";
    }
    if (["low", "thinkhard", "think-hard", "think_hard"].includes(key)) {
        return "low";
    }
    if (["mid", "med", "medium", "thinkharder", "think-harder", "harder"].includes(key)) {
        return "medium";
    }
    if (["high", "ultra", "ultrathink", "think-hard", "thinkhardest", "highest", "max"].includes(key)) {
        return "high";
    }
    if (["think"].includes(key)) {
        return "minimal";
    }
    return undefined;
}
function listThinkingLevels(_provider, _model) {
    return [...NO_THINKING_LEVELS];
}
function listThinkingLevelLabels(provider, model) {
    if (isBinaryThinkingProvider(provider)) {
        return ["off", "on"];
    }
    return listThinkingLevels(provider, model);
}
function formatThinkingLevels(provider, model, separator = ", ") {
    return listThinkingLevelLabels(provider, model).join(separator);
}
function formatXHighModelHint() {
    return "provider models that advertise xhigh reasoning";
}
function resolveThinkingDefaultForModel(params) {
    const candidate = params.catalog?.find((entry) => entry.provider === params.provider && entry.id === params.model);
    if (candidate?.reasoning) {
        return "low";
    }
    return "off";
}
function normalizeOnOffFullLevel(raw) {
    const key = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!key) {
        return undefined;
    }
    if (["off", "false", "no", "0"].includes(key)) {
        return "off";
    }
    if (["full", "all", "everything"].includes(key)) {
        return "full";
    }
    if (["on", "minimal", "true", "yes", "1"].includes(key)) {
        return "on";
    }
    return undefined;
}
function normalizeVerboseLevel(raw) {
    return normalizeOnOffFullLevel(raw);
}
function normalizeTraceLevel(raw) {
    const key = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!key) {
        return undefined;
    }
    if (["off", "false", "no", "0"].includes(key)) {
        return "off";
    }
    if (["on", "true", "yes", "1"].includes(key)) {
        return "on";
    }
    if (["raw", "unfiltered"].includes(key)) {
        return "raw";
    }
    return undefined;
}
function normalizeNoticeLevel(raw) {
    return normalizeOnOffFullLevel(raw);
}
function normalizeUsageDisplay(raw) {
    if (!raw) {
        return undefined;
    }
    const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (["off", "false", "no", "0", "disable", "disabled"].includes(key)) {
        return "off";
    }
    if (["on", "true", "yes", "1", "enable", "enabled"].includes(key)) {
        return "tokens";
    }
    if (["tokens", "token", "tok", "minimal", "min"].includes(key)) {
        return "tokens";
    }
    if (["full", "session"].includes(key)) {
        return "full";
    }
    return undefined;
}
function resolveResponseUsageMode(raw) {
    return normalizeUsageDisplay(raw) ?? "off";
}
function normalizeFastMode(raw) {
    if (typeof raw === "boolean") {
        return raw;
    }
    if (!raw) {
        return undefined;
    }
    const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (["off", "false", "no", "0", "disable", "disabled", "normal"].includes(key)) {
        return false;
    }
    if (["on", "true", "yes", "1", "enable", "enabled", "fast"].includes(key)) {
        return true;
    }
    return undefined;
}
function normalizeElevatedLevel(raw) {
    if (!raw) {
        return undefined;
    }
    const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (["off", "false", "no", "0"].includes(key)) {
        return "off";
    }
    if (["full", "auto", "auto-approve", "autoapprove"].includes(key)) {
        return "full";
    }
    if (["ask", "prompt", "approval", "approve"].includes(key)) {
        return "ask";
    }
    if (["on", "true", "yes", "1"].includes(key)) {
        return "on";
    }
    return undefined;
}
function resolveElevatedMode(level) {
    if (!level || level === "off") {
        return "off";
    }
    if (level === "full") {
        return "full";
    }
    return "ask";
}
function normalizeReasoningLevel(raw) {
    if (!raw) {
        return undefined;
    }
    const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (["off", "false", "no", "0", "hide", "hidden", "disable", "disabled"].includes(key)) {
        return "off";
    }
    if (["on", "true", "yes", "1", "show", "visible", "enable", "enabled"].includes(key)) {
        return "on";
    }
    if (["stream", "streaming", "draft", "live"].includes(key)) {
        return "stream";
    }
    return undefined;
}
