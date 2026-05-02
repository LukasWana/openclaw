"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createToolFsPolicy = createToolFsPolicy;
exports.resolveToolFsConfig = resolveToolFsConfig;
exports.resolveEffectiveToolFsWorkspaceOnly = resolveEffectiveToolFsWorkspaceOnly;
exports.resolveEffectiveToolFsRootExpansionAllowed = resolveEffectiveToolFsRootExpansionAllowed;
const agent_scope_js_1 = require("./agent-scope.js");
const sandbox_tool_policy_js_1 = require("./sandbox-tool-policy.js");
const tool_policy_match_js_1 = require("./tool-policy-match.js");
const tool_policy_js_1 = require("./tool-policy.js");
function createToolFsPolicy(params) {
    return {
        workspaceOnly: params.workspaceOnly === true,
    };
}
function resolveToolFsConfig(params) {
    const cfg = params.cfg;
    const globalFs = cfg?.tools?.fs;
    const agentFs = cfg && params.agentId ? (0, agent_scope_js_1.resolveAgentConfig)(cfg, params.agentId)?.tools?.fs : undefined;
    return {
        workspaceOnly: agentFs?.workspaceOnly ?? globalFs?.workspaceOnly,
    };
}
function resolveEffectiveToolFsWorkspaceOnly(params) {
    return resolveToolFsConfig(params).workspaceOnly === true;
}
function resolveEffectiveToolFsRootExpansionAllowed(params) {
    const cfg = params.cfg;
    if (!cfg) {
        return true;
    }
    const agentTools = params.agentId ? (0, agent_scope_js_1.resolveAgentConfig)(cfg, params.agentId)?.tools : undefined;
    const globalTools = cfg.tools;
    const profile = agentTools?.profile ?? globalTools?.profile;
    const profileAlsoAllow = new Set(agentTools?.alsoAllow ?? globalTools?.alsoAllow ?? []);
    const fsConfig = resolveToolFsConfig(params);
    const hasExplicitFsConfig = agentTools?.fs !== undefined || globalTools?.fs !== undefined;
    if (fsConfig.workspaceOnly === true) {
        return false;
    }
    if (hasExplicitFsConfig) {
        profileAlsoAllow.add("read");
        profileAlsoAllow.add("write");
        profileAlsoAllow.add("edit");
    }
    const profilePolicy = (0, tool_policy_js_1.mergeAlsoAllowPolicy)((0, tool_policy_js_1.resolveToolProfilePolicy)(profile), profileAlsoAllow.size > 0 ? Array.from(profileAlsoAllow) : undefined);
    const globalPolicy = (0, sandbox_tool_policy_js_1.pickSandboxToolPolicy)(globalTools);
    const agentPolicy = (0, sandbox_tool_policy_js_1.pickSandboxToolPolicy)(agentTools);
    return (0, tool_policy_match_js_1.isToolAllowedByPolicies)("read", [profilePolicy, globalPolicy, agentPolicy]);
}
