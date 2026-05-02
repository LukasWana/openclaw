"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeVoiceWakeTriggers = normalizeVoiceWakeTriggers;
exports.formatError = formatError;
const voicewake_js_1 = require("../infra/voicewake.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeVoiceWakeTriggers(input) {
    const raw = Array.isArray(input) ? input : [];
    const cleaned = raw
        .map((v) => (0, string_coerce_js_1.normalizeOptionalString)(v))
        .filter((v) => v !== undefined)
        .slice(0, 32)
        .map((v) => v.slice(0, 64));
    return cleaned.length > 0 ? cleaned : (0, voicewake_js_1.defaultVoiceWakeTriggers)();
}
function formatError(err) {
    if (err instanceof Error) {
        return err.message;
    }
    if (typeof err === "string") {
        return err;
    }
    const statusValue = err?.status;
    const codeValue = err?.code;
    const hasStatus = statusValue !== undefined;
    const hasCode = codeValue !== undefined;
    if (hasStatus || hasCode) {
        const statusText = typeof statusValue === "string" || typeof statusValue === "number"
            ? String(statusValue)
            : "unknown";
        const codeText = typeof codeValue === "string" || typeof codeValue === "number"
            ? String(codeValue)
            : "unknown";
        return `status=${statusText} code=${codeText}`;
    }
    try {
        return JSON.stringify(err, null, 2);
    }
    catch {
        return String(err);
    }
}
