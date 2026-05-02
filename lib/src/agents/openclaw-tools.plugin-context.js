"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOpenClawPluginToolInputs = resolveOpenClawPluginToolInputs;
const delivery_context_js_1 = require("../utils/delivery-context.js");
const agent_scope_js_1 = require("./agent-scope.js");
const workspace_dir_js_1 = require("./workspace-dir.js");
function resolveOpenClawPluginToolInputs(params) {
    const { options, resolvedConfig, runtimeConfig } = params;
    const sessionAgentId = (0, agent_scope_js_1.resolveSessionAgentId)({
        sessionKey: options?.agentSessionKey,
        config: resolvedConfig,
    });
    const inferredWorkspaceDir = options?.workspaceDir || !resolvedConfig
        ? undefined
        : (0, agent_scope_js_1.resolveAgentWorkspaceDir)(resolvedConfig, sessionAgentId);
    const workspaceDir = (0, workspace_dir_js_1.resolveWorkspaceRoot)(options?.workspaceDir ?? inferredWorkspaceDir);
    const deliveryContext = (0, delivery_context_js_1.normalizeDeliveryContext)({
        channel: options?.agentChannel,
        to: options?.agentTo,
        accountId: options?.agentAccountId,
        threadId: options?.agentThreadId,
    });
    return {
        context: {
            config: options?.config,
            runtimeConfig,
            fsPolicy: options?.fsPolicy,
            workspaceDir,
            agentDir: options?.agentDir,
            agentId: sessionAgentId,
            sessionKey: options?.agentSessionKey,
            sessionId: options?.sessionId,
            browser: {
                sandboxBridgeUrl: options?.sandboxBrowserBridgeUrl,
                allowHostControl: options?.allowHostBrowserControl,
            },
            messageChannel: options?.agentChannel,
            agentAccountId: options?.agentAccountId,
            deliveryContext,
            requesterSenderId: options?.requesterSenderId ?? undefined,
            senderIsOwner: options?.senderIsOwner ?? undefined,
            sandboxed: options?.sandboxed,
        },
        allowGatewaySubagentBinding: options?.allowGatewaySubagentBinding,
    };
}
