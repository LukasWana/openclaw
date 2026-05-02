"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TOOL_GROUPS = void 0;
exports.normalizeToolName = normalizeToolName;
exports.normalizeToolList = normalizeToolList;
exports.expandToolGroups = expandToolGroups;
exports.resolveToolProfilePolicy = resolveToolProfilePolicy;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const tool_catalog_js_1 = require("./tool-catalog.js");
const TOOL_NAME_ALIASES = {
    bash: "exec",
    "apply-patch": "apply_patch",
};
exports.TOOL_GROUPS = { ...tool_catalog_js_1.CORE_TOOL_GROUPS };
function normalizeToolName(name) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(name);
    return TOOL_NAME_ALIASES[normalized] ?? normalized;
}
function normalizeToolList(list) {
    if (!list) {
        return [];
    }
    return list.map(normalizeToolName).filter(Boolean);
}
function expandToolGroups(list) {
    const normalized = normalizeToolList(list);
    const expanded = [];
    for (const value of normalized) {
        const group = exports.TOOL_GROUPS[value];
        if (group) {
            expanded.push(...group);
            continue;
        }
        expanded.push(value);
    }
    return Array.from(new Set(expanded));
}
function resolveToolProfilePolicy(profile) {
    return (0, tool_catalog_js_1.resolveCoreToolProfilePolicy)(profile);
}
