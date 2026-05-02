"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveStatusUpdateChannelInfo = void 0;
exports.buildStatusJsonPayload = buildStatusJsonPayload;
const format_js_1 = require("./status-all/format.js");
const status_overview_surface_ts_1 = require("./status-overview-surface.ts");
var format_js_2 = require("./status-all/format.js");
Object.defineProperty(exports, "resolveStatusUpdateChannelInfo", { enumerable: true, get: function () { return format_js_2.resolveStatusUpdateChannelInfo; } });
function buildStatusJsonPayload(params) {
    const channelInfo = (0, format_js_1.resolveStatusUpdateChannelInfo)({
        updateConfigChannel: params.surface.cfg.update?.channel ?? undefined,
        update: params.surface.update,
    });
    return {
        ...params.summary,
        os: params.osSummary,
        update: params.surface.update,
        updateChannel: channelInfo.channel,
        updateChannelSource: channelInfo.source,
        memory: params.memory,
        memoryPlugin: params.memoryPlugin,
        gateway: (0, status_overview_surface_ts_1.buildStatusGatewayJsonPayloadFromSurface)({ surface: params.surface }),
        gatewayService: params.surface.gatewayService,
        nodeService: params.surface.nodeService,
        agents: params.agents,
        secretDiagnostics: params.secretDiagnostics,
        ...(params.securityAudit ? { securityAudit: params.securityAudit } : {}),
        ...(params.pluginCompatibility
            ? {
                pluginCompatibility: {
                    count: params.pluginCompatibility.length,
                    warnings: params.pluginCompatibility,
                },
            }
            : {}),
        ...(params.health || params.usage || params.lastHeartbeat
            ? {
                health: params.health,
                usage: params.usage,
                lastHeartbeat: params.lastHeartbeat,
            }
            : {}),
    };
}
