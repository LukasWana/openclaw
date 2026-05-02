"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TTS_AUTO_MODES = void 0;
exports.normalizeTtsAutoMode = normalizeTtsAutoMode;
const string_coerce_js_1 = require("../shared/string-coerce.js");
exports.TTS_AUTO_MODES = new Set(["off", "always", "inbound", "tagged"]);
function normalizeTtsAutoMode(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (exports.TTS_AUTO_MODES.has(normalized)) {
        return normalized;
    }
    return undefined;
}
