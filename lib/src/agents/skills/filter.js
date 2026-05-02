"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeSkillFilter = normalizeSkillFilter;
exports.normalizeSkillFilterForComparison = normalizeSkillFilterForComparison;
exports.matchesSkillFilter = matchesSkillFilter;
const string_normalization_js_1 = require("../../shared/string-normalization.js");
function normalizeSkillFilter(skillFilter) {
    if (skillFilter === undefined) {
        return undefined;
    }
    return (0, string_normalization_js_1.normalizeStringEntries)(skillFilter);
}
function normalizeSkillFilterForComparison(skillFilter) {
    const normalized = normalizeSkillFilter(skillFilter);
    if (normalized === undefined) {
        return undefined;
    }
    return Array.from(new Set(normalized)).toSorted();
}
function matchesSkillFilter(cached, next) {
    const cachedNormalized = normalizeSkillFilterForComparison(cached);
    const nextNormalized = normalizeSkillFilterForComparison(next);
    if (cachedNormalized === undefined || nextNormalized === undefined) {
        return cachedNormalized === nextNormalized;
    }
    if (cachedNormalized.length !== nextNormalized.length) {
        return false;
    }
    return cachedNormalized.every((entry, index) => entry === nextNormalized[index]);
}
