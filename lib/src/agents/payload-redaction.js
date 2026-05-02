"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.REDACTED_IMAGE_DATA = void 0;
exports.redactImageDataForDiagnostics = redactImageDataForDiagnostics;
exports.sanitizeDiagnosticPayload = sanitizeDiagnosticPayload;
const node_crypto_1 = __importDefault(require("node:crypto"));
const base64_js_1 = require("../media/base64.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
exports.REDACTED_IMAGE_DATA = "<redacted>";
const NON_CREDENTIAL_FIELD_NAMES = new Set([
    "passwordfile",
    "tokenbudget",
    "tokencount",
    "tokenfield",
    "tokenlimit",
    "tokens",
]);
function normalizeFieldName(value) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value.replaceAll(/[^a-z0-9]/gi, ""));
}
function isCredentialFieldName(key) {
    const normalized = normalizeFieldName(key);
    if (!normalized || NON_CREDENTIAL_FIELD_NAMES.has(normalized)) {
        return false;
    }
    if (normalized === "authorization" || normalized === "proxyauthorization") {
        return true;
    }
    return (normalized.endsWith("apikey") ||
        normalized.endsWith("password") ||
        normalized.endsWith("passwd") ||
        normalized.endsWith("passphrase") ||
        normalized.endsWith("secret") ||
        normalized.endsWith("secretkey") ||
        normalized.endsWith("token"));
}
function hasImageMime(record) {
    const candidates = [
        (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(record.mimeType),
        (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(record.media_type),
        (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(record.mime_type),
    ];
    return candidates.some((value) => value.startsWith("image/"));
}
function shouldRedactImageData(record) {
    if (typeof record.data !== "string") {
        return false;
    }
    const type = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(record.type);
    return type === "image" || hasImageMime(record);
}
function digestBase64Payload(data) {
    return node_crypto_1.default.createHash("sha256").update(data).digest("hex");
}
function visitDiagnosticPayload(value, opts) {
    const seen = new WeakSet();
    const visit = (input) => {
        if (Array.isArray(input)) {
            return input.map((entry) => visit(entry));
        }
        if (!input || typeof input !== "object") {
            return input;
        }
        if (seen.has(input)) {
            return "[Circular]";
        }
        seen.add(input);
        const record = input;
        const out = {};
        for (const [key, val] of Object.entries(record)) {
            if (opts?.omitField?.(key)) {
                continue;
            }
            out[key] = visit(val);
        }
        if (shouldRedactImageData(record)) {
            out.data = exports.REDACTED_IMAGE_DATA;
            out.bytes = (0, base64_js_1.estimateBase64DecodedBytes)(record.data);
            out.sha256 = digestBase64Payload(record.data);
        }
        return out;
    };
    return visit(value);
}
/**
 * Redacts image/base64 payload data from diagnostic objects before persistence.
 */
function redactImageDataForDiagnostics(value) {
    return visitDiagnosticPayload(value);
}
/**
 * Removes credential-like fields and image/base64 payload data from diagnostic
 * objects before persistence.
 */
function sanitizeDiagnosticPayload(value) {
    return visitDiagnosticPayload(value, { omitField: isCredentialFieldName });
}
