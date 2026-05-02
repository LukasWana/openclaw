"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isToolAllowedByPolicyName = isToolAllowedByPolicyName;
exports.isToolAllowedByPolicies = isToolAllowedByPolicies;
const glob_pattern_js_1 = require("./glob-pattern.js");
const tool_policy_js_1 = require("./tool-policy.js");
function makeToolPolicyMatcher(policy) {
    const deny = (0, glob_pattern_js_1.compileGlobPatterns)({
        raw: (0, tool_policy_js_1.expandToolGroups)(policy.deny ?? []),
        normalize: tool_policy_js_1.normalizeToolName,
    });
    const allow = (0, glob_pattern_js_1.compileGlobPatterns)({
        raw: (0, tool_policy_js_1.expandToolGroups)(policy.allow ?? []),
        normalize: tool_policy_js_1.normalizeToolName,
    });
    return (name) => {
        const normalized = (0, tool_policy_js_1.normalizeToolName)(name);
        if ((0, glob_pattern_js_1.matchesAnyGlobPattern)(normalized, deny)) {
            return false;
        }
        if (normalized === "apply_patch" && (0, glob_pattern_js_1.matchesAnyGlobPattern)("write", deny)) {
            return false;
        }
        if (allow.length === 0) {
            return true;
        }
        if ((0, glob_pattern_js_1.matchesAnyGlobPattern)(normalized, allow)) {
            return true;
        }
        if (normalized === "apply_patch" && (0, glob_pattern_js_1.matchesAnyGlobPattern)("write", allow)) {
            return true;
        }
        return false;
    };
}
function isToolAllowedByPolicyName(name, policy) {
    if (!policy) {
        return true;
    }
    return makeToolPolicyMatcher(policy)(name);
}
function isToolAllowedByPolicies(name, policies) {
    return policies.every((policy) => isToolAllowedByPolicyName(name, policy));
}
