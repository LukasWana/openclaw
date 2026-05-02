"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldLogWs = shouldLogWs;
exports.shortId = shortId;
exports.formatForLog = formatForLog;
exports.summarizeAgentEventForWsLog = summarizeAgentEventForWsLog;
exports.logWs = logWs;
const chalk_1 = __importDefault(require("chalk"));
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const globals_js_1 = require("../globals.js");
const console_js_1 = require("../logging/console.js");
const redact_js_1 = require("../logging/redact.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ws_logging_js_1 = require("./ws-logging.js");
const LOG_VALUE_LIMIT = 240;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WS_LOG_REDACT_OPTIONS = {
    mode: "tools",
    patterns: (0, redact_js_1.getDefaultRedactPatterns)(),
};
const wsInflightCompact = new Map();
let wsLastCompactConnId;
const wsInflightOptimized = new Map();
const wsInflightSince = new Map();
const wsLog = (0, subsystem_js_1.createSubsystemLogger)("gateway/ws");
const WS_META_SKIP_KEYS = new Set(["connId", "id", "method", "ok", "event"]);
function collectWsRestMeta(meta) {
    const restMeta = [];
    if (!meta) {
        return restMeta;
    }
    for (const [key, value] of Object.entries(meta)) {
        if (value === undefined) {
            continue;
        }
        if (WS_META_SKIP_KEYS.has(key)) {
            continue;
        }
        restMeta.push(`${chalk_1.default.dim(key)}=${formatForLog(value)}`);
    }
    return restMeta;
}
function buildWsHeadline(params) {
    if ((params.kind === "req" || params.kind === "res") && params.method) {
        return chalk_1.default.bold(params.method);
    }
    if (params.kind === "event" && params.event) {
        return chalk_1.default.bold(params.event);
    }
    return undefined;
}
function buildWsStatusToken(kind, ok) {
    if (kind !== "res" || ok === undefined) {
        return undefined;
    }
    return ok ? chalk_1.default.greenBright("✓") : chalk_1.default.redBright("✗");
}
function logWsInfoLine(params) {
    const tokens = [
        params.prefix,
        params.statusToken,
        params.headline,
        params.durationToken,
        ...params.restMeta,
        ...params.trailing,
    ].filter((t) => Boolean(t));
    wsLog.info(tokens.join(" "));
}
function shouldLogWs() {
    return (0, console_js_1.shouldLogSubsystemToConsole)("gateway/ws");
}
function shortId(value) {
    const s = value.trim();
    if (UUID_RE.test(s)) {
        return `${s.slice(0, 8)}…${s.slice(-4)}`;
    }
    if (s.length <= 24) {
        return s;
    }
    return `${s.slice(0, 12)}…${s.slice(-4)}`;
}
function formatForLog(value) {
    try {
        if (value instanceof Error) {
            const parts = [];
            if (value.name) {
                parts.push(value.name);
            }
            if (value.message) {
                parts.push(value.message);
            }
            const code = "code" in value && (typeof value.code === "string" || typeof value.code === "number")
                ? String(value.code)
                : "";
            if (code) {
                parts.push(`code=${code}`);
            }
            const combined = parts.filter(Boolean).join(": ").trim();
            if (combined) {
                return combined.length > LOG_VALUE_LIMIT
                    ? `${combined.slice(0, LOG_VALUE_LIMIT)}...`
                    : combined;
            }
        }
        if (value && typeof value === "object") {
            const rec = value;
            if (typeof rec.message === "string" && rec.message.trim()) {
                const name = typeof rec.name === "string" ? rec.name.trim() : "";
                const code = typeof rec.code === "string" || typeof rec.code === "number" ? String(rec.code) : "";
                const parts = [name, rec.message.trim()].filter(Boolean);
                if (code) {
                    parts.push(`code=${code}`);
                }
                const combined = parts.join(": ").trim();
                return combined.length > LOG_VALUE_LIMIT
                    ? `${combined.slice(0, LOG_VALUE_LIMIT)}...`
                    : combined;
            }
        }
        const str = typeof value === "string" || typeof value === "number"
            ? String(value)
            : JSON.stringify(value);
        if (!str) {
            return "";
        }
        const redacted = (0, redact_js_1.redactSensitiveText)(str, WS_LOG_REDACT_OPTIONS);
        return redacted.length > LOG_VALUE_LIMIT
            ? `${redacted.slice(0, LOG_VALUE_LIMIT)}...`
            : redacted;
    }
    catch {
        return String(value);
    }
}
function compactPreview(input, maxLen = 160) {
    const oneLine = input.replace(/\s+/g, " ").trim();
    if (oneLine.length <= maxLen) {
        return oneLine;
    }
    return `${oneLine.slice(0, Math.max(0, maxLen - 1))}…`;
}
function summarizeAgentEventForWsLog(payload) {
    if (!payload || typeof payload !== "object") {
        return {};
    }
    const rec = payload;
    const runId = (0, string_coerce_js_1.readStringValue)(rec.runId);
    const stream = (0, string_coerce_js_1.readStringValue)(rec.stream);
    const seq = typeof rec.seq === "number" ? rec.seq : undefined;
    const sessionKey = (0, string_coerce_js_1.readStringValue)(rec.sessionKey);
    const data = rec.data && typeof rec.data === "object" ? rec.data : undefined;
    const extra = {};
    if (runId) {
        extra.run = shortId(runId);
    }
    if (sessionKey) {
        const parsed = (0, session_key_js_1.parseAgentSessionKey)(sessionKey);
        if (parsed) {
            extra.agent = parsed.agentId;
            extra.session = parsed.rest;
        }
        else {
            extra.session = sessionKey;
        }
    }
    if (stream) {
        extra.stream = stream;
    }
    if (seq !== undefined) {
        extra.aseq = seq;
    }
    if (!data) {
        return extra;
    }
    if (stream === "assistant") {
        const text = (0, string_coerce_js_1.readStringValue)(data.text);
        if (text?.trim()) {
            extra.text = compactPreview(text);
        }
        const mediaCount = (0, reply_payload_1.resolveSendableOutboundReplyParts)({
            mediaUrls: Array.isArray(data.mediaUrls) ? data.mediaUrls : undefined,
        }).mediaCount;
        if (mediaCount > 0) {
            extra.media = mediaCount;
        }
        return extra;
    }
    if (stream === "tool") {
        const phase = (0, string_coerce_js_1.readStringValue)(data.phase);
        const name = (0, string_coerce_js_1.readStringValue)(data.name);
        if (phase || name) {
            extra.tool = `${phase ?? "?"}:${name ?? "?"}`;
        }
        const toolCallId = (0, string_coerce_js_1.readStringValue)(data.toolCallId);
        if (toolCallId) {
            extra.call = shortId(toolCallId);
        }
        const meta = (0, string_coerce_js_1.readStringValue)(data.meta);
        if (meta?.trim()) {
            extra.meta = meta;
        }
        if (typeof data.isError === "boolean") {
            extra.err = data.isError;
        }
        return extra;
    }
    if (stream === "lifecycle") {
        const phase = typeof data.phase === "string" ? data.phase : undefined;
        if (phase) {
            extra.phase = phase;
        }
        if (typeof data.aborted === "boolean") {
            extra.aborted = data.aborted;
        }
        const error = typeof data.error === "string" ? data.error : undefined;
        if (error?.trim()) {
            extra.error = compactPreview(error, 120);
        }
        return extra;
    }
    const reason = typeof data.reason === "string" ? data.reason : undefined;
    if (reason?.trim()) {
        extra.reason = reason;
    }
    return extra;
}
function logWs(direction, kind, meta) {
    if (!(0, console_js_1.shouldLogSubsystemToConsole)("gateway/ws")) {
        return;
    }
    const style = (0, ws_logging_js_1.getGatewayWsLogStyle)();
    if (!(0, globals_js_1.isVerbose)()) {
        logWsOptimized(direction, kind, meta);
        return;
    }
    if (style === "compact" || style === "auto") {
        logWsCompact(direction, kind, meta);
        return;
    }
    const now = Date.now();
    const connId = typeof meta?.connId === "string" ? meta.connId : undefined;
    const id = typeof meta?.id === "string" ? meta.id : undefined;
    const method = typeof meta?.method === "string" ? meta.method : undefined;
    const ok = typeof meta?.ok === "boolean" ? meta.ok : undefined;
    const event = typeof meta?.event === "string" ? meta.event : undefined;
    const inflightKey = connId && id ? `${connId}:${id}` : undefined;
    if (direction === "in" && kind === "req" && inflightKey) {
        wsInflightSince.set(inflightKey, now);
    }
    const durationMs = direction === "out" && kind === "res" && inflightKey
        ? (() => {
            const startedAt = wsInflightSince.get(inflightKey);
            if (startedAt === undefined) {
                return undefined;
            }
            wsInflightSince.delete(inflightKey);
            return now - startedAt;
        })()
        : undefined;
    const dirArrow = direction === "in" ? "←" : "→";
    const dirColor = direction === "in" ? chalk_1.default.greenBright : chalk_1.default.cyanBright;
    const prefix = `${dirColor(dirArrow)} ${chalk_1.default.bold(kind)}`;
    const headline = buildWsHeadline({ kind, method, event });
    const statusToken = buildWsStatusToken(kind, ok);
    const durationToken = typeof durationMs === "number" ? chalk_1.default.dim(`${durationMs}ms`) : undefined;
    const restMeta = collectWsRestMeta(meta);
    const trailing = [];
    if (connId) {
        trailing.push(`${chalk_1.default.dim("conn")}=${chalk_1.default.gray(shortId(connId))}`);
    }
    if (id) {
        trailing.push(`${chalk_1.default.dim("id")}=${chalk_1.default.gray(shortId(id))}`);
    }
    logWsInfoLine({ prefix, statusToken, headline, durationToken, restMeta, trailing });
}
function logWsOptimized(direction, kind, meta) {
    const connId = typeof meta?.connId === "string" ? meta.connId : undefined;
    const id = typeof meta?.id === "string" ? meta.id : undefined;
    const ok = typeof meta?.ok === "boolean" ? meta.ok : undefined;
    const method = typeof meta?.method === "string" ? meta.method : undefined;
    const inflightKey = connId && id ? `${connId}:${id}` : undefined;
    if (direction === "in" && kind === "req" && inflightKey) {
        wsInflightOptimized.set(inflightKey, Date.now());
        if (wsInflightOptimized.size > 2000) {
            wsInflightOptimized.clear();
        }
        return;
    }
    if (kind === "parse-error") {
        const errorMsg = typeof meta?.error === "string" ? formatForLog(meta.error) : undefined;
        wsLog.warn([
            `${chalk_1.default.redBright("✗")} ${chalk_1.default.bold("parse-error")}`,
            errorMsg ? `${chalk_1.default.dim("error")}=${errorMsg}` : undefined,
            `${chalk_1.default.dim("conn")}=${chalk_1.default.gray(shortId(connId ?? "?"))}`,
        ]
            .filter((t) => Boolean(t))
            .join(" "));
        return;
    }
    if (direction !== "out" || kind !== "res") {
        return;
    }
    const startedAt = inflightKey ? wsInflightOptimized.get(inflightKey) : undefined;
    if (inflightKey) {
        wsInflightOptimized.delete(inflightKey);
    }
    const durationMs = typeof startedAt === "number" ? Date.now() - startedAt : undefined;
    const shouldLog = ok === false || (typeof durationMs === "number" && durationMs >= ws_logging_js_1.DEFAULT_WS_SLOW_MS);
    if (!shouldLog) {
        return;
    }
    const statusToken = buildWsStatusToken("res", ok);
    const durationToken = typeof durationMs === "number" ? chalk_1.default.dim(`${durationMs}ms`) : undefined;
    const restMeta = collectWsRestMeta(meta);
    logWsInfoLine({
        prefix: `${chalk_1.default.yellowBright("⇄")} ${chalk_1.default.bold("res")}`,
        statusToken,
        headline: method ? chalk_1.default.bold(method) : undefined,
        durationToken,
        restMeta,
        trailing: [
            connId ? `${chalk_1.default.dim("conn")}=${chalk_1.default.gray(shortId(connId))}` : "",
            id ? `${chalk_1.default.dim("id")}=${chalk_1.default.gray(shortId(id))}` : "",
        ].filter(Boolean),
    });
}
function logWsCompact(direction, kind, meta) {
    const now = Date.now();
    const connId = typeof meta?.connId === "string" ? meta.connId : undefined;
    const id = typeof meta?.id === "string" ? meta.id : undefined;
    const method = typeof meta?.method === "string" ? meta.method : undefined;
    const ok = typeof meta?.ok === "boolean" ? meta.ok : undefined;
    const inflightKey = connId && id ? `${connId}:${id}` : undefined;
    if (kind === "req" && direction === "in" && inflightKey) {
        wsInflightCompact.set(inflightKey, { ts: now, method, meta });
        return;
    }
    const compactArrow = (() => {
        if (kind === "req" || kind === "res") {
            return "⇄";
        }
        return direction === "in" ? "←" : "→";
    })();
    const arrowColor = kind === "req" || kind === "res"
        ? chalk_1.default.yellowBright
        : direction === "in"
            ? chalk_1.default.greenBright
            : chalk_1.default.cyanBright;
    const prefix = `${arrowColor(compactArrow)} ${chalk_1.default.bold(kind)}`;
    const statusToken = buildWsStatusToken(kind, ok);
    const startedAt = kind === "res" && direction === "out" && inflightKey
        ? wsInflightCompact.get(inflightKey)?.ts
        : undefined;
    if (kind === "res" && direction === "out" && inflightKey) {
        wsInflightCompact.delete(inflightKey);
    }
    const durationToken = typeof startedAt === "number" ? chalk_1.default.dim(`${now - startedAt}ms`) : undefined;
    const headline = buildWsHeadline({
        kind,
        method,
        event: typeof meta?.event === "string" ? meta.event : undefined,
    });
    const restMeta = collectWsRestMeta(meta);
    const trailing = [];
    if (connId && connId !== wsLastCompactConnId) {
        trailing.push(`${chalk_1.default.dim("conn")}=${chalk_1.default.gray(shortId(connId))}`);
        wsLastCompactConnId = connId;
    }
    if (id) {
        trailing.push(`${chalk_1.default.dim("id")}=${chalk_1.default.gray(shortId(id))}`);
    }
    logWsInfoLine({ prefix, statusToken, headline, durationToken, restMeta, trailing });
}
