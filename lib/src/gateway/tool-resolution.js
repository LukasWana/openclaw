"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewayScopedTools = resolveGatewayScopedTools;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const openclaw_tools_js_1 = require("../agents/openclaw-tools.js");
const pi_tools_policy_js_1 = require("../agents/pi-tools.policy.js");
const tool_policy_pipeline_js_1 = require("../agents/tool-policy-pipeline.js");
const tool_policy_js_1 = require("../agents/tool-policy.js");
const logger_js_1 = require("../logger.js");
const tools_js_1 = require("../plugins/tools.js");
const session_key_js_1 = require("../routing/session-key.js");
const dangerous_tools_js_1 = require("../security/dangerous-tools.js");
function resolveGatewayScopedTools(params) {
    const { agentId, globalPolicy, globalProviderPolicy, agentPolicy, agentProviderPolicy, profile, providerProfile, profileAlsoAllow, providerProfileAlsoAllow, } = (0, pi_tools_policy_js_1.resolveEffectiveToolPolicy)({ config: params.cfg, sessionKey: params.sessionKey });
    const profilePolicy = (0, tool_policy_js_1.resolveToolProfilePolicy)(profile);
    const providerProfilePolicy = (0, tool_policy_js_1.resolveToolProfilePolicy)(providerProfile);
    const profilePolicyWithAlsoAllow = (0, tool_policy_js_1.mergeAlsoAllowPolicy)(profilePolicy, profileAlsoAllow);
    const providerProfilePolicyWithAlsoAllow = (0, tool_policy_js_1.mergeAlsoAllowPolicy)(providerProfilePolicy, providerProfileAlsoAllow);
    const groupPolicy = (0, pi_tools_policy_js_1.resolveGroupToolPolicy)({
        config: params.cfg,
        sessionKey: params.sessionKey,
        messageProvider: params.messageProvider,
        accountId: params.accountId ?? null,
    });
    const subagentPolicy = (0, session_key_js_1.isSubagentSessionKey)(params.sessionKey)
        ? (0, pi_tools_policy_js_1.resolveSubagentToolPolicy)(params.cfg)
        : undefined;
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg));
    const allTools = (0, openclaw_tools_js_1.createOpenClawTools)({
        agentSessionKey: params.sessionKey,
        agentChannel: params.messageProvider ?? undefined,
        agentAccountId: params.accountId,
        agentTo: params.agentTo,
        agentThreadId: params.agentThreadId,
        allowGatewaySubagentBinding: params.allowGatewaySubagentBinding,
        allowMediaInvokeCommands: params.allowMediaInvokeCommands,
        disablePluginTools: params.disablePluginTools,
        senderIsOwner: params.senderIsOwner,
        config: params.cfg,
        workspaceDir,
        pluginToolAllowlist: (0, tool_policy_js_1.collectExplicitAllowlist)([
            profilePolicy,
            providerProfilePolicy,
            globalPolicy,
            globalProviderPolicy,
            agentPolicy,
            agentProviderPolicy,
            groupPolicy,
            subagentPolicy,
        ]),
    });
    const policyFiltered = (0, tool_policy_pipeline_js_1.applyToolPolicyPipeline)({
        tools: allTools,
        toolMeta: (tool) => (0, tools_js_1.getPluginToolMeta)(tool),
        warn: logger_js_1.logWarn,
        steps: [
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
            { policy: subagentPolicy, label: "subagent tools.allow" },
        ],
    });
    const surface = params.surface ?? "http";
    const gatewayToolsCfg = params.cfg.gateway?.tools;
    const defaultGatewayDeny = surface === "http"
        ? dangerous_tools_js_1.DEFAULT_GATEWAY_HTTP_TOOL_DENY.filter((name) => !gatewayToolsCfg?.allow?.includes(name))
        : [];
    const gatewayDenySet = new Set([
        ...defaultGatewayDeny,
        ...(Array.isArray(gatewayToolsCfg?.deny) ? gatewayToolsCfg.deny : []),
        ...(params.excludeToolNames ? Array.from(params.excludeToolNames) : []),
    ]);
    return {
        agentId,
        tools: policyFiltered.filter((tool) => !gatewayDenySet.has(tool.name)),
    };
}
