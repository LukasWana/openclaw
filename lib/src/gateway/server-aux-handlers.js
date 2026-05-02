"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createGatewayAuxHandlers = createGatewayAuxHandlers;
const exec_approval_forwarder_js_1 = require("../infra/exec-approval-forwarder.js");
const runtime_command_secrets_js_1 = require("../secrets/runtime-command-secrets.js");
const runtime_js_1 = require("../secrets/runtime.js");
const exec_approval_ios_push_js_1 = require("./exec-approval-ios-push.js");
const exec_approval_manager_js_1 = require("./exec-approval-manager.js");
const exec_approval_js_1 = require("./server-methods/exec-approval.js");
const plugin_approval_js_1 = require("./server-methods/plugin-approval.js");
const secrets_js_1 = require("./server-methods/secrets.js");
const server_shared_auth_generation_js_1 = require("./server-shared-auth-generation.js");
function createGatewayAuxHandlers(params) {
    const execApprovalManager = new exec_approval_manager_js_1.ExecApprovalManager();
    const execApprovalForwarder = (0, exec_approval_forwarder_js_1.createExecApprovalForwarder)();
    const execApprovalIosPushDelivery = (0, exec_approval_ios_push_js_1.createExecApprovalIosPushDelivery)({ log: params.log });
    const execApprovalHandlers = (0, exec_approval_js_1.createExecApprovalHandlers)(execApprovalManager, {
        forwarder: execApprovalForwarder,
        iosPushDelivery: execApprovalIosPushDelivery,
    });
    const pluginApprovalManager = new exec_approval_manager_js_1.ExecApprovalManager();
    const pluginApprovalHandlers = (0, plugin_approval_js_1.createPluginApprovalHandlers)(pluginApprovalManager, {
        forwarder: execApprovalForwarder,
    });
    const secretsHandlers = (0, secrets_js_1.createSecretsHandlers)({
        reloadSecrets: async () => {
            const active = (0, runtime_js_1.getActiveSecretsRuntimeSnapshot)();
            if (!active) {
                throw new Error("Secrets runtime snapshot is not active.");
            }
            const previousSharedGatewaySessionGeneration = params.sharedGatewaySessionGenerationState.current;
            const prepared = await params.activateRuntimeSecrets(active.sourceConfig, {
                reason: "reload",
                activate: true,
            });
            const nextSharedGatewaySessionGeneration = params.resolveSharedGatewaySessionGenerationForConfig(prepared.config);
            (0, server_shared_auth_generation_js_1.setCurrentSharedGatewaySessionGeneration)(params.sharedGatewaySessionGenerationState, nextSharedGatewaySessionGeneration);
            if (previousSharedGatewaySessionGeneration !== nextSharedGatewaySessionGeneration) {
                (0, server_shared_auth_generation_js_1.disconnectStaleSharedGatewayAuthClients)({
                    clients: params.clients,
                    expectedGeneration: nextSharedGatewaySessionGeneration,
                });
            }
            return { warningCount: prepared.warnings.length };
        },
        resolveSecrets: async ({ commandName, targetIds }) => {
            const { assignments, diagnostics, inactiveRefPaths } = (0, runtime_command_secrets_js_1.resolveCommandSecretsFromActiveRuntimeSnapshot)({
                commandName,
                targetIds: new Set(targetIds),
            });
            if (assignments.length === 0) {
                return { assignments: [], diagnostics, inactiveRefPaths };
            }
            return { assignments, diagnostics, inactiveRefPaths };
        },
    });
    return {
        execApprovalManager,
        pluginApprovalManager,
        extraHandlers: {
            ...execApprovalHandlers,
            ...pluginApprovalHandlers,
            ...secretsHandlers,
        },
    };
}
