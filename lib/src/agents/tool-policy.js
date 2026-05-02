"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TOOL_GROUPS = exports.resolveToolProfilePolicy = exports.normalizeToolName = exports.normalizeToolList = exports.expandToolGroups = void 0;
exports.resolveOwnerOnlyToolApprovalClass = resolveOwnerOnlyToolApprovalClass;
exports.isOwnerOnlyToolName = isOwnerOnlyToolName;
exports.applyOwnerOnlyToolPolicy = applyOwnerOnlyToolPolicy;
exports.collectExplicitAllowlist = collectExplicitAllowlist;
exports.buildPluginToolGroups = buildPluginToolGroups;
exports.expandPluginGroups = expandPluginGroups;
exports.expandPolicyWithPluginGroups = expandPolicyWithPluginGroups;
exports.analyzeAllowlistByToolType = analyzeAllowlistByToolType;
exports.mergeAlsoAllowPolicy = mergeAlsoAllowPolicy;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const tool_policy_shared_js_1 = require("./tool-policy-shared.js");
var tool_policy_shared_js_2 = require("./tool-policy-shared.js");
Object.defineProperty(exports, "expandToolGroups", { enumerable: true, get: function () { return tool_policy_shared_js_2.expandToolGroups; } });
Object.defineProperty(exports, "normalizeToolList", { enumerable: true, get: function () { return tool_policy_shared_js_2.normalizeToolList; } });
Object.defineProperty(exports, "normalizeToolName", { enumerable: true, get: function () { return tool_policy_shared_js_2.normalizeToolName; } });
Object.defineProperty(exports, "resolveToolProfilePolicy", { enumerable: true, get: function () { return tool_policy_shared_js_2.resolveToolProfilePolicy; } });
Object.defineProperty(exports, "TOOL_GROUPS", { enumerable: true, get: function () { return tool_policy_shared_js_2.TOOL_GROUPS; } });
// Keep tool-policy browser-safe: do not import tools/common at runtime.
function wrapOwnerOnlyToolExecution(tool, senderIsOwner) {
    if (tool.ownerOnly !== true || senderIsOwner || !tool.execute) {
        return tool;
    }
    return {
        ...tool,
        execute: async () => {
            throw new Error("Tool restricted to owner senders.");
        },
    };
}
const OWNER_ONLY_TOOL_APPROVAL_CLASS_FALLBACKS = new Map([
    ["whatsapp_login", "interactive"],
    ["cron", "control_plane"],
    ["gateway", "control_plane"],
    ["nodes", "exec_capable"],
]);
function resolveOwnerOnlyToolApprovalClass(name) {
    return OWNER_ONLY_TOOL_APPROVAL_CLASS_FALLBACKS.get((0, tool_policy_shared_js_1.normalizeToolName)(name));
}
function isOwnerOnlyToolName(name) {
    return resolveOwnerOnlyToolApprovalClass(name) !== undefined;
}
function isOwnerOnlyTool(tool) {
    return tool.ownerOnly === true || isOwnerOnlyToolName(tool.name);
}
function applyOwnerOnlyToolPolicy(tools, senderIsOwner) {
    const withGuard = tools.map((tool) => {
        if (!isOwnerOnlyTool(tool)) {
            return tool;
        }
        return wrapOwnerOnlyToolExecution(tool, senderIsOwner);
    });
    if (senderIsOwner) {
        return withGuard;
    }
    return withGuard.filter((tool) => !isOwnerOnlyTool(tool));
}
function collectExplicitAllowlist(policies) {
    const entries = [];
    for (const policy of policies) {
        if (!policy?.allow) {
            continue;
        }
        for (const value of policy.allow) {
            if (typeof value !== "string") {
                continue;
            }
            const trimmed = value.trim();
            if (trimmed) {
                entries.push(trimmed);
            }
        }
    }
    return entries;
}
function buildPluginToolGroups(params) {
    const all = [];
    const byPlugin = new Map();
    for (const tool of params.tools) {
        const meta = params.toolMeta(tool);
        if (!meta) {
            continue;
        }
        const name = (0, tool_policy_shared_js_1.normalizeToolName)(tool.name);
        all.push(name);
        const pluginId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(meta.pluginId);
        if (!pluginId) {
            continue;
        }
        const list = byPlugin.get(pluginId) ?? [];
        list.push(name);
        byPlugin.set(pluginId, list);
    }
    return { all, byPlugin };
}
function expandPluginGroups(list, groups) {
    if (!list || list.length === 0) {
        return list;
    }
    const expanded = [];
    for (const entry of list) {
        const normalized = (0, tool_policy_shared_js_1.normalizeToolName)(entry);
        if (normalized === "group:plugins") {
            if (groups.all.length > 0) {
                expanded.push(...groups.all);
            }
            else {
                expanded.push(normalized);
            }
            continue;
        }
        const tools = groups.byPlugin.get(normalized);
        if (tools && tools.length > 0) {
            expanded.push(...tools);
            continue;
        }
        expanded.push(normalized);
    }
    return Array.from(new Set(expanded));
}
function expandPolicyWithPluginGroups(policy, groups) {
    if (!policy) {
        return undefined;
    }
    return {
        allow: expandPluginGroups(policy.allow, groups),
        deny: expandPluginGroups(policy.deny, groups),
    };
}
function analyzeAllowlistByToolType(policy, groups, coreTools) {
    if (!policy?.allow || policy.allow.length === 0) {
        return { policy, unknownAllowlist: [], pluginOnlyAllowlist: false };
    }
    const normalized = (0, tool_policy_shared_js_1.normalizeToolList)(policy.allow);
    if (normalized.length === 0) {
        return { policy, unknownAllowlist: [], pluginOnlyAllowlist: false };
    }
    const pluginIds = new Set(groups.byPlugin.keys());
    const pluginTools = new Set(groups.all);
    const unknownAllowlist = [];
    let hasOnlyPluginEntries = true;
    for (const entry of normalized) {
        if (entry === "*") {
            hasOnlyPluginEntries = false;
            continue;
        }
        const isPluginEntry = entry === "group:plugins" || pluginIds.has(entry) || pluginTools.has(entry);
        const expanded = (0, tool_policy_shared_js_1.expandToolGroups)([entry]);
        const isCoreEntry = expanded.some((tool) => coreTools.has(tool));
        if (!isPluginEntry) {
            hasOnlyPluginEntries = false;
        }
        if (!isCoreEntry && !isPluginEntry) {
            unknownAllowlist.push(entry);
        }
    }
    const pluginOnlyAllowlist = hasOnlyPluginEntries;
    return {
        policy,
        unknownAllowlist: Array.from(new Set(unknownAllowlist)),
        pluginOnlyAllowlist,
    };
}
function mergeAlsoAllowPolicy(policy, alsoAllow) {
    if (!policy?.allow || !Array.isArray(alsoAllow) || alsoAllow.length === 0) {
        return policy;
    }
    return { ...policy, allow: Array.from(new Set([...policy.allow, ...alsoAllow])) };
}
