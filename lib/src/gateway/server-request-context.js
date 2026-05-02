"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createGatewayRequestContext = createGatewayRequestContext;
const server_shared_auth_generation_js_1 = require("./server-shared-auth-generation.js");
function createGatewayRequestContext(params) {
    return {
        deps: params.deps,
        // Keep cron reads live so config hot reload can swap cron/store state without rebuilding
        // every handler closure that already holds this request context.
        get cron() {
            return params.runtimeState.cronState.cron;
        },
        get cronStorePath() {
            return params.runtimeState.cronState.storePath;
        },
        execApprovalManager: params.execApprovalManager,
        pluginApprovalManager: params.pluginApprovalManager,
        loadGatewayModelCatalog: params.loadGatewayModelCatalog,
        getHealthCache: params.getHealthCache,
        refreshHealthSnapshot: params.refreshHealthSnapshot,
        logHealth: params.logHealth,
        logGateway: params.logGateway,
        incrementPresenceVersion: params.incrementPresenceVersion,
        getHealthVersion: params.getHealthVersion,
        broadcast: params.broadcast,
        broadcastToConnIds: params.broadcastToConnIds,
        nodeSendToSession: params.nodeSendToSession,
        nodeSendToAllSubscribed: params.nodeSendToAllSubscribed,
        nodeSubscribe: params.nodeSubscribe,
        nodeUnsubscribe: params.nodeUnsubscribe,
        nodeUnsubscribeAll: params.nodeUnsubscribeAll,
        hasConnectedMobileNode: params.hasConnectedMobileNode,
        hasExecApprovalClients: (excludeConnId) => {
            for (const gatewayClient of params.clients) {
                if (excludeConnId && gatewayClient.connId === excludeConnId) {
                    continue;
                }
                const scopes = Array.isArray(gatewayClient.connect.scopes)
                    ? gatewayClient.connect.scopes
                    : [];
                if (scopes.includes("operator.admin") || scopes.includes("operator.approvals")) {
                    return true;
                }
            }
            return false;
        },
        disconnectClientsForDevice: (deviceId, opts) => {
            for (const gatewayClient of params.clients) {
                if (gatewayClient.connect.device?.id !== deviceId) {
                    continue;
                }
                if (opts?.role && gatewayClient.connect.role !== opts.role) {
                    continue;
                }
                try {
                    gatewayClient.socket.close(4001, "device removed");
                }
                catch {
                    /* ignore */
                }
            }
        },
        disconnectClientsUsingSharedGatewayAuth: () => {
            (0, server_shared_auth_generation_js_1.disconnectAllSharedGatewayAuthClients)(params.clients);
        },
        enforceSharedGatewayAuthGenerationForConfigWrite: params.enforceSharedGatewayAuthGenerationForConfigWrite,
        nodeRegistry: params.nodeRegistry,
        agentRunSeq: params.agentRunSeq,
        chatAbortControllers: params.chatAbortControllers,
        chatAbortedRuns: params.chatAbortedRuns,
        chatRunBuffers: params.chatRunBuffers,
        chatDeltaSentAt: params.chatDeltaSentAt,
        chatDeltaLastBroadcastLen: params.chatDeltaLastBroadcastLen,
        addChatRun: params.addChatRun,
        removeChatRun: params.removeChatRun,
        subscribeSessionEvents: params.subscribeSessionEvents,
        unsubscribeSessionEvents: params.unsubscribeSessionEvents,
        subscribeSessionMessageEvents: params.subscribeSessionMessageEvents,
        unsubscribeSessionMessageEvents: params.unsubscribeSessionMessageEvents,
        unsubscribeAllSessionEvents: params.unsubscribeAllSessionEvents,
        getSessionEventSubscriberConnIds: params.getSessionEventSubscriberConnIds,
        registerToolEventRecipient: params.registerToolEventRecipient,
        dedupe: params.dedupe,
        wizardSessions: params.wizardSessions,
        findRunningWizard: params.findRunningWizard,
        purgeWizardSession: params.purgeWizardSession,
        getRuntimeSnapshot: params.getRuntimeSnapshot,
        startChannel: params.startChannel,
        stopChannel: params.stopChannel,
        markChannelLoggedOut: params.markChannelLoggedOut,
        wizardRunner: params.wizardRunner,
        broadcastVoiceWakeChanged: params.broadcastVoiceWakeChanged,
        unavailableGatewayMethods: params.unavailableGatewayMethods,
    };
}
