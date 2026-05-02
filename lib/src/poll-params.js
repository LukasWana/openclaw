"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TELEGRAM_POLL_CREATION_PARAM_NAMES = exports.SHARED_POLL_CREATION_PARAM_NAMES = exports.POLL_CREATION_PARAM_NAMES = exports.POLL_CREATION_PARAM_DEFS = void 0;
exports.resolveTelegramPollVisibility = resolveTelegramPollVisibility;
exports.hasPollCreationParams = hasPollCreationParams;
const param_key_js_1 = require("./param-key.js");
const string_coerce_js_1 = require("./shared/string-coerce.js");
const SHARED_POLL_CREATION_PARAM_DEFS = {
    pollQuestion: { kind: "string" },
    pollOption: { kind: "stringArray" },
    pollDurationHours: { kind: "number" },
    pollMulti: { kind: "boolean" },
};
const TELEGRAM_POLL_CREATION_PARAM_DEFS = {
    pollDurationSeconds: { kind: "number" },
    pollAnonymous: { kind: "boolean" },
    pollPublic: { kind: "boolean" },
};
exports.POLL_CREATION_PARAM_DEFS = {
    ...SHARED_POLL_CREATION_PARAM_DEFS,
    ...TELEGRAM_POLL_CREATION_PARAM_DEFS,
};
exports.POLL_CREATION_PARAM_NAMES = Object.keys(exports.POLL_CREATION_PARAM_DEFS);
exports.SHARED_POLL_CREATION_PARAM_NAMES = Object.keys(SHARED_POLL_CREATION_PARAM_DEFS);
exports.TELEGRAM_POLL_CREATION_PARAM_NAMES = Object.keys(TELEGRAM_POLL_CREATION_PARAM_DEFS);
function readPollParamRaw(params, key) {
    return (0, param_key_js_1.readSnakeCaseParamRaw)(params, key);
}
function resolveTelegramPollVisibility(params) {
    if (params.pollAnonymous && params.pollPublic) {
        throw new Error("pollAnonymous and pollPublic are mutually exclusive");
    }
    return params.pollAnonymous ? true : params.pollPublic ? false : undefined;
}
function hasPollCreationParams(params) {
    for (const key of exports.POLL_CREATION_PARAM_NAMES) {
        const def = exports.POLL_CREATION_PARAM_DEFS[key];
        const value = readPollParamRaw(params, key);
        if (def.kind === "string" && typeof value === "string" && value.trim().length > 0) {
            return true;
        }
        if (def.kind === "stringArray") {
            if (Array.isArray(value) &&
                value.some((entry) => typeof entry === "string" && entry.trim())) {
                return true;
            }
            if (typeof value === "string" && value.trim().length > 0) {
                return true;
            }
        }
        if (def.kind === "number") {
            // Treat zero-valued numeric defaults as unset, but preserve any non-zero
            // numeric value as explicit poll intent so invalid durations still hit
            // the poll-only validation path.
            if (typeof value === "number" && Number.isFinite(value) && value !== 0) {
                return true;
            }
            if (typeof value === "string") {
                const trimmed = value.trim();
                const parsed = Number(trimmed);
                if (trimmed.length > 0 && Number.isFinite(parsed) && parsed !== 0) {
                    return true;
                }
            }
        }
        if (def.kind === "boolean") {
            if (value === true) {
                return true;
            }
            if (typeof value === "string" && (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value) === "true") {
                return true;
            }
        }
    }
    return false;
}
