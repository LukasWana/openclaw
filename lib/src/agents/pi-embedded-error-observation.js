"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeForConsole = void 0;
exports.buildApiErrorObservationFields = buildApiErrorObservationFields;
exports.buildTextObservationFields = buildTextObservationFields;
const config_js_1 = require("../logging/config.js");
const redact_identifier_js_1 = require("../logging/redact-identifier.js");
const redact_js_1 = require("../logging/redact.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const pi_embedded_helpers_js_1 = require("./pi-embedded-helpers.js");
const stable_stringify_js_1 = require("./stable-stringify.js");
var console_sanitize_js_1 = require("./console-sanitize.js");
Object.defineProperty(exports, "sanitizeForConsole", { enumerable: true, get: function () { return console_sanitize_js_1.sanitizeForConsole; } });
const MAX_OBSERVATION_INPUT_CHARS = 64000;
const MAX_FINGERPRINT_MESSAGE_CHARS = 8000;
const RAW_ERROR_PREVIEW_MAX_CHARS = 400;
const PROVIDER_ERROR_PREVIEW_MAX_CHARS = 200;
const REQUEST_ID_RE = /\brequest[_ ]?id\b\s*[:=]\s*["'()]*([A-Za-z0-9._:-]+)/i;
const OBSERVATION_EXTRA_REDACT_PATTERNS = [
    String.raw `\b(?:x-)?api[-_]?key\b\s*[:=]\s*(["']?)([^\s"'\\;]+)\1`,
    String.raw `"(?:api[-_]?key|api_key)"\s*:\s*"([^"]+)"`,
    String.raw `(?:\bCookie\b\s*[:=]\s*[^;=\s]+=|;\s*[^;=\s]+=)([^;\s\r\n]+)`,
];
function resolveConfiguredRedactPatterns() {
    const configured = (0, config_js_1.readLoggingConfig)()?.redactPatterns;
    if (!Array.isArray(configured)) {
        return [];
    }
    return configured.filter((pattern) => typeof pattern === "string");
}
function truncateForObservation(text, maxChars) {
    const trimmed = text?.trim();
    if (!trimmed) {
        return undefined;
    }
    return trimmed.length > maxChars ? `${trimmed.slice(0, maxChars)}…` : trimmed;
}
function boundObservationInput(text) {
    const trimmed = text?.trim();
    if (!trimmed) {
        return undefined;
    }
    return trimmed.length > MAX_OBSERVATION_INPUT_CHARS
        ? trimmed.slice(0, MAX_OBSERVATION_INPUT_CHARS)
        : trimmed;
}
function replaceRequestIdPreview(text, requestId) {
    if (!text || !requestId) {
        return text;
    }
    return text.split(requestId).join((0, redact_identifier_js_1.redactIdentifier)(requestId, { len: 12 }));
}
function redactObservationText(text) {
    if (!text) {
        return text;
    }
    // Observation logs must stay redacted even when operators disable general-purpose
    // log redaction, otherwise raw provider payloads leak back into always-on logs.
    const configuredPatterns = resolveConfiguredRedactPatterns();
    return (0, redact_js_1.redactSensitiveText)(text, {
        mode: "tools",
        patterns: [
            ...(0, redact_js_1.getDefaultRedactPatterns)(),
            ...configuredPatterns,
            ...OBSERVATION_EXTRA_REDACT_PATTERNS,
        ],
    });
}
function buildObservationFingerprint(params) {
    const boundedMessage = params.message && params.message.length > MAX_FINGERPRINT_MESSAGE_CHARS
        ? params.message.slice(0, MAX_FINGERPRINT_MESSAGE_CHARS)
        : params.message;
    const structured = params.httpCode || params.type || boundedMessage
        ? (0, stable_stringify_js_1.stableStringify)({
            httpCode: params.httpCode,
            type: params.type,
            message: boundedMessage,
        })
        : null;
    if (structured) {
        return structured;
    }
    if (params.requestId) {
        return params.raw.split(params.requestId).join("<request_id>");
    }
    return (0, pi_embedded_helpers_js_1.getApiErrorPayloadFingerprint)(params.raw);
}
function buildApiErrorObservationFields(rawError, opts) {
    const trimmed = boundObservationInput(rawError);
    if (!trimmed) {
        return {};
    }
    try {
        const parsed = (0, pi_embedded_helpers_js_1.parseApiErrorInfo)(trimmed);
        const requestId = parsed?.requestId ?? (0, string_coerce_js_1.normalizeOptionalString)(trimmed.match(REQUEST_ID_RE)?.[1]);
        const requestIdHash = requestId ? (0, redact_identifier_js_1.redactIdentifier)(requestId, { len: 12 }) : undefined;
        const rawFingerprint = buildObservationFingerprint({
            raw: trimmed,
            requestId,
            httpCode: parsed?.httpCode,
            type: parsed?.type,
            message: parsed?.message,
        });
        const redactedRawPreview = replaceRequestIdPreview(redactObservationText(trimmed), requestId);
        const redactedProviderMessage = replaceRequestIdPreview(redactObservationText(parsed?.message), requestId);
        return {
            rawErrorPreview: truncateForObservation(redactedRawPreview, RAW_ERROR_PREVIEW_MAX_CHARS),
            rawErrorHash: (0, redact_identifier_js_1.redactIdentifier)(trimmed, { len: 12 }),
            rawErrorFingerprint: rawFingerprint
                ? (0, redact_identifier_js_1.redactIdentifier)(rawFingerprint, { len: 12 })
                : undefined,
            httpCode: parsed?.httpCode,
            providerRuntimeFailureKind: (0, pi_embedded_helpers_js_1.classifyProviderRuntimeFailureKind)({
                status: parsed?.httpCode ? Number(parsed.httpCode) : undefined,
                message: trimmed,
                provider: opts?.provider,
            }),
            providerErrorType: parsed?.type,
            providerErrorMessagePreview: truncateForObservation(redactedProviderMessage, PROVIDER_ERROR_PREVIEW_MAX_CHARS),
            requestIdHash,
        };
    }
    catch {
        return {};
    }
}
function buildTextObservationFields(text, opts) {
    const observed = buildApiErrorObservationFields(text, opts);
    return {
        textPreview: observed.rawErrorPreview,
        textHash: observed.rawErrorHash,
        textFingerprint: observed.rawErrorFingerprint,
        httpCode: observed.httpCode,
        providerRuntimeFailureKind: observed.providerRuntimeFailureKind,
        providerErrorType: observed.providerErrorType,
        providerErrorMessagePreview: observed.providerErrorMessagePreview,
        requestIdHash: observed.requestIdHash,
    };
}
