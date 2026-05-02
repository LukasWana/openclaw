"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isAbortError = isAbortError;
exports.isTransientNetworkError = isTransientNetworkError;
exports.isTransientSqliteError = isTransientSqliteError;
exports.isTransientUnhandledRejectionError = isTransientUnhandledRejectionError;
exports.registerUnhandledRejectionHandler = registerUnhandledRejectionHandler;
exports.isUnhandledRejectionHandled = isUnhandledRejectionHandled;
exports.installUnhandledRejectionHandler = installUnhandledRejectionHandler;
const node_process_1 = __importDefault(require("node:process"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const restore_js_1 = require("../terminal/restore.js");
const errors_js_1 = require("./errors.js");
const handlers = new Set();
const FATAL_ERROR_CODES = new Set([
    "ERR_OUT_OF_MEMORY",
    "ERR_SCRIPT_EXECUTION_TIMEOUT",
    "ERR_WORKER_OUT_OF_MEMORY",
    "ERR_WORKER_UNCAUGHT_EXCEPTION",
    "ERR_WORKER_INITIALIZATION_FAILED",
]);
const CONFIG_ERROR_CODES = new Set(["INVALID_CONFIG", "MISSING_API_KEY", "MISSING_CREDENTIALS"]);
// Network error codes that indicate transient failures (shouldn't crash the gateway)
const TRANSIENT_NETWORK_CODES = new Set([
    "ECONNRESET",
    "ECONNREFUSED",
    "ENOTFOUND",
    "ETIMEDOUT",
    "ESOCKETTIMEDOUT",
    "ECONNABORTED",
    "EPIPE",
    "EHOSTUNREACH",
    "ENETUNREACH",
    "EAI_AGAIN",
    "UND_ERR_CONNECT_TIMEOUT",
    "UND_ERR_DNS_RESOLVE_FAILED",
    "UND_ERR_CONNECT",
    "UND_ERR_SOCKET",
    "UND_ERR_HEADERS_TIMEOUT",
    "UND_ERR_BODY_TIMEOUT",
    "EPROTO",
    "ERR_SSL_WRONG_VERSION_NUMBER",
    "ERR_SSL_PROTOCOL_RETURNED_AN_ERROR",
]);
const TRANSIENT_NETWORK_ERROR_NAMES = new Set([
    "AbortError",
    "ConnectTimeoutError",
    "HeadersTimeoutError",
    "BodyTimeoutError",
    "TimeoutError",
]);
const TRANSIENT_SQLITE_CODES = new Set([
    "SQLITE_BUSY",
    "SQLITE_CANTOPEN",
    "SQLITE_IOERR",
    "SQLITE_LOCKED",
]);
const TRANSIENT_SQLITE_ERRCODES = new Set([5, 6, 10, 14]);
const TRANSIENT_NETWORK_MESSAGE_CODE_RE = /\b(ECONNRESET|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ESOCKETTIMEDOUT|ECONNABORTED|EPIPE|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN|EPROTO|UND_ERR_CONNECT_TIMEOUT|UND_ERR_DNS_RESOLVE_FAILED|UND_ERR_CONNECT|UND_ERR_SOCKET|UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT)\b/i;
const TRANSIENT_SQLITE_MESSAGE_CODE_RE = /\b(SQLITE_BUSY|SQLITE_CANTOPEN|SQLITE_IOERR|SQLITE_LOCKED)\b/i;
const TRANSIENT_NETWORK_MESSAGE_SNIPPETS = [
    "getaddrinfo",
    "socket hang up",
    "client network socket disconnected before secure tls connection was established",
    "network error",
    "network is unreachable",
    "temporary failure in name resolution",
    "upstream connect error",
    "disconnect/reset before headers",
    "tlsv1 alert",
    "ssl routines",
    "packet length too long",
    "write eproto",
];
const TRANSIENT_SQLITE_MESSAGE_SNIPPETS = [
    "unable to open database file",
    "database is locked",
    "database table is locked",
    "disk i/o error",
];
function hasSqliteSignal(err) {
    if (!err || typeof err !== "object") {
        return false;
    }
    const code = (0, errors_js_1.extractErrorCode)(err);
    if (typeof code === "string") {
        const normalizedCode = code.trim().toUpperCase();
        if (normalizedCode === "ERR_SQLITE_ERROR" || normalizedCode.startsWith("SQLITE_")) {
            return true;
        }
    }
    const name = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, errors_js_1.readErrorName)(err));
    if (name.includes("sqlite")) {
        return true;
    }
    const message = "message" in err && typeof err.message === "string"
        ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(err.message)
        : "";
    if (message.includes("sqlite")) {
        return true;
    }
    return false;
}
function isWrappedFetchFailedMessage(message) {
    if (message === "fetch failed") {
        return true;
    }
    // Keep wrapped variants (for example "...: fetch failed") while avoiding broad
    // matches like "Web fetch failed (404): ..." that are not transport failures.
    return /:\s*fetch failed$/.test(message);
}
function getErrorCause(err) {
    if (!err || typeof err !== "object") {
        return undefined;
    }
    return err.cause;
}
function extractErrorCodeOrErrno(err) {
    const code = (0, errors_js_1.extractErrorCode)(err);
    if (code) {
        return code.trim().toUpperCase();
    }
    if (!err || typeof err !== "object") {
        return undefined;
    }
    const errno = err.errno;
    if (typeof errno === "string" && errno.trim()) {
        return errno.trim().toUpperCase();
    }
    if (typeof errno === "number" && Number.isFinite(errno)) {
        return String(errno);
    }
    return undefined;
}
function extractNumericErrorCode(err, key) {
    if (!err || typeof err !== "object") {
        return undefined;
    }
    const value = err[key];
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === "string" && value.trim()) {
        const parsed = Number(value.trim());
        return Number.isFinite(parsed) ? parsed : undefined;
    }
    return undefined;
}
function extractErrorCodeWithCause(err) {
    const direct = (0, errors_js_1.extractErrorCode)(err);
    if (direct) {
        return direct;
    }
    return (0, errors_js_1.extractErrorCode)(getErrorCause(err));
}
/**
 * Checks if an error is an AbortError.
 * These are typically intentional cancellations (e.g., during shutdown) and shouldn't crash.
 */
function isAbortError(err) {
    if (!err || typeof err !== "object") {
        return false;
    }
    const name = "name" in err ? String(err.name) : "";
    if (name === "AbortError") {
        return true;
    }
    // Check for "This operation was aborted" message from Node's undici
    const message = "message" in err && typeof err.message === "string" ? err.message : "";
    if (message === "This operation was aborted") {
        return true;
    }
    return false;
}
function isFatalError(err) {
    const code = extractErrorCodeWithCause(err);
    return code !== undefined && FATAL_ERROR_CODES.has(code);
}
function isConfigError(err) {
    const code = extractErrorCodeWithCause(err);
    return code !== undefined && CONFIG_ERROR_CODES.has(code);
}
function collectNestedUnhandledErrorCandidates(err) {
    return (0, errors_js_1.collectErrorGraphCandidates)(err, (current) => {
        const nested = [
            current.cause,
            current.reason,
            current.original,
            current.error,
            current.data,
        ];
        if (Array.isArray(current.errors)) {
            nested.push(...current.errors);
        }
        return nested;
    });
}
/**
 * Checks if an error is a transient network error that shouldn't crash the gateway.
 * These are typically temporary connectivity issues that will resolve on their own.
 */
function isTransientNetworkError(err) {
    if (!err) {
        return false;
    }
    for (const candidate of collectNestedUnhandledErrorCandidates(err)) {
        const code = extractErrorCodeOrErrno(candidate);
        if (code && TRANSIENT_NETWORK_CODES.has(code)) {
            return true;
        }
        const name = (0, errors_js_1.readErrorName)(candidate);
        if (name && TRANSIENT_NETWORK_ERROR_NAMES.has(name)) {
            return true;
        }
        if (!candidate || typeof candidate !== "object") {
            continue;
        }
        const rawMessage = candidate.message;
        const message = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(rawMessage);
        if (!message) {
            continue;
        }
        if (TRANSIENT_NETWORK_MESSAGE_CODE_RE.test(message)) {
            return true;
        }
        if (isWrappedFetchFailedMessage(message)) {
            return true;
        }
        if (TRANSIENT_NETWORK_MESSAGE_SNIPPETS.some((snippet) => message.includes(snippet))) {
            return true;
        }
    }
    return false;
}
function isTransientSqliteError(err) {
    if (!err) {
        return false;
    }
    for (const candidate of collectNestedUnhandledErrorCandidates(err)) {
        const code = extractErrorCodeOrErrno(candidate);
        if (code && TRANSIENT_SQLITE_CODES.has(code)) {
            return true;
        }
        if (!hasSqliteSignal(candidate)) {
            continue;
        }
        const sqliteErrcode = extractNumericErrorCode(candidate, "errcode");
        if (sqliteErrcode !== undefined && TRANSIENT_SQLITE_ERRCODES.has(sqliteErrcode)) {
            return true;
        }
        if (!candidate || typeof candidate !== "object") {
            continue;
        }
        const messageParts = [
            candidate.message,
            candidate.errstr,
        ];
        for (const rawMessage of messageParts) {
            const message = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(rawMessage);
            if (!message) {
                continue;
            }
            if (TRANSIENT_SQLITE_MESSAGE_CODE_RE.test(message)) {
                return true;
            }
            if (TRANSIENT_SQLITE_MESSAGE_SNIPPETS.some((snippet) => message.includes(snippet))) {
                return true;
            }
        }
    }
    return false;
}
function isTransientUnhandledRejectionError(err) {
    return isTransientNetworkError(err) || isTransientSqliteError(err);
}
function registerUnhandledRejectionHandler(handler) {
    handlers.add(handler);
    return () => {
        handlers.delete(handler);
    };
}
function isUnhandledRejectionHandled(reason) {
    for (const handler of handlers) {
        try {
            if (handler(reason)) {
                return true;
            }
        }
        catch (err) {
            console.error("[openclaw] Unhandled rejection handler failed:", err instanceof Error ? (err.stack ?? err.message) : err);
        }
    }
    return false;
}
function installUnhandledRejectionHandler() {
    const exitWithTerminalRestore = (reason) => {
        (0, restore_js_1.restoreTerminalState)(reason, { resumeStdinIfPaused: false });
        node_process_1.default.exit(1);
    };
    node_process_1.default.on("unhandledRejection", (reason, _promise) => {
        if (isUnhandledRejectionHandled(reason)) {
            return;
        }
        // AbortError is typically an intentional cancellation (e.g., during shutdown)
        // Log it but don't crash - these are expected during graceful shutdown
        if (isAbortError(reason)) {
            console.warn("[openclaw] Suppressed AbortError:", (0, errors_js_1.formatUncaughtError)(reason));
            return;
        }
        if (isFatalError(reason)) {
            console.error("[openclaw] FATAL unhandled rejection:", (0, errors_js_1.formatUncaughtError)(reason));
            exitWithTerminalRestore("fatal unhandled rejection");
            return;
        }
        if (isConfigError(reason)) {
            console.error("[openclaw] CONFIGURATION ERROR - requires fix:", (0, errors_js_1.formatUncaughtError)(reason));
            exitWithTerminalRestore("configuration error");
            return;
        }
        if (isTransientUnhandledRejectionError(reason)) {
            console.warn("[openclaw] Non-fatal unhandled rejection (continuing):", (0, errors_js_1.formatUncaughtError)(reason));
            return;
        }
        console.error("[openclaw] Unhandled promise rejection:", (0, errors_js_1.formatUncaughtError)(reason));
        exitWithTerminalRestore("unhandled rejection");
    });
}
