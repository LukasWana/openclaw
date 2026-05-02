"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startGatewayEarlyRuntime = startGatewayEarlyRuntime;
const refresh_js_1 = require("../agents/skills/refresh.js");
const machine_name_js_1 = require("../infra/machine-name.js");
const skills_remote_js_1 = require("../infra/skills-remote.js");
const task_registry_maintenance_js_1 = require("../tasks/task-registry.maintenance.js");
const server_discovery_runtime_js_1 = require("./server-discovery-runtime.js");
const server_maintenance_js_1 = require("./server-maintenance.js");
async function startGatewayEarlyRuntime(params) {
    let bonjourStop = null;
    if (!params.minimalTestGateway) {
        const machineDisplayName = await (0, machine_name_js_1.getMachineDisplayName)();
        const discovery = await (0, server_discovery_runtime_js_1.startGatewayDiscovery)({
            machineDisplayName,
            port: params.port,
            gatewayTls: params.gatewayTls.enabled
                ? { enabled: true, fingerprintSha256: params.gatewayTls.fingerprintSha256 }
                : undefined,
            wideAreaDiscoveryEnabled: params.cfgAtStart.discovery?.wideArea?.enabled === true,
            wideAreaDiscoveryDomain: params.cfgAtStart.discovery?.wideArea?.domain,
            tailscaleMode: params.tailscaleMode,
            mdnsMode: params.cfgAtStart.discovery?.mdns?.mode,
            logDiscovery: params.logDiscovery,
        });
        bonjourStop = discovery.bonjourStop;
    }
    if (!params.minimalTestGateway) {
        (0, skills_remote_js_1.setSkillsRemoteRegistry)(params.nodeRegistry);
        void (0, skills_remote_js_1.primeRemoteSkillsCache)();
        (0, task_registry_maintenance_js_1.startTaskRegistryMaintenance)();
    }
    const skillsChangeUnsub = params.minimalTestGateway
        ? () => { }
        : (0, refresh_js_1.registerSkillsChangeListener)((event) => {
            if (event.reason === "remote-node") {
                return;
            }
            const existingTimer = params.getSkillsRefreshTimer();
            if (existingTimer) {
                clearTimeout(existingTimer);
            }
            const nextTimer = setTimeout(() => {
                params.setSkillsRefreshTimer(null);
                void (0, skills_remote_js_1.refreshRemoteBinsForConnectedNodes)(params.loadConfig());
            }, params.skillsRefreshDelayMs);
            params.setSkillsRefreshTimer(nextTimer);
        });
    const maintenance = params.minimalTestGateway
        ? null
        : (0, server_maintenance_js_1.startGatewayMaintenanceTimers)({
            broadcast: params.broadcast,
            nodeSendToAllSubscribed: params.nodeSendToAllSubscribed,
            getPresenceVersion: params.getPresenceVersion,
            getHealthVersion: params.getHealthVersion,
            refreshGatewayHealthSnapshot: params.refreshGatewayHealthSnapshot,
            logHealth: params.logHealth,
            dedupe: params.dedupe,
            chatAbortControllers: params.chatAbortControllers,
            chatRunState: params.chatRunState,
            chatRunBuffers: params.chatRunBuffers,
            chatDeltaSentAt: params.chatDeltaSentAt,
            chatDeltaLastBroadcastLen: params.chatDeltaLastBroadcastLen,
            removeChatRun: params.removeChatRun,
            agentRunSeq: params.agentRunSeq,
            nodeSendToSession: params.nodeSendToSession,
            ...(typeof params.mediaCleanupTtlMs === "number"
                ? { mediaCleanupTtlMs: params.mediaCleanupTtlMs }
                : {}),
        });
    return {
        bonjourStop,
        skillsChangeUnsub,
        maintenance,
    };
}
