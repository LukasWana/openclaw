"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasAllowFromEntries = hasAllowFromEntries;
const string_normalization_js_1 = require("../../../shared/string-normalization.js");
function hasAllowFromEntries(list) {
    return Array.isArray(list) && (0, string_normalization_js_1.normalizeStringEntries)(list).length > 0;
}
