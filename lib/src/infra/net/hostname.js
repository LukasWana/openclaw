"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeHostname = normalizeHostname;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function normalizeHostname(hostname) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(hostname).replace(/\.$/, "");
    if (normalized.startsWith("[") && normalized.endsWith("]")) {
        return normalized.slice(1, -1);
    }
    return normalized;
}
