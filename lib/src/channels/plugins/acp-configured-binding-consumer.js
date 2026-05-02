"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.acpConfiguredBindingConsumer = void 0;
const persistent_bindings_types_js_1 = require("../../acp/persistent-bindings.types.js");
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveAgentRuntimeAcpDefaults(params) {
    const ownerAgentId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.ownerAgentId);
    const agent = params.cfg.agents?.list?.find((entry) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.id) === ownerAgentId);
    if (!agent || agent.runtime?.type !== "acp") {
        return {};
    }
    return {
        acpAgentId: (0, persistent_bindings_types_js_1.normalizeText)(agent.runtime.acp?.agent),
        mode: (0, persistent_bindings_types_js_1.normalizeText)(agent.runtime.acp?.mode),
        cwd: (0, persistent_bindings_types_js_1.normalizeText)(agent.runtime.acp?.cwd),
        backend: (0, persistent_bindings_types_js_1.normalizeText)(agent.runtime.acp?.backend),
    };
}
function resolveConfiguredBindingWorkspaceCwd(params) {
    const explicitAgentWorkspace = (0, persistent_bindings_types_js_1.normalizeText)((0, agent_scope_js_1.resolveAgentConfig)(params.cfg, params.agentId)?.workspace);
    if (explicitAgentWorkspace) {
        return (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, params.agentId);
    }
    if (params.agentId === (0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg)) {
        const defaultWorkspace = (0, persistent_bindings_types_js_1.normalizeText)(params.cfg.agents?.defaults?.workspace);
        if (defaultWorkspace) {
            return (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, params.agentId);
        }
    }
    return undefined;
}
function buildConfiguredAcpSpec(params) {
    return {
        channel: params.channel,
        accountId: params.accountId,
        conversationId: params.conversation.conversationId,
        parentConversationId: params.conversation.parentConversationId,
        agentId: params.agentId,
        acpAgentId: params.acpAgentId,
        mode: params.mode,
        cwd: params.cwd,
        backend: params.backend,
        label: params.label,
    };
}
function buildAcpTargetFactory(params) {
    if (params.binding.type !== "acp") {
        return null;
    }
    const runtimeDefaults = resolveAgentRuntimeAcpDefaults({
        cfg: params.cfg,
        ownerAgentId: params.agentId,
    });
    const bindingOverrides = (0, persistent_bindings_types_js_1.normalizeBindingConfig)(params.binding.acp);
    const mode = (0, persistent_bindings_types_js_1.normalizeMode)(bindingOverrides.mode ?? runtimeDefaults.mode);
    const cwd = bindingOverrides.cwd ??
        runtimeDefaults.cwd ??
        resolveConfiguredBindingWorkspaceCwd({
            cfg: params.cfg,
            agentId: params.agentId,
        });
    const backend = bindingOverrides.backend ?? runtimeDefaults.backend;
    const label = bindingOverrides.label;
    const acpAgentId = (0, persistent_bindings_types_js_1.normalizeText)(runtimeDefaults.acpAgentId);
    return {
        driverId: "acp",
        materialize: ({ accountId, conversation }) => {
            const spec = buildConfiguredAcpSpec({
                channel: params.channel,
                accountId,
                conversation,
                agentId: params.agentId,
                acpAgentId,
                mode,
                cwd,
                backend,
                label,
            });
            const record = (0, persistent_bindings_types_js_1.toConfiguredAcpBindingRecord)(spec);
            return {
                record,
                statefulTarget: {
                    kind: "stateful",
                    driverId: "acp",
                    sessionKey: (0, persistent_bindings_types_js_1.buildConfiguredAcpSessionKey)(spec),
                    agentId: params.agentId,
                    ...(label ? { label } : {}),
                },
            };
        },
    };
}
exports.acpConfiguredBindingConsumer = {
    id: "acp",
    supports: (binding) => binding.type === "acp",
    buildTargetFactory: (params) => buildAcpTargetFactory({
        cfg: params.cfg,
        binding: params.binding,
        channel: params.channel,
        agentId: params.agentId,
    }),
    parseSessionKey: ({ sessionKey }) => (0, persistent_bindings_types_js_1.parseConfiguredAcpSessionKey)(sessionKey),
    matchesSessionKey: ({ sessionKey, materializedTarget }) => materializedTarget.record.targetSessionKey === sessionKey,
};
