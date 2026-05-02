"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readBooleanParam = readBooleanParam;
const string_coerce_js_1 = require("../shared/string-coerce.js");
/** Read loose boolean params from tool input that may arrive as booleans or "true"/"false" strings. */
function readBooleanParam(params, key) {
    const raw = params[key];
    if (typeof raw === "boolean") {
        return raw;
    }
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (normalized === "true") {
        return true;
    }
    if (normalized === "false") {
        return false;
    }
    return undefined;
}
