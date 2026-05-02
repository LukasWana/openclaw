"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.matchesCommandPath = matchesCommandPath;
exports.matchesCommandPathRule = matchesCommandPathRule;
exports.matchesAnyCommandPath = matchesAnyCommandPath;
function isStructuredCommandPathMatchRule(rule) {
    return !Array.isArray(rule);
}
function normalizeCommandPathMatchRule(rule) {
    if (!isStructuredCommandPathMatchRule(rule)) {
        return { pattern: rule, exact: false };
    }
    return { pattern: rule.pattern, exact: rule.exact ?? false };
}
function matchesCommandPath(commandPath, pattern, params) {
    if (pattern.some((segment, index) => commandPath[index] !== segment)) {
        return false;
    }
    return !params?.exact || commandPath.length === pattern.length;
}
function matchesCommandPathRule(commandPath, rule) {
    const normalizedRule = normalizeCommandPathMatchRule(rule);
    return matchesCommandPath(commandPath, normalizedRule.pattern, {
        exact: normalizedRule.exact,
    });
}
function matchesAnyCommandPath(commandPath, rules) {
    return rules.some((rule) => matchesCommandPathRule(commandPath, rule));
}
