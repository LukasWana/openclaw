"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.startGatewayChannelHealthMonitor = startGatewayChannelHealthMonitor;
exports.startGatewayCronWithLogging = startGatewayCronWithLogging;
exports.startGatewayRuntimeServices = startGatewayRuntimeServices;
exports.activateGatewayScheduledServices = activateGatewayScheduledServices;
const heartbeat_runner_js_1 = require("../infra/heartbeat-runner.js");
const channel_health_monitor_js_1 = require("./channel-health-monitor.js");
const model_pricing_cache_js_1 = require("./model-pricing-cache.js");
function createNoopHeartbeatRunner() {
    return {
        stop: () => { },
        updateConfig: (_cfg) => { },
    };
}
function startGatewayChannelHealthMonitor(params) {
    const healthCheckMinutes = params.cfg.gateway?.channelHealthCheckMinutes;
    if (healthCheckMinutes === 0) {
        return null;
    }
    const staleEventThresholdMinutes = params.cfg.gateway?.channelStaleEventThresholdMinutes;
    const maxRestartsPerHour = params.cfg.gateway?.channelMaxRestartsPerHour;
    return (0, channel_health_monitor_js_1.startChannelHealthMonitor)({
        channelManager: params.channelManager,
        checkIntervalMs: (healthCheckMinutes ?? 5) * 60000,
        ...(staleEventThresholdMinutes != null && {
            staleEventThresholdMs: staleEventThresholdMinutes * 60000,
        }),
        ...(maxRestartsPerHour != null && { maxRestartsPerHour }),
    });
}
function startGatewayCronWithLogging(params) {
    void params.cron.start().catch((err) => params.logCron.error(`failed to start: ${String(err)}`));
}
function recoverPendingOutboundDeliveries(params) {
    void (async () => {
        const { recoverPendingDeliveries } = await Promise.resolve().then(() => __importStar(require("../infra/outbound/delivery-queue.js")));
        const { deliverOutboundPayloads } = await Promise.resolve().then(() => __importStar(require("../infra/outbound/deliver.js")));
        const logRecovery = params.log.child("delivery-recovery");
        await recoverPendingDeliveries({
            deliver: deliverOutboundPayloads,
            log: logRecovery,
            cfg: params.cfg,
        });
    })().catch((err) => params.log.error(`Delivery recovery failed: ${String(err)}`));
}
function startGatewayRuntimeServices(params) {
    // Keep scheduled work inert until post-attach sidecars finish.
    const channelHealthMonitor = startGatewayChannelHealthMonitor({
        cfg: params.cfgAtStart,
        channelManager: params.channelManager,
    });
    return {
        heartbeatRunner: createNoopHeartbeatRunner(),
        channelHealthMonitor,
        stopModelPricingRefresh: !params.minimalTestGateway && process.env.VITEST !== "1"
            ? (0, model_pricing_cache_js_1.startGatewayModelPricingRefresh)({ config: params.cfgAtStart })
            : () => { },
    };
}
/**
 * Activate cron scheduler, heartbeat runner, and pending delivery recovery
 * after gateway sidecars are fully started and chat.history is available.
 */
function activateGatewayScheduledServices(params) {
    if (params.minimalTestGateway) {
        return { heartbeatRunner: createNoopHeartbeatRunner() };
    }
    const heartbeatRunner = (0, heartbeat_runner_js_1.startHeartbeatRunner)({ cfg: params.cfgAtStart });
    startGatewayCronWithLogging({
        cron: params.cron,
        logCron: params.logCron,
    });
    recoverPendingOutboundDeliveries({
        cfg: params.cfgAtStart,
        log: params.log,
    });
    return { heartbeatRunner };
}
