"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isRunnerAbortError = isRunnerAbortError;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
/**
 * Runner abort check. Catches any abort-related message for embedded runners.
 * More permissive than the core isAbortError since runners need to catch
 * various abort signals from different sources.
 */
function isRunnerAbortError(err) {
    if (!err || typeof err !== "object") {
        return false;
    }
    const name = "name" in err ? String(err.name) : "";
    if (name === "AbortError") {
        return true;
    }
    const message = "message" in err && typeof err.message === "string"
        ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(err.message)
        : "";
    return message.includes("aborted");
}
