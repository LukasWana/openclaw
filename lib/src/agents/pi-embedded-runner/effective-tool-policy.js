"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyFinalEffectiveToolPolicy = applyFinalEffectiveToolPolicy;
const tools_js_1 = require("../../plugins/tools.js");
const session_key_js_1 = require("../../routing/session-key.js");
const pi_tools_policy_js_1 = require("../pi-tools.policy.js");
const tool_policy_pipeline_js_1 = require("../tool-policy-pipeline.js");
const tool_policy_js_1 = require("../tool-policy.js");
function resolveTrustedGroupId(params) {
    const callerGroupId = (params.groupId ?? "").trim();
    if (!callerGroupId) {
        return { groupId: params.groupId, dropped: false };
    }
    const sessionGroupIds = (0, pi_tools_policy_js_1.resolveGroupContextFromSessionKey)(params.sessionKey).groupIds ?? [];
    const spawnedGroupIds = (0, pi_tools_policy_js_1.resolveGroupContextFromSessionKey)(params.spawnedBy).groupIds ?? [];
    const trusted = [...sessionGroupIds, ...spawnedGroupIds];
    // Fail-closed: if the session/spawnedBy keys do not encode a group context,
    // we have no server-verified ground truth to compare the caller value
    // against. A non-group session (direct, subagent, cron) should not consult
    // a group-scoped tool policy at all, and accepting the caller's groupId
    // here would let an attacker widen bundled-tool availability by sending
    // an arbitrary group id.
    if (trusted.length === 0) {
        return { groupId: null, dropped: true };
    }
    if (trusted.includes(callerGroupId)) {
        return { groupId: params.groupId, dropped: false };
    }
    return { groupId: null, dropped: true };
}
function applyFinalEffectiveToolPolicy(params) {
    if (params.bundledTools.length === 0) {
        return params.bundledTools;
    }
    const trustedGroup = resolveTrustedGroupId(params);
    if (trustedGroup.dropped) {
        params.warn("effective tool policy: dropping caller-provided groupId that does not match session-derived group context");
    }
    const { agentId, globalPolicy, globalProviderPolicy, agentPolicy, agentProviderPolicy, profile, providerProfile, profileAlsoAllow, providerProfileAlsoAllow, } = (0, pi_tools_policy_js_1.resolveEffectiveToolPolicy)({
        config: params.config,
        sessionKey: params.sessionKey,
        agentId: params.agentId,
        modelProvider: params.modelProvider,
        modelId: params.modelId,
    });
    const groupPolicy = (0, pi_tools_policy_js_1.resolveGroupToolPolicy)({
        config: params.config,
        sessionKey: params.sessionKey,
        spawnedBy: params.spawnedBy,
        messageProvider: params.messageProvider,
        groupId: trustedGroup.groupId,
        groupChannel: trustedGroup.dropped ? null : params.groupChannel,
        groupSpace: trustedGroup.dropped ? null : params.groupSpace,
        accountId: params.agentAccountId,
        senderId: params.senderId,
        senderName: params.senderName,
        senderUsername: params.senderUsername,
        senderE164: params.senderE164,
    });
    const profilePolicy = (0, tool_policy_js_1.resolveToolProfilePolicy)(profile);
    const providerProfilePolicy = (0, tool_policy_js_1.resolveToolProfilePolicy)(providerProfile);
    const profilePolicyWithAlsoAllow = (0, tool_policy_js_1.mergeAlsoAllowPolicy)(profilePolicy, profileAlsoAllow);
    const providerProfilePolicyWithAlsoAllow = (0, tool_policy_js_1.mergeAlsoAllowPolicy)(providerProfilePolicy, providerProfileAlsoAllow);
    const subagentPolicy = (0, session_key_js_1.isSubagentSessionKey)(params.sessionKey) && params.sessionKey
        ? (0, pi_tools_policy_js_1.resolveSubagentToolPolicyForSession)(params.config, params.sessionKey)
        : undefined;
    const ownerFiltered = (0, tool_policy_js_1.applyOwnerOnlyToolPolicy)(params.bundledTools, params.senderIsOwner === true);
    // Suppress unavailable-core-tool warnings on every step of this pass.
    // `applyToolPolicyPipeline` infers `coreToolNames` from the `tools` array
    // it's filtering, and this pass only sees the bundled MCP/LSP subset.
    // Normal core allowlist entries (e.g. `tools.allow: ["read", "exec"]`)
    // would look "unknown" relative to that reduced set even though they are
    // valid core names already resolved by `createOpenClawCodingTools()` in
    // the first pass — keeping those warnings on would pollute logs and evict
    // real diagnostics from the shared warning cache. Genuinely unknown
    // entries (typos) still surface through the `otherEntries` path in
    // `applyToolPolicyPipeline`.
    const pipelineSteps = [
        ...(0, tool_policy_pipeline_js_1.buildDefaultToolPolicyPipelineSteps)({
            profilePolicy: profilePolicyWithAlsoAllow,
            profile,
            profileUnavailableCoreWarningAllowlist: profilePolicy?.allow,
            providerProfilePolicy: providerProfilePolicyWithAlsoAllow,
            providerProfile,
            providerProfileUnavailableCoreWarningAllowlist: providerProfilePolicy?.allow,
            globalPolicy,
            globalProviderPolicy,
            agentPolicy,
            agentProviderPolicy,
            groupPolicy,
            agentId,
        }),
        { policy: params.sandboxToolPolicy, label: "sandbox tools.allow" },
        { policy: subagentPolicy, label: "subagent tools.allow" },
    ].map((step) => ({ ...step, suppressUnavailableCoreToolWarning: true }));
    return (0, tool_policy_pipeline_js_1.applyToolPolicyPipeline)({
        tools: ownerFiltered,
        toolMeta: (tool) => (0, tools_js_1.getPluginToolMeta)(tool),
        warn: params.warn,
        steps: pipelineSteps,
    });
}
