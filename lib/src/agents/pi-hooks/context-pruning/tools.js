"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.makeToolPrunablePredicate = makeToolPrunablePredicate;
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const glob_pattern_js_1 = require("../../glob-pattern.js");
function normalizeGlob(value) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value ?? "");
}
function makeToolPrunablePredicate(match) {
    const deny = (0, glob_pattern_js_1.compileGlobPatterns)({ raw: match.deny, normalize: normalizeGlob });
    const allow = (0, glob_pattern_js_1.compileGlobPatterns)({ raw: match.allow, normalize: normalizeGlob });
    return (toolName) => {
        const normalized = normalizeGlob(toolName);
        if ((0, glob_pattern_js_1.matchesAnyGlobPattern)(normalized, deny)) {
            return false;
        }
        if (allow.length === 0) {
            return true;
        }
        return (0, glob_pattern_js_1.matchesAnyGlobPattern)(normalized, allow);
    };
}
