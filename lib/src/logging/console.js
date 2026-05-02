"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setConsoleConfigLoaderForTests = setConsoleConfigLoaderForTests;
exports.getConsoleSettings = getConsoleSettings;
exports.getResolvedConsoleSettings = getResolvedConsoleSettings;
exports.routeLogsToStderr = routeLogsToStderr;
exports.setConsoleSubsystemFilter = setConsoleSubsystemFilter;
exports.setConsoleTimestampPrefix = setConsoleTimestampPrefix;
exports.shouldLogSubsystemToConsole = shouldLogSubsystemToConsole;
exports.formatConsoleTimestamp = formatConsoleTimestamp;
exports.enableConsoleCapture = enableConsoleCapture;
const node_util_1 = __importDefault(require("node:util"));
const global_state_js_1 = require("../global-state.js");
const ansi_js_1 = require("../terminal/ansi.js");
const config_js_1 = require("./config.js");
const env_log_level_js_1 = require("./env-log-level.js");
const levels_js_1 = require("./levels.js");
const logger_js_1 = require("./logger.js");
const node_require_js_1 = require("./node-require.js");
const state_js_1 = require("./state.js");
const timestamps_js_1 = require("./timestamps.js");
const requireConfig = (0, node_require_js_1.resolveNodeRequireFromMeta)(import.meta.url);
const loadConfigFallbackDefault = () => {
    try {
        const loaded = requireConfig?.("../config/config.js");
        return loaded?.loadConfig?.().logging;
    }
    catch {
        return undefined;
    }
};
let loadConfigFallback = loadConfigFallbackDefault;
function setConsoleConfigLoaderForTests(loader) {
    loadConfigFallback = loader ?? loadConfigFallbackDefault;
}
function normalizeConsoleLevel(level) {
    if ((0, global_state_js_1.isVerbose)()) {
        return "debug";
    }
    if (!level && process.env.VITEST === "true" && process.env.OPENCLAW_TEST_CONSOLE !== "1") {
        return "silent";
    }
    return (0, levels_js_1.normalizeLogLevel)(level, "info");
}
function normalizeConsoleStyle(style) {
    if (style === "compact" || style === "json" || style === "pretty") {
        return style;
    }
    if (!process.stdout.isTTY) {
        return "compact";
    }
    return "pretty";
}
function resolveConsoleSettings() {
    const envLevel = (0, env_log_level_js_1.resolveEnvLogLevelOverride)();
    // Test runs default to silent console logging unless explicitly overridden.
    // Skip config-file and full config fallback reads in this fast path.
    if (process.env.VITEST === "true" &&
        process.env.OPENCLAW_TEST_CONSOLE !== "1" &&
        !(0, global_state_js_1.isVerbose)() &&
        !envLevel &&
        !state_js_1.loggingState.overrideSettings) {
        return { level: "silent", style: normalizeConsoleStyle(undefined) };
    }
    let cfg = state_js_1.loggingState.overrideSettings ?? (0, config_js_1.readLoggingConfig)();
    if (!cfg && !(0, config_js_1.shouldSkipMutatingLoggingConfigRead)()) {
        if (state_js_1.loggingState.resolvingConsoleSettings) {
            cfg = undefined;
        }
        else {
            state_js_1.loggingState.resolvingConsoleSettings = true;
            try {
                cfg = loadConfigFallback();
            }
            finally {
                state_js_1.loggingState.resolvingConsoleSettings = false;
            }
        }
    }
    const level = envLevel ?? normalizeConsoleLevel(cfg?.consoleLevel);
    const style = normalizeConsoleStyle(cfg?.consoleStyle);
    return { level, style };
}
function consoleSettingsChanged(a, b) {
    if (!a) {
        return true;
    }
    return a.level !== b.level || a.style !== b.style;
}
function getConsoleSettings() {
    const settings = resolveConsoleSettings();
    const cached = state_js_1.loggingState.cachedConsoleSettings;
    if (!cached || consoleSettingsChanged(cached, settings)) {
        state_js_1.loggingState.cachedConsoleSettings = settings;
    }
    return state_js_1.loggingState.cachedConsoleSettings;
}
function getResolvedConsoleSettings() {
    return getConsoleSettings();
}
// Route all console output (including tslog console writes) to stderr.
// This keeps stdout clean for RPC/JSON modes.
function routeLogsToStderr() {
    state_js_1.loggingState.forceConsoleToStderr = true;
}
function setConsoleSubsystemFilter(filters) {
    if (!filters || filters.length === 0) {
        state_js_1.loggingState.consoleSubsystemFilter = null;
        return;
    }
    const normalized = filters.map((value) => value.trim()).filter((value) => value.length > 0);
    state_js_1.loggingState.consoleSubsystemFilter = normalized.length > 0 ? normalized : null;
}
function setConsoleTimestampPrefix(enabled) {
    state_js_1.loggingState.consoleTimestampPrefix = enabled;
}
function shouldLogSubsystemToConsole(subsystem) {
    const filter = state_js_1.loggingState.consoleSubsystemFilter;
    if (!filter || filter.length === 0) {
        return true;
    }
    return filter.some((prefix) => subsystem === prefix || subsystem.startsWith(`${prefix}/`));
}
const SUPPRESSED_CONSOLE_PREFIXES = [
    "Closing session:",
    "Opening session:",
    "Removing old closed session:",
    "Session already closed",
    "Session already open",
];
function shouldSuppressConsoleMessage(message) {
    if ((0, global_state_js_1.isVerbose)()) {
        return false;
    }
    if (SUPPRESSED_CONSOLE_PREFIXES.some((prefix) => message.startsWith(prefix))) {
        return true;
    }
    return false;
}
function isEpipeError(err) {
    const code = err?.code;
    return code === "EPIPE" || code === "EIO";
}
function formatConsoleTimestamp(style) {
    const now = new Date();
    if (style === "pretty") {
        return (0, timestamps_js_1.formatTimestamp)(now, { style: "short" }).replace(/[+-]\d{2}:\d{2}$/, "");
    }
    return (0, timestamps_js_1.formatLocalIsoWithOffset)(now);
}
function hasTimestampPrefix(value) {
    return /^(?:\d{2}:\d{2}:\d{2}|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)/.test(value);
}
/**
 * Route console.* calls through file logging while still emitting to stdout/stderr.
 * This keeps user-facing output unchanged but guarantees every console call is captured in log files.
 */
function enableConsoleCapture() {
    if (state_js_1.loggingState.consolePatched) {
        return;
    }
    state_js_1.loggingState.consolePatched = true;
    // Handle async EPIPE errors on stdout/stderr. The synchronous try/catch in
    // the forward() wrapper below only covers errors thrown during write dispatch.
    // When the receiving pipe closes (e.g. during shutdown), Node emits the error
    // asynchronously on the stream. Without a listener this becomes an uncaught
    // exception that crashes the gateway.
    // Guard separately from consolePatched so test resets don't stack listeners.
    if (!state_js_1.loggingState.streamErrorHandlersInstalled) {
        state_js_1.loggingState.streamErrorHandlersInstalled = true;
        for (const stream of [process.stdout, process.stderr]) {
            stream.on("error", (err) => {
                if (isEpipeError(err)) {
                    return;
                }
                throw err;
            });
        }
    }
    let logger = null;
    const getLoggerLazy = () => {
        if (!logger) {
            logger = (0, logger_js_1.getLogger)();
        }
        return logger;
    };
    const original = {
        log: console.log,
        info: console.info,
        warn: console.warn,
        error: console.error,
        debug: console.debug,
        trace: console.trace,
    };
    state_js_1.loggingState.rawConsole = {
        log: original.log,
        info: original.info,
        warn: original.warn,
        error: original.error,
    };
    const forward = (level, orig) => (...args) => {
        const formatted = node_util_1.default.format(...args);
        if (shouldSuppressConsoleMessage(formatted)) {
            return;
        }
        const trimmed = (0, ansi_js_1.stripAnsi)(formatted).trimStart();
        const shouldPrefixTimestamp = state_js_1.loggingState.consoleTimestampPrefix && trimmed.length > 0 && !hasTimestampPrefix(trimmed);
        const timestamp = shouldPrefixTimestamp
            ? formatConsoleTimestamp(getConsoleSettings().style)
            : "";
        try {
            const resolvedLogger = getLoggerLazy();
            // Map console levels to file logger
            if (level === "trace") {
                resolvedLogger.trace(formatted);
            }
            else if (level === "debug") {
                resolvedLogger.debug(formatted);
            }
            else if (level === "info") {
                resolvedLogger.info(formatted);
            }
            else if (level === "warn") {
                resolvedLogger.warn(formatted);
            }
            else if (level === "error" || level === "fatal") {
                resolvedLogger.error(formatted);
            }
            else {
                resolvedLogger.info(formatted);
            }
        }
        catch {
            // never block console output on logging failures
        }
        if (state_js_1.loggingState.forceConsoleToStderr) {
            // In --json mode, all console.* writes are diagnostics and should stay off stdout.
            try {
                const line = timestamp ? `${timestamp} ${formatted}` : formatted;
                process.stderr.write(`${line}\n`);
            }
            catch (err) {
                if (isEpipeError(err)) {
                    return;
                }
                throw err;
            }
        }
        else {
            try {
                if (!timestamp) {
                    orig.apply(console, args);
                    return;
                }
                if (args.length === 0) {
                    orig.call(console, timestamp);
                    return;
                }
                if (typeof args[0] === "string") {
                    orig.call(console, `${timestamp} ${args[0]}`, ...args.slice(1));
                    return;
                }
                orig.call(console, timestamp, ...args);
            }
            catch (err) {
                if (isEpipeError(err)) {
                    return;
                }
                throw err;
            }
        }
    };
    console.log = forward("info", original.log);
    console.info = forward("info", original.info);
    console.warn = forward("warn", original.warn);
    console.error = forward("error", original.error);
    console.debug = forward("debug", original.debug);
    console.trace = forward("trace", original.trace);
}
