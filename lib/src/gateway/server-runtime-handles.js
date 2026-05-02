"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createGatewayServerMutableState = createGatewayServerMutableState;
function createGatewayServerMutableState() {
    const noopInterval = () => {
        const timer = setInterval(() => { }, 1 << 30);
        timer.unref?.();
        return timer;
    };
    return {
        bonjourStop: null,
        tickInterval: noopInterval(),
        healthInterval: noopInterval(),
        dedupeCleanup: noopInterval(),
        mediaCleanup: null,
        heartbeatRunner: {
            stop: () => { },
            updateConfig: (_cfg) => { },
        },
        stopGatewayUpdateCheck: () => { },
        tailscaleCleanup: null,
        skillsRefreshTimer: null,
        skillsRefreshDelayMs: 30000,
        skillsChangeUnsub: () => { },
        channelHealthMonitor: null,
        stopModelPricingRefresh: () => { },
        mcpServer: undefined,
        configReloader: { stop: async () => { } },
        agentUnsub: null,
        heartbeatUnsub: null,
        transcriptUnsub: null,
        lifecycleUnsub: null,
    };
}
