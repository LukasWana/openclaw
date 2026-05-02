"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveStatusJsonOutput = resolveStatusJsonOutput;
const status_json_payload_ts_1 = require("./status-json-payload.ts");
const status_overview_surface_ts_1 = require("./status-overview-surface.ts");
const status_runtime_shared_ts_1 = require("./status-runtime-shared.ts");
async function resolveStatusJsonOutput(params) {
    const { scan, opts } = params;
    const { securityAudit, usage, health, lastHeartbeat, gatewayService, nodeService } = await (0, status_runtime_shared_ts_1.resolveStatusRuntimeSnapshot)({
        config: scan.cfg,
        sourceConfig: scan.sourceConfig,
        timeoutMs: opts.timeoutMs,
        usage: opts.usage,
        deep: opts.deep,
        gatewayReachable: scan.gatewayReachable,
        includeSecurityAudit: params.includeSecurityAudit,
        suppressHealthErrors: params.suppressHealthErrors,
    });
    return (0, status_json_payload_ts_1.buildStatusJsonPayload)({
        summary: scan.summary,
        surface: (0, status_overview_surface_ts_1.buildStatusOverviewSurfaceFromScan)({
            scan: scan,
            gatewayService,
            nodeService,
        }),
        osSummary: scan.osSummary,
        memory: scan.memory,
        memoryPlugin: scan.memoryPlugin,
        agents: scan.agentStatus,
        secretDiagnostics: scan.secretDiagnostics,
        securityAudit,
        health,
        usage,
        lastHeartbeat,
        pluginCompatibility: params.includePluginCompatibility ? scan.pluginCompatibility : undefined,
    });
}
