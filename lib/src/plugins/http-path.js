"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizePluginHttpPath = normalizePluginHttpPath;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizePluginHttpPath(path, fallback) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(path);
    if (!trimmed) {
        const fallbackTrimmed = (0, string_coerce_js_1.normalizeOptionalString)(fallback);
        if (!fallbackTrimmed) {
            return null;
        }
        return fallbackTrimmed.startsWith("/") ? fallbackTrimmed : `/${fallbackTrimmed}`;
    }
    return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}
