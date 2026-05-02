"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatDaemonRuntimeShort = exports.formatPromptCacheCompact = exports.formatTokensCompact = exports.formatDuration = exports.formatKTokens = exports.shortenText = void 0;
const format_duration_ts_1 = require("../infra/format-time/format-duration.ts");
const runtime_status_ts_1 = require("../infra/runtime-status.ts");
const string_coerce_js_1 = require("../shared/string-coerce.js");
var text_format_js_1 = require("./text-format.js");
Object.defineProperty(exports, "shortenText", { enumerable: true, get: function () { return text_format_js_1.shortenText; } });
const formatKTokens = (value) => `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
exports.formatKTokens = formatKTokens;
const formatDuration = (ms) => {
    if (ms == null || !Number.isFinite(ms)) {
        return "unknown";
    }
    return (0, format_duration_ts_1.formatDurationPrecise)(ms, { decimals: 1 });
};
exports.formatDuration = formatDuration;
const formatTokensCompact = (sess) => {
    const used = sess.totalTokens;
    const ctx = sess.contextTokens;
    let result = "";
    if (used == null) {
        result = ctx ? `unknown/${(0, exports.formatKTokens)(ctx)} (?%)` : "unknown used";
    }
    else if (!ctx) {
        result = `${(0, exports.formatKTokens)(used)} used`;
    }
    else {
        const pctLabel = sess.percentUsed != null ? `${sess.percentUsed}%` : "?%";
        result = `${(0, exports.formatKTokens)(used)}/${(0, exports.formatKTokens)(ctx)} (${pctLabel})`;
    }
    const cacheStats = resolvePromptCacheStats(sess);
    if (cacheStats && cacheStats.cacheRead > 0) {
        result += ` · 🗄️ ${cacheStats.hitRate}% cached`;
    }
    return result;
};
exports.formatTokensCompact = formatTokensCompact;
const formatPromptCacheCompact = (sess) => {
    const cacheStats = resolvePromptCacheStats(sess);
    if (!cacheStats) {
        return "";
    }
    const parts = [`${cacheStats.hitRate}% hit`];
    if (cacheStats.cacheRead > 0) {
        parts.push(`read ${(0, exports.formatKTokens)(cacheStats.cacheRead)}`);
    }
    if (cacheStats.cacheWrite > 0) {
        parts.push(`write ${(0, exports.formatKTokens)(cacheStats.cacheWrite)}`);
    }
    return parts.join(" · ");
};
exports.formatPromptCacheCompact = formatPromptCacheCompact;
function resolvePromptCacheStats(sess) {
    const cacheRead = typeof sess.cacheRead === "number" && Number.isFinite(sess.cacheRead) && sess.cacheRead >= 0
        ? sess.cacheRead
        : 0;
    const cacheWrite = typeof sess.cacheWrite === "number" && Number.isFinite(sess.cacheWrite) && sess.cacheWrite >= 0
        ? sess.cacheWrite
        : 0;
    if (cacheRead <= 0 && cacheWrite <= 0) {
        return null;
    }
    const inputTokens = typeof sess.inputTokens === "number" &&
        Number.isFinite(sess.inputTokens) &&
        sess.inputTokens >= 0
        ? sess.inputTokens
        : undefined;
    const promptTokensFromParts = inputTokens != null ? inputTokens + cacheRead + cacheWrite : undefined;
    const used = sess.totalTokens;
    // Legacy entries can carry an undersized totalTokens value. Keep the cache
    // denominator aligned with the prompt-side token fields when available, and
    // never let the fallback denominator drop below the known cached prompt
    // tokens.
    const total = promptTokensFromParts ??
        (typeof used === "number" && Number.isFinite(used) && used > 0
            ? Math.max(used, cacheRead + cacheWrite)
            : cacheRead + cacheWrite);
    return {
        cacheRead,
        cacheWrite,
        hitRate: total > 0 ? Math.round((cacheRead / total) * 100) : 0,
    };
}
const formatDaemonRuntimeShort = (runtime) => {
    if (!runtime) {
        return null;
    }
    const details = [];
    const detail = runtime.detail?.replace(/\s+/g, " ").trim() || "";
    const noisyLaunchctlDetail = runtime.missingUnit === true &&
        (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(detail).includes("could not find service");
    if (detail && !noisyLaunchctlDetail) {
        details.push(detail);
    }
    return (0, runtime_status_ts_1.formatRuntimeStatusWithDetails)({
        status: runtime.status,
        pid: runtime.pid,
        state: runtime.state,
        details,
    });
};
exports.formatDaemonRuntimeShort = formatDaemonRuntimeShort;
