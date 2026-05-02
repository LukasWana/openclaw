"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.asRecord = void 0;
exports.normalizeTrimmedString = normalizeTrimmedString;
var record_coerce_js_1 = require("../../shared/record-coerce.js");
Object.defineProperty(exports, "asRecord", { enumerable: true, get: function () { return record_coerce_js_1.asOptionalRecord; } });
function normalizeTrimmedString(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}
