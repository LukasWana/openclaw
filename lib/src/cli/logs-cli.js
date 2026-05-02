"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatLogTimestamp = formatLogTimestamp;
exports.registerLogsCli = registerLogsCli;
const promises_1 = require("node:timers/promises");
const call_js_1 = require("../gateway/call.js");
const net_js_1 = require("../gateway/net.js");
const errors_js_1 = require("../infra/errors.js");
const log_tail_js_1 = require("../logging/log-tail.js");
const parse_log_line_js_1 = require("../logging/parse-log-line.js");
const timestamps_js_1 = require("../logging/timestamps.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const links_js_1 = require("../terminal/links.js");
const progress_line_js_1 = require("../terminal/progress-line.js");
const stream_writer_js_1 = require("../terminal/stream-writer.js");
const theme_js_1 = require("../terminal/theme.js");
const command_format_js_1 = require("./command-format.js");
const gateway_rpc_js_1 = require("./gateway-rpc.js");
let logsCliRuntimePromise;
async function loadLogsCliRuntime() {
    logsCliRuntimePromise ?? (logsCliRuntimePromise = Promise.resolve().then(() => __importStar(require("./logs-cli.runtime.js"))));
    return logsCliRuntimePromise;
}
const LOCAL_FALLBACK_NOTICE = "Gateway pairing required; reading local log file instead.";
function parsePositiveInt(value, fallback) {
    if (!value) {
        return fallback;
    }
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
async function fetchLogs(opts, cursor, showProgress) {
    const limit = parsePositiveInt(opts.limit, 200);
    const maxBytes = parsePositiveInt(opts.maxBytes, 250000);
    try {
        const payload = await (0, gateway_rpc_js_1.callGatewayFromCli)("logs.tail", opts, { cursor, limit, maxBytes }, { progress: showProgress });
        if (!payload || typeof payload !== "object") {
            throw new Error("Unexpected logs.tail response");
        }
        return payload;
    }
    catch (error) {
        if (!shouldUseLocalLogsFallback(opts, error)) {
            throw error;
        }
        return {
            ...(await (0, log_tail_js_1.readConfiguredLogTail)({ cursor, limit, maxBytes })),
            localFallback: true,
        };
    }
}
function normalizeErrorMessage(error) {
    if (error instanceof Error) {
        return error.message;
    }
    return String(error);
}
function shouldUseLocalLogsFallback(opts, error) {
    const message = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalizeErrorMessage(error));
    if (!message.includes("pairing required")) {
        return false;
    }
    if (typeof opts.url === "string" && opts.url.trim().length > 0) {
        return false;
    }
    const connection = (0, call_js_1.buildGatewayConnectionDetails)();
    if (connection.urlSource !== "local loopback") {
        return false;
    }
    try {
        return (0, net_js_1.isLoopbackHost)(new URL(connection.url).hostname);
    }
    catch {
        return false;
    }
}
function formatLogTimestamp(value, mode = "plain", localTime = false) {
    if (!value) {
        return "";
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
        return value;
    }
    if (mode === "pretty") {
        return (0, timestamps_js_1.formatTimestamp)(parsed, { style: "short", timeZone: localTime ? undefined : "UTC" });
    }
    return localTime ? (0, timestamps_js_1.formatTimestamp)(parsed, { style: "long" }) : parsed.toISOString();
}
function formatLogLine(raw, opts) {
    const parsed = (0, parse_log_line_js_1.parseLogLine)(raw);
    if (!parsed) {
        return raw;
    }
    const label = parsed.subsystem ?? parsed.module ?? "";
    const time = formatLogTimestamp(parsed.time, opts.pretty ? "pretty" : "plain", opts.localTime);
    const level = parsed.level ?? "";
    const levelLabel = level.padEnd(5).trim();
    const message = parsed.message || parsed.raw;
    if (!opts.pretty) {
        return [time, level, label, message].filter(Boolean).join(" ").trim();
    }
    const timeLabel = (0, theme_js_1.colorize)(opts.rich, theme_js_1.theme.muted, time);
    const labelValue = (0, theme_js_1.colorize)(opts.rich, theme_js_1.theme.accent, label);
    const levelValue = level === "error" || level === "fatal"
        ? (0, theme_js_1.colorize)(opts.rich, theme_js_1.theme.error, levelLabel)
        : level === "warn"
            ? (0, theme_js_1.colorize)(opts.rich, theme_js_1.theme.warn, levelLabel)
            : level === "debug" || level === "trace"
                ? (0, theme_js_1.colorize)(opts.rich, theme_js_1.theme.muted, levelLabel)
                : (0, theme_js_1.colorize)(opts.rich, theme_js_1.theme.info, levelLabel);
    const messageValue = level === "error" || level === "fatal"
        ? (0, theme_js_1.colorize)(opts.rich, theme_js_1.theme.error, message)
        : level === "warn"
            ? (0, theme_js_1.colorize)(opts.rich, theme_js_1.theme.warn, message)
            : level === "debug" || level === "trace"
                ? (0, theme_js_1.colorize)(opts.rich, theme_js_1.theme.muted, message)
                : (0, theme_js_1.colorize)(opts.rich, theme_js_1.theme.info, message);
    const head = [timeLabel, levelValue, labelValue].filter(Boolean).join(" ");
    return [head, messageValue].filter(Boolean).join(" ").trim();
}
function createLogWriters() {
    const writer = (0, stream_writer_js_1.createSafeStreamWriter)({
        beforeWrite: () => (0, progress_line_js_1.clearActiveProgressLine)(),
        onBrokenPipe: (err, stream) => {
            const code = err.code ?? "EPIPE";
            const target = stream === process.stdout ? "stdout" : "stderr";
            const message = `openclaw logs: output ${target} closed (${code}). Stopping tail.`;
            try {
                (0, progress_line_js_1.clearActiveProgressLine)();
                process.stderr.write(`${message}\n`);
            }
            catch {
                // ignore secondary failures while reporting the broken pipe
            }
        },
    });
    return {
        logLine: (text) => writer.writeLine(process.stdout, text),
        errorLine: (text) => writer.writeLine(process.stderr, text),
        emitJsonLine: (payload, toStdErr = false) => writer.write(toStdErr ? process.stderr : process.stdout, `${JSON.stringify(payload)}\n`),
    };
}
async function emitGatewayError(err, opts, mode, rich, emitJsonLine, errorLine) {
    const runtime = await loadLogsCliRuntime();
    const message = "Gateway not reachable. Is it running and accessible?";
    const hint = `Hint: run \`${(0, command_format_js_1.formatCliCommand)("openclaw doctor")}\`.`;
    const errorText = (0, errors_js_1.formatErrorMessage)(err);
    const details = runtime.buildGatewayConnectionDetails({ url: opts.url });
    if (mode === "json") {
        if (!emitJsonLine({
            type: "error",
            message,
            error: errorText,
            details,
            hint,
        }, true)) {
            return;
        }
        return;
    }
    if (!errorLine((0, theme_js_1.colorize)(rich, theme_js_1.theme.error, message))) {
        return;
    }
    if (!errorLine(details.message)) {
        return;
    }
    errorLine((0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, hint));
}
function registerLogsCli(program) {
    const logs = program
        .command("logs")
        .description("Tail gateway file logs via RPC")
        .option("--limit <n>", "Max lines to return", "200")
        .option("--max-bytes <n>", "Max bytes to read", "250000")
        .option("--follow", "Follow log output", false)
        .option("--interval <ms>", "Polling interval in ms", "1000")
        .option("--json", "Emit JSON log lines", false)
        .option("--plain", "Plain text output (no ANSI styling)", false)
        .option("--no-color", "Disable ANSI colors")
        .option("--local-time", "Display timestamps in local timezone", false)
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/logs", "docs.openclaw.ai/cli/logs")}\n`);
    (0, gateway_rpc_js_1.addGatewayClientOptions)(logs);
    logs.action(async (opts) => {
        const { logLine, errorLine, emitJsonLine } = createLogWriters();
        const interval = parsePositiveInt(opts.interval, 1000);
        let cursor;
        let first = true;
        const jsonMode = Boolean(opts.json);
        const pretty = !jsonMode && process.stdout.isTTY && !opts.plain;
        const rich = (0, theme_js_1.isRich)() && opts.color !== false;
        const localTime = Boolean(opts.localTime) || (!!process.env.TZ && (0, timestamps_js_1.isValidTimeZone)(process.env.TZ));
        while (true) {
            let payload;
            // Show progress spinner only on first fetch, not during follow polling
            const showProgress = first && !opts.follow;
            try {
                payload = await fetchLogs(opts, cursor, showProgress);
            }
            catch (err) {
                await emitGatewayError(err, opts, jsonMode ? "json" : "text", rich, emitJsonLine, errorLine);
                process.exit(1);
                return;
            }
            const lines = Array.isArray(payload.lines) ? payload.lines : [];
            if (jsonMode) {
                if (first) {
                    if (!emitJsonLine({
                        type: "meta",
                        file: payload.file,
                        cursor: payload.cursor,
                        size: payload.size,
                    })) {
                        return;
                    }
                }
                for (const line of lines) {
                    const parsed = (0, parse_log_line_js_1.parseLogLine)(line);
                    if (parsed) {
                        if (!emitJsonLine({ type: "log", ...parsed })) {
                            return;
                        }
                    }
                    else {
                        if (!emitJsonLine({ type: "raw", raw: line })) {
                            return;
                        }
                    }
                }
                if (payload.truncated) {
                    if (!emitJsonLine({
                        type: "notice",
                        message: "Log tail truncated (increase --max-bytes).",
                    })) {
                        return;
                    }
                }
                if (payload.reset) {
                    if (!emitJsonLine({
                        type: "notice",
                        message: "Log cursor reset (file rotated).",
                    })) {
                        return;
                    }
                }
            }
            else {
                if (first && payload.file && payload.localFallback === true) {
                    if (!errorLine((0, theme_js_1.colorize)(rich, theme_js_1.theme.warn, LOCAL_FALLBACK_NOTICE))) {
                        return;
                    }
                }
                if (first && payload.file) {
                    const prefix = pretty ? (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, "Log file:") : "Log file:";
                    if (!logLine(`${prefix} ${payload.file}`)) {
                        return;
                    }
                }
                for (const line of lines) {
                    if (!logLine(formatLogLine(line, {
                        pretty,
                        rich,
                        localTime,
                    }))) {
                        return;
                    }
                }
                if (payload.truncated) {
                    if (!errorLine("Log tail truncated (increase --max-bytes).")) {
                        return;
                    }
                }
                if (payload.reset) {
                    if (!errorLine("Log cursor reset (file rotated).")) {
                        return;
                    }
                }
            }
            cursor =
                typeof payload.cursor === "number" && Number.isFinite(payload.cursor)
                    ? payload.cursor
                    : cursor;
            first = false;
            if (!opts.follow) {
                return;
            }
            await (0, promises_1.setTimeout)(interval);
        }
    });
}
