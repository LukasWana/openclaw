"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.respondInvalidParams = respondInvalidParams;
exports.respondUnavailableOnThrow = respondUnavailableOnThrow;
exports.uniqueSortedStrings = uniqueSortedStrings;
exports.safeParseJson = safeParseJson;
exports.respondUnavailableOnNodeInvokeError = respondUnavailableOnNodeInvokeError;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const index_js_1 = require("../protocol/index.js");
const ws_log_js_1 = require("../ws-log.js");
function respondInvalidParams(params) {
    params.respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid ${params.method} params: ${(0, index_js_1.formatValidationErrors)(params.validator.errors)}`));
}
async function respondUnavailableOnThrow(respond, fn) {
    try {
        await fn();
    }
    catch (err) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
    }
}
function uniqueSortedStrings(values) {
    return [...new Set(values.filter((v) => typeof v === "string"))]
        .map((v) => v.trim())
        .filter(Boolean)
        .toSorted();
}
function safeParseJson(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    try {
        return JSON.parse(trimmed);
    }
    catch {
        return { payloadJSON: value };
    }
}
function respondUnavailableOnNodeInvokeError(respond, res) {
    if (res.ok) {
        return true;
    }
    const nodeError = res.error && typeof res.error === "object"
        ? res.error
        : null;
    const nodeCode = (0, string_coerce_js_1.normalizeOptionalString)(nodeError?.code) ?? "";
    const nodeMessage = (0, string_coerce_js_1.normalizeOptionalString)(nodeError?.message) ?? "node invoke failed";
    const message = nodeCode ? `${nodeCode}: ${nodeMessage}` : nodeMessage;
    respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, message, {
        details: { nodeError: res.error ?? null },
    }));
    return false;
}
