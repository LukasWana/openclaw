"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEnvLogLevelOverride = resolveEnvLogLevelOverride;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const levels_js_1 = require("./levels.js");
const state_js_1 = require("./state.js");
function resolveEnvLogLevelOverride() {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(process.env.OPENCLAW_LOG_LEVEL) ?? "";
    if (!trimmed) {
        state_js_1.loggingState.invalidEnvLogLevelValue = null;
        return undefined;
    }
    const parsed = (0, levels_js_1.tryParseLogLevel)(trimmed);
    if (parsed) {
        state_js_1.loggingState.invalidEnvLogLevelValue = null;
        return parsed;
    }
    if (state_js_1.loggingState.invalidEnvLogLevelValue !== trimmed) {
        state_js_1.loggingState.invalidEnvLogLevelValue = trimmed;
        process.stderr.write(`[openclaw] Ignoring invalid OPENCLAW_LOG_LEVEL="${trimmed}" (allowed: ${levels_js_1.ALLOWED_LOG_LEVELS.join("|")}).\n`);
    }
    return undefined;
}
