"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatBonjourError = formatBonjourError;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function formatBonjourError(err) {
    if (err instanceof Error) {
        const trimmedMessage = err.message.trim();
        const msg = trimmedMessage || err.name || ((0, string_coerce_js_1.normalizeOptionalString)(String(err)) ?? "");
        if (err.name && err.name !== "Error") {
            return msg === err.name ? err.name : `${err.name}: ${msg}`;
        }
        return msg;
    }
    return String(err);
}
