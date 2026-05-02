"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getChannelStreamingConfigObject = getChannelStreamingConfigObject;
exports.resolveChannelStreamingChunkMode = resolveChannelStreamingChunkMode;
exports.resolveChannelStreamingBlockEnabled = resolveChannelStreamingBlockEnabled;
exports.resolveChannelStreamingBlockCoalesce = resolveChannelStreamingBlockCoalesce;
exports.resolveChannelStreamingPreviewChunk = resolveChannelStreamingPreviewChunk;
exports.resolveChannelStreamingNativeTransport = resolveChannelStreamingNativeTransport;
exports.resolveChannelPreviewStreamMode = resolveChannelPreviewStreamMode;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function asObjectRecord(value) {
    return value && typeof value === "object" && !Array.isArray(value)
        ? value
        : null;
}
function asTextChunkMode(value) {
    return value === "length" || value === "newline" ? value : undefined;
}
function asBoolean(value) {
    return typeof value === "boolean" ? value : undefined;
}
function normalizeStreamingMode(value) {
    if (typeof value !== "string") {
        return null;
    }
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    return normalized || null;
}
function parsePreviewStreamingMode(value) {
    const normalized = normalizeStreamingMode(value);
    if (normalized === "off" ||
        normalized === "partial" ||
        normalized === "block" ||
        normalized === "progress") {
        return normalized === "progress" ? "partial" : normalized;
    }
    return null;
}
function asBlockStreamingCoalesceConfig(value) {
    return asObjectRecord(value);
}
function asBlockStreamingChunkConfig(value) {
    return asObjectRecord(value);
}
function getChannelStreamingConfigObject(entry) {
    const streaming = asObjectRecord(entry?.streaming);
    return streaming ? streaming : undefined;
}
function resolveChannelStreamingChunkMode(entry) {
    return (asTextChunkMode(getChannelStreamingConfigObject(entry)?.chunkMode) ??
        asTextChunkMode(entry?.chunkMode));
}
function resolveChannelStreamingBlockEnabled(entry) {
    const config = getChannelStreamingConfigObject(entry);
    return asBoolean(config?.block?.enabled) ?? asBoolean(entry?.blockStreaming);
}
function resolveChannelStreamingBlockCoalesce(entry) {
    const config = getChannelStreamingConfigObject(entry);
    return (asBlockStreamingCoalesceConfig(config?.block?.coalesce) ??
        asBlockStreamingCoalesceConfig(entry?.blockStreamingCoalesce));
}
function resolveChannelStreamingPreviewChunk(entry) {
    const config = getChannelStreamingConfigObject(entry);
    return (asBlockStreamingChunkConfig(config?.preview?.chunk) ??
        asBlockStreamingChunkConfig(entry?.draftChunk));
}
function resolveChannelStreamingNativeTransport(entry) {
    const config = getChannelStreamingConfigObject(entry);
    return asBoolean(config?.nativeTransport) ?? asBoolean(entry?.nativeStreaming);
}
function resolveChannelPreviewStreamMode(entry, defaultMode) {
    const parsedStreaming = parsePreviewStreamingMode(getChannelStreamingConfigObject(entry)?.mode ?? entry?.streaming);
    if (parsedStreaming) {
        return parsedStreaming;
    }
    const legacy = parsePreviewStreamingMode(entry?.streamMode);
    if (legacy) {
        return legacy;
    }
    if (typeof entry?.streaming === "boolean") {
        return entry.streaming ? "partial" : "off";
    }
    return defaultMode;
}
