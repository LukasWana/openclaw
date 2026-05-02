"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__test__ = exports.DEFAULT_LOG_FILE = exports.DEFAULT_LOG_DIR = void 0;
exports.isFileLogLevelEnabled = isFileLogLevelEnabled;
exports.getLogger = getLogger;
exports.getChildLogger = getChildLogger;
exports.toPinoLikeLogger = toPinoLikeLogger;
exports.getResolvedLoggerSettings = getResolvedLoggerSettings;
exports.setLoggerOverride = setLoggerOverride;
exports.resetLogger = resetLogger;
exports.registerLogTransport = registerLogTransport;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const tslog_1 = require("tslog");
const tmp_openclaw_dir_js_1 = require("../infra/tmp-openclaw-dir.js");
const config_js_1 = require("./config.js");
const env_log_level_js_1 = require("./env-log-level.js");
const levels_js_1 = require("./levels.js");
const node_require_js_1 = require("./node-require.js");
const state_js_1 = require("./state.js");
const timestamps_js_1 = require("./timestamps.js");
function canUseNodeFs() {
    const getBuiltinModule = process.getBuiltinModule;
    if (typeof getBuiltinModule !== "function") {
        return false;
    }
    try {
        return getBuiltinModule("fs") !== undefined;
    }
    catch {
        return false;
    }
}
function resolveDefaultLogDir() {
    return canUseNodeFs() ? (0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)() : tmp_openclaw_dir_js_1.POSIX_OPENCLAW_TMP_DIR;
}
function resolveDefaultLogFile(defaultLogDir) {
    return canUseNodeFs()
        ? node_path_1.default.join(defaultLogDir, "openclaw.log")
        : `${tmp_openclaw_dir_js_1.POSIX_OPENCLAW_TMP_DIR}/openclaw.log`;
}
exports.DEFAULT_LOG_DIR = resolveDefaultLogDir();
exports.DEFAULT_LOG_FILE = resolveDefaultLogFile(exports.DEFAULT_LOG_DIR); // legacy single-file path
const LOG_PREFIX = "openclaw";
const LOG_SUFFIX = ".log";
const MAX_LOG_AGE_MS = 24 * 60 * 60 * 1000; // 24h
const DEFAULT_MAX_LOG_FILE_BYTES = 500 * 1024 * 1024; // 500 MB
const requireConfig = (0, node_require_js_1.resolveNodeRequireFromMeta)(import.meta.url);
const externalTransports = new Set();
function attachExternalTransport(logger, transport) {
    logger.attachTransport((logObj) => {
        if (!externalTransports.has(transport)) {
            return;
        }
        try {
            transport(logObj);
        }
        catch {
            // never block on logging failures
        }
    });
}
function canUseSilentVitestFileLogFastPath(envLevel) {
    return (process.env.VITEST === "true" &&
        process.env.OPENCLAW_TEST_FILE_LOG !== "1" &&
        !envLevel &&
        !state_js_1.loggingState.overrideSettings);
}
function resolveSettings() {
    if (!canUseNodeFs()) {
        return {
            level: "silent",
            file: exports.DEFAULT_LOG_FILE,
            maxFileBytes: DEFAULT_MAX_LOG_FILE_BYTES,
        };
    }
    const envLevel = (0, env_log_level_js_1.resolveEnvLogLevelOverride)();
    // Test runs default file logs to silent. Skip config reads and fallback load in the
    // common case to avoid pulling heavy config/schema stacks on startup.
    if (canUseSilentVitestFileLogFastPath(envLevel)) {
        return {
            level: "silent",
            file: defaultRollingPathForToday(),
            maxFileBytes: DEFAULT_MAX_LOG_FILE_BYTES,
        };
    }
    let cfg = state_js_1.loggingState.overrideSettings ?? (0, config_js_1.readLoggingConfig)();
    if (!cfg && !(0, config_js_1.shouldSkipMutatingLoggingConfigRead)()) {
        try {
            const loaded = requireConfig?.("../config/config.js");
            cfg = loaded?.loadConfig?.().logging;
        }
        catch {
            cfg = undefined;
        }
    }
    const defaultLevel = process.env.VITEST === "true" && process.env.OPENCLAW_TEST_FILE_LOG !== "1" ? "silent" : "info";
    const fromConfig = (0, levels_js_1.normalizeLogLevel)(cfg?.level, defaultLevel);
    const level = envLevel ?? fromConfig;
    const file = cfg?.file ?? defaultRollingPathForToday();
    const maxFileBytes = resolveMaxLogFileBytes(cfg?.maxFileBytes);
    return { level, file, maxFileBytes };
}
function settingsChanged(a, b) {
    if (!a) {
        return true;
    }
    return a.level !== b.level || a.file !== b.file || a.maxFileBytes !== b.maxFileBytes;
}
function isFileLogLevelEnabled(level) {
    const settings = state_js_1.loggingState.cachedSettings ?? resolveSettings();
    if (!state_js_1.loggingState.cachedSettings) {
        state_js_1.loggingState.cachedSettings = settings;
    }
    if (level === "silent") {
        return false;
    }
    if (settings.level === "silent") {
        return false;
    }
    return (0, levels_js_1.levelToMinLevel)(level) >= (0, levels_js_1.levelToMinLevel)(settings.level);
}
function buildLogger(settings) {
    const logger = new tslog_1.Logger({
        name: "openclaw",
        minLevel: (0, levels_js_1.levelToMinLevel)(settings.level),
        type: "hidden", // no ansi formatting
    });
    // Silent logging does not write files; skip all filesystem setup in this path.
    if (settings.level === "silent") {
        for (const transport of externalTransports) {
            attachExternalTransport(logger, transport);
        }
        return logger;
    }
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(settings.file), { recursive: true });
    // Clean up stale rolling logs when using a dated log filename.
    if (isRollingPath(settings.file)) {
        pruneOldRollingLogs(node_path_1.default.dirname(settings.file));
    }
    let currentFileBytes = getCurrentLogFileBytes(settings.file);
    let warnedAboutSizeCap = false;
    logger.attachTransport((logObj) => {
        try {
            const time = (0, timestamps_js_1.formatTimestamp)(logObj.date ?? new Date(), { style: "long" });
            const line = JSON.stringify({ ...logObj, time });
            const payload = `${line}\n`;
            const payloadBytes = Buffer.byteLength(payload, "utf8");
            const nextBytes = currentFileBytes + payloadBytes;
            if (nextBytes > settings.maxFileBytes) {
                if (!warnedAboutSizeCap) {
                    warnedAboutSizeCap = true;
                    const warningLine = JSON.stringify({
                        time: (0, timestamps_js_1.formatTimestamp)(new Date(), { style: "long" }),
                        level: "warn",
                        subsystem: "logging",
                        message: `log file size cap reached; suppressing writes file=${settings.file} maxFileBytes=${settings.maxFileBytes}`,
                    });
                    appendLogLine(settings.file, `${warningLine}\n`);
                    process.stderr.write(`[openclaw] log file size cap reached; suppressing writes file=${settings.file} maxFileBytes=${settings.maxFileBytes}\n`);
                }
                return;
            }
            if (appendLogLine(settings.file, payload)) {
                currentFileBytes = nextBytes;
            }
        }
        catch {
            // never block on logging failures
        }
    });
    for (const transport of externalTransports) {
        attachExternalTransport(logger, transport);
    }
    return logger;
}
function resolveMaxLogFileBytes(raw) {
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
        return Math.floor(raw);
    }
    return DEFAULT_MAX_LOG_FILE_BYTES;
}
function getCurrentLogFileBytes(file) {
    try {
        return node_fs_1.default.statSync(file).size;
    }
    catch {
        return 0;
    }
}
function appendLogLine(file, line) {
    try {
        node_fs_1.default.appendFileSync(file, line, { encoding: "utf8" });
        return true;
    }
    catch {
        return false;
    }
}
function getLogger() {
    const settings = resolveSettings();
    const cachedLogger = state_js_1.loggingState.cachedLogger;
    const cachedSettings = state_js_1.loggingState.cachedSettings;
    if (!cachedLogger || settingsChanged(cachedSettings, settings)) {
        state_js_1.loggingState.cachedLogger = buildLogger(settings);
        state_js_1.loggingState.cachedSettings = settings;
    }
    return state_js_1.loggingState.cachedLogger;
}
function getChildLogger(bindings, opts) {
    const base = getLogger();
    const minLevel = opts?.level ? (0, levels_js_1.levelToMinLevel)(opts.level) : base.settings.minLevel;
    const name = bindings ? JSON.stringify(bindings) : undefined;
    return base.getSubLogger({
        name,
        minLevel,
        prefix: bindings ? [name ?? ""] : [],
    });
}
// Baileys expects a pino-like logger shape. Provide a lightweight adapter.
function toPinoLikeLogger(logger, level) {
    const buildChild = (bindings) => toPinoLikeLogger(logger.getSubLogger({
        name: bindings ? JSON.stringify(bindings) : undefined,
        minLevel: logger.settings.minLevel,
    }), level);
    return {
        level,
        child: buildChild,
        trace: (...args) => logger.trace(...args),
        debug: (...args) => logger.debug(...args),
        info: (...args) => logger.info(...args),
        warn: (...args) => logger.warn(...args),
        error: (...args) => logger.error(...args),
        fatal: (...args) => logger.fatal(...args),
    };
}
function getResolvedLoggerSettings() {
    return resolveSettings();
}
// Test helpers
function setLoggerOverride(settings) {
    state_js_1.loggingState.overrideSettings = settings;
    state_js_1.loggingState.cachedLogger = null;
    state_js_1.loggingState.cachedSettings = null;
    state_js_1.loggingState.cachedConsoleSettings = null;
}
function resetLogger() {
    state_js_1.loggingState.cachedLogger = null;
    state_js_1.loggingState.cachedSettings = null;
    state_js_1.loggingState.cachedConsoleSettings = null;
    state_js_1.loggingState.overrideSettings = null;
}
function registerLogTransport(transport) {
    externalTransports.add(transport);
    const logger = state_js_1.loggingState.cachedLogger;
    if (logger) {
        attachExternalTransport(logger, transport);
    }
    return () => {
        externalTransports.delete(transport);
    };
}
exports.__test__ = {
    shouldSkipMutatingLoggingConfigRead: config_js_1.shouldSkipMutatingLoggingConfigRead,
};
function formatLocalDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}
function defaultRollingPathForToday() {
    const today = formatLocalDate(new Date());
    return node_path_1.default.join(exports.DEFAULT_LOG_DIR, `${LOG_PREFIX}-${today}${LOG_SUFFIX}`);
}
function isRollingPath(file) {
    const base = node_path_1.default.basename(file);
    return (base.startsWith(`${LOG_PREFIX}-`) &&
        base.endsWith(LOG_SUFFIX) &&
        base.length === `${LOG_PREFIX}-YYYY-MM-DD${LOG_SUFFIX}`.length);
}
function pruneOldRollingLogs(dir) {
    try {
        const entries = node_fs_1.default.readdirSync(dir, { withFileTypes: true });
        const cutoff = Date.now() - MAX_LOG_AGE_MS;
        for (const entry of entries) {
            if (!entry.isFile()) {
                continue;
            }
            if (!entry.name.startsWith(`${LOG_PREFIX}-`) || !entry.name.endsWith(LOG_SUFFIX)) {
                continue;
            }
            const fullPath = node_path_1.default.join(dir, entry.name);
            try {
                const stat = node_fs_1.default.statSync(fullPath);
                if (stat.mtimeMs < cutoff) {
                    node_fs_1.default.rmSync(fullPath, { force: true });
                }
            }
            catch {
                // ignore errors during pruning
            }
        }
    }
    catch {
        // ignore missing dir or read errors
    }
}
