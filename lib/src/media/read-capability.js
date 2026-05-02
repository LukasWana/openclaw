"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAgentScopedHostMediaReadFile = createAgentScopedHostMediaReadFile;
exports.resolveAgentScopedOutboundMediaAccess = resolveAgentScopedOutboundMediaAccess;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const path_policy_js_1 = require("../agents/path-policy.js");
const pi_tools_policy_js_1 = require("../agents/pi-tools.policy.js");
const tool_fs_policy_js_1 = require("../agents/tool-fs-policy.js");
const tool_policy_match_js_1 = require("../agents/tool-policy-match.js");
const workspace_dir_js_1 = require("../agents/workspace-dir.js");
const fs_safe_js_1 = require("../infra/fs-safe.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const local_roots_js_1 = require("./local-roots.js");
function isAgentScopedHostMediaReadAllowed(params) {
    if (!(0, tool_fs_policy_js_1.resolveEffectiveToolFsRootExpansionAllowed)({
        cfg: params.cfg,
        agentId: params.agentId,
    })) {
        return false;
    }
    const groupPolicy = (0, pi_tools_policy_js_1.resolveGroupToolPolicy)({
        config: params.cfg,
        sessionKey: params.sessionKey,
        messageProvider: params.messageProvider,
        groupId: params.groupId,
        groupChannel: params.groupChannel,
        groupSpace: params.groupSpace,
        accountId: params.accountId,
        senderId: (0, string_coerce_js_1.normalizeOptionalString)(params.requesterSenderId),
        senderName: (0, string_coerce_js_1.normalizeOptionalString)(params.requesterSenderName),
        senderUsername: (0, string_coerce_js_1.normalizeOptionalString)(params.requesterSenderUsername),
        senderE164: (0, string_coerce_js_1.normalizeOptionalString)(params.requesterSenderE164),
    });
    // Sender/group policy only applies when a concrete group override exists.
    if (groupPolicy && !(0, tool_policy_match_js_1.isToolAllowedByPolicies)("read", [groupPolicy])) {
        return false;
    }
    return true;
}
function createAgentScopedHostMediaReadFile(params) {
    if (!isAgentScopedHostMediaReadAllowed(params)) {
        return undefined;
    }
    const inferredWorkspaceDir = params.workspaceDir ??
        (params.agentId ? (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, params.agentId) : undefined);
    const workspaceRoot = (0, workspace_dir_js_1.resolveWorkspaceRoot)(inferredWorkspaceDir);
    return async (filePath) => {
        const resolvedPath = (0, path_policy_js_1.resolvePathFromInput)(filePath, workspaceRoot);
        return (await (0, fs_safe_js_1.readLocalFileSafely)({ filePath: resolvedPath })).buffer;
    };
}
function resolveAgentScopedOutboundMediaAccess(params) {
    const hostMediaReadAllowed = isAgentScopedHostMediaReadAllowed(params);
    const localRoots = params.mediaAccess?.localRoots ??
        (hostMediaReadAllowed
            ? (0, local_roots_js_1.getAgentScopedMediaLocalRootsForSources)({
                cfg: params.cfg,
                agentId: params.agentId,
                mediaSources: params.mediaSources,
            })
            : (0, local_roots_js_1.getAgentScopedMediaLocalRoots)(params.cfg, params.agentId));
    const resolvedWorkspaceDir = params.workspaceDir ??
        params.mediaAccess?.workspaceDir ??
        (params.agentId ? (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, params.agentId) : undefined);
    const readFile = params.mediaAccess?.readFile ??
        params.mediaReadFile ??
        (hostMediaReadAllowed
            ? createAgentScopedHostMediaReadFile({
                cfg: params.cfg,
                agentId: params.agentId,
                workspaceDir: resolvedWorkspaceDir,
                sessionKey: params.sessionKey,
                messageProvider: params.messageProvider,
                groupId: params.groupId,
                groupChannel: params.groupChannel,
                groupSpace: params.groupSpace,
                accountId: params.accountId,
                requesterSenderId: params.requesterSenderId,
                requesterSenderName: params.requesterSenderName,
                requesterSenderUsername: params.requesterSenderUsername,
                requesterSenderE164: params.requesterSenderE164,
            })
            : undefined);
    return {
        ...(localRoots?.length ? { localRoots } : {}),
        ...(readFile ? { readFile } : {}),
        ...(resolvedWorkspaceDir ? { workspaceDir: resolvedWorkspaceDir } : {}),
    };
}
