"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeSpawnedRunMetadata = normalizeSpawnedRunMetadata;
exports.mapToolContextToSpawnedRunMetadata = mapToolContextToSpawnedRunMetadata;
exports.resolveSpawnedWorkspaceInheritance = resolveSpawnedWorkspaceInheritance;
exports.resolveIngressWorkspaceOverrideForSpawnedRun = resolveIngressWorkspaceOverrideForSpawnedRun;
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const agent_scope_js_1 = require("./agent-scope.js");
function normalizeSpawnedRunMetadata(value) {
    return {
        spawnedBy: (0, string_coerce_js_1.normalizeOptionalString)(value?.spawnedBy),
        groupId: (0, string_coerce_js_1.normalizeOptionalString)(value?.groupId),
        groupChannel: (0, string_coerce_js_1.normalizeOptionalString)(value?.groupChannel),
        groupSpace: (0, string_coerce_js_1.normalizeOptionalString)(value?.groupSpace),
        workspaceDir: (0, string_coerce_js_1.normalizeOptionalString)(value?.workspaceDir),
    };
}
function mapToolContextToSpawnedRunMetadata(value) {
    return {
        groupId: (0, string_coerce_js_1.normalizeOptionalString)(value?.agentGroupId),
        groupChannel: (0, string_coerce_js_1.normalizeOptionalString)(value?.agentGroupChannel),
        groupSpace: (0, string_coerce_js_1.normalizeOptionalString)(value?.agentGroupSpace),
        workspaceDir: (0, string_coerce_js_1.normalizeOptionalString)(value?.workspaceDir),
    };
}
function resolveSpawnedWorkspaceInheritance(params) {
    const explicit = (0, string_coerce_js_1.normalizeOptionalString)(params.explicitWorkspaceDir);
    if (explicit) {
        return explicit;
    }
    // For cross-agent spawns, use the target agent's workspace instead of the requester's.
    const agentId = params.targetAgentId ??
        (params.requesterSessionKey
            ? (0, session_key_js_1.parseAgentSessionKey)(params.requesterSessionKey)?.agentId
            : undefined);
    return agentId ? (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.config, (0, session_key_js_1.normalizeAgentId)(agentId)) : undefined;
}
function resolveIngressWorkspaceOverrideForSpawnedRun(metadata) {
    const normalized = normalizeSpawnedRunMetadata(metadata);
    return normalized.spawnedBy ? normalized.workspaceDir : undefined;
}
