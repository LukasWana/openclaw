"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatDurationCompact = void 0;
exports.formatTokenShort = formatTokenShort;
exports.truncateLine = truncateLine;
exports.resolveTotalTokens = resolveTotalTokens;
exports.resolveIoTokens = resolveIoTokens;
exports.formatTokenUsageDisplay = formatTokenUsageDisplay;
var format_duration_ts_1 = require("../infra/format-time/format-duration.ts");
Object.defineProperty(exports, "formatDurationCompact", { enumerable: true, get: function () { return format_duration_ts_1.formatDurationCompact; } });
function formatTokenShort(value) {
    if (!value || !Number.isFinite(value) || value <= 0) {
        return undefined;
    }
    const n = Math.floor(value);
    if (n < 1000) {
        return `${n}`;
    }
    if (n < 10000) {
        return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
    }
    if (n < 1000000) {
        return `${Math.round(n / 1000)}k`;
    }
    return `${(n / 1000000).toFixed(1).replace(/\.0$/, "")}m`;
}
function truncateLine(value, maxLength) {
    if (value.length <= maxLength) {
        return value;
    }
    return `${value.slice(0, maxLength).trimEnd()}...`;
}
function resolveTotalTokens(entry) {
    if (!entry || typeof entry !== "object") {
        return undefined;
    }
    if (typeof entry.totalTokens === "number" && Number.isFinite(entry.totalTokens)) {
        return entry.totalTokens;
    }
    const input = typeof entry.inputTokens === "number" ? entry.inputTokens : 0;
    const output = typeof entry.outputTokens === "number" ? entry.outputTokens : 0;
    const total = input + output;
    return total > 0 ? total : undefined;
}
function resolveIoTokens(entry) {
    if (!entry || typeof entry !== "object") {
        return undefined;
    }
    const input = typeof entry.inputTokens === "number" && Number.isFinite(entry.inputTokens)
        ? entry.inputTokens
        : 0;
    const output = typeof entry.outputTokens === "number" && Number.isFinite(entry.outputTokens)
        ? entry.outputTokens
        : 0;
    const total = input + output;
    if (total <= 0) {
        return undefined;
    }
    return { input, output, total };
}
function formatTokenUsageDisplay(entry) {
    const io = resolveIoTokens(entry);
    const promptCache = resolveTotalTokens(entry);
    const parts = [];
    if (io) {
        const input = formatTokenShort(io.input) ?? "0";
        const output = formatTokenShort(io.output) ?? "0";
        parts.push(`tokens ${formatTokenShort(io.total)} (in ${input} / out ${output})`);
    }
    else if (typeof promptCache === "number" && promptCache > 0) {
        parts.push(`tokens ${formatTokenShort(promptCache)} prompt/cache`);
    }
    if (typeof promptCache === "number" && io && promptCache > io.total) {
        parts.push(`prompt/cache ${formatTokenShort(promptCache)}`);
    }
    return parts.join(", ");
}
