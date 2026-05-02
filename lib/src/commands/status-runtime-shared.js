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
exports.resolveStatusSecurityAudit = resolveStatusSecurityAudit;
exports.resolveStatusUsageSummary = resolveStatusUsageSummary;
exports.loadStatusProviderUsageModule = loadStatusProviderUsageModule;
exports.resolveStatusGatewayHealth = resolveStatusGatewayHealth;
exports.resolveStatusGatewayHealthSafe = resolveStatusGatewayHealthSafe;
exports.resolveStatusLastHeartbeat = resolveStatusLastHeartbeat;
exports.resolveStatusServiceSummaries = resolveStatusServiceSummaries;
exports.resolveStatusRuntimeDetails = resolveStatusRuntimeDetails;
exports.resolveStatusRuntimeSnapshot = resolveStatusRuntimeSnapshot;
const status_daemon_js_1 = require("./status.daemon.js");
let providerUsagePromise;
let securityAuditModulePromise;
let gatewayCallModulePromise;
function loadProviderUsage() {
    providerUsagePromise ?? (providerUsagePromise = Promise.resolve().then(() => __importStar(require("../infra/provider-usage.js"))));
    return providerUsagePromise;
}
function loadSecurityAuditModule() {
    securityAuditModulePromise ?? (securityAuditModulePromise = Promise.resolve().then(() => __importStar(require("../security/audit.runtime.js"))));
    return securityAuditModulePromise;
}
function loadGatewayCallModule() {
    gatewayCallModulePromise ?? (gatewayCallModulePromise = Promise.resolve().then(() => __importStar(require("../gateway/call.js"))));
    return gatewayCallModulePromise;
}
async function resolveStatusSecurityAudit(params) {
    const { runSecurityAudit } = await loadSecurityAuditModule();
    return await runSecurityAudit({
        config: params.config,
        sourceConfig: params.sourceConfig,
        deep: false,
        includeFilesystem: true,
        includeChannelSecurity: true,
    });
}
async function resolveStatusUsageSummary(timeoutMs) {
    const { loadProviderUsageSummary } = await loadProviderUsage();
    return await loadProviderUsageSummary({ timeoutMs });
}
async function loadStatusProviderUsageModule() {
    return await loadProviderUsage();
}
async function resolveStatusGatewayHealth(params) {
    const { callGateway } = await loadGatewayCallModule();
    return await callGateway({
        method: "health",
        params: { probe: true },
        timeoutMs: params.timeoutMs,
        config: params.config,
    });
}
async function resolveStatusGatewayHealthSafe(params) {
    if (!params.gatewayReachable) {
        return { error: params.gatewayProbeError ?? "gateway unreachable" };
    }
    const { callGateway } = await loadGatewayCallModule();
    return await callGateway({
        method: "health",
        params: { probe: true },
        timeoutMs: params.timeoutMs,
        config: params.config,
        ...params.callOverrides,
    }).catch((err) => ({ error: String(err) }));
}
async function resolveStatusLastHeartbeat(params) {
    if (!params.gatewayReachable) {
        return null;
    }
    const { callGateway } = await loadGatewayCallModule();
    return await callGateway({
        method: "last-heartbeat",
        params: {},
        timeoutMs: params.timeoutMs,
        config: params.config,
    }).catch(() => null);
}
async function resolveStatusServiceSummaries() {
    return await Promise.all([(0, status_daemon_js_1.getDaemonStatusSummary)(), (0, status_daemon_js_1.getNodeDaemonStatusSummary)()]);
}
async function resolveStatusRuntimeDetails(params) {
    const resolveUsageSummary = params.resolveUsage ?? resolveStatusUsageSummary;
    const resolveGatewayHealthSummary = params.resolveHealth ?? resolveStatusGatewayHealth;
    const usage = params.usage ? await resolveUsageSummary(params.timeoutMs) : undefined;
    const health = params.deep
        ? params.suppressHealthErrors
            ? await resolveGatewayHealthSummary({
                config: params.config,
                timeoutMs: params.timeoutMs,
            }).catch(() => undefined)
            : await resolveGatewayHealthSummary({
                config: params.config,
                timeoutMs: params.timeoutMs,
            })
        : undefined;
    const lastHeartbeat = params.deep
        ? await resolveStatusLastHeartbeat({
            config: params.config,
            timeoutMs: params.timeoutMs,
            gatewayReachable: params.gatewayReachable,
        })
        : null;
    const [gatewayService, nodeService] = await resolveStatusServiceSummaries();
    const result = {
        usage,
        health,
        lastHeartbeat,
        gatewayService,
        nodeService,
    };
    return result;
}
async function resolveStatusRuntimeSnapshot(params) {
    const securityAudit = params.includeSecurityAudit
        ? await (params.resolveSecurityAudit ?? resolveStatusSecurityAudit)({
            config: params.config,
            sourceConfig: params.sourceConfig,
        })
        : undefined;
    const runtimeDetails = await resolveStatusRuntimeDetails({
        config: params.config,
        timeoutMs: params.timeoutMs,
        usage: params.usage,
        deep: params.deep,
        gatewayReachable: params.gatewayReachable,
        suppressHealthErrors: params.suppressHealthErrors,
        resolveUsage: params.resolveUsage,
        resolveHealth: params.resolveHealth,
    });
    return {
        securityAudit,
        ...runtimeDetails,
    };
}
