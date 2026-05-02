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
exports.pickGatewaySelfPresence = void 0;
exports.hasExplicitMemorySearchConfig = hasExplicitMemorySearchConfig;
exports.resolveMemoryPluginStatus = resolveMemoryPluginStatus;
exports.resolveGatewayProbeSnapshot = resolveGatewayProbeSnapshot;
exports.buildTailscaleHttpsUrl = buildTailscaleHttpsUrl;
exports.resolveSharedMemoryStatusSnapshot = resolveSharedMemoryStatusSnapshot;
const node_fs_1 = require("node:fs");
const connection_details_js_1 = require("../gateway/connection-details.js");
const control_ui_shared_js_1 = require("../gateway/control-ui-shared.js");
const probe_target_js_1 = require("../gateway/probe-target.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const gateway_presence_js_1 = require("./gateway-presence.js");
var gateway_presence_js_2 = require("./gateway-presence.js");
Object.defineProperty(exports, "pickGatewaySelfPresence", { enumerable: true, get: function () { return gateway_presence_js_2.pickGatewaySelfPresence; } });
let gatewayProbeModulePromise;
let probeGatewayModulePromise;
function loadGatewayProbeModule() {
    gatewayProbeModulePromise ?? (gatewayProbeModulePromise = Promise.resolve().then(() => __importStar(require("./status.gateway-probe.js"))));
    return gatewayProbeModulePromise;
}
function loadProbeGatewayModule() {
    probeGatewayModulePromise ?? (probeGatewayModulePromise = Promise.resolve().then(() => __importStar(require("../gateway/probe.js"))));
    return probeGatewayModulePromise;
}
function hasExplicitMemorySearchConfig(cfg, agentId) {
    if (cfg.agents?.defaults &&
        Object.prototype.hasOwnProperty.call(cfg.agents.defaults, "memorySearch")) {
        return true;
    }
    const agents = Array.isArray(cfg.agents?.list) ? cfg.agents.list : [];
    return agents.some((agent) => agent?.id === agentId && Object.prototype.hasOwnProperty.call(agent, "memorySearch"));
}
function resolveMemoryPluginStatus(cfg) {
    const pluginsEnabled = cfg.plugins?.enabled !== false;
    if (!pluginsEnabled) {
        return { enabled: false, slot: null, reason: "plugins disabled" };
    }
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(cfg.plugins?.slots?.memory) ?? "";
    if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw) === "none") {
        return { enabled: false, slot: null, reason: 'plugins.slots.memory="none"' };
    }
    return { enabled: true, slot: raw || "memory-core" };
}
async function resolveGatewayProbeSnapshot(params) {
    const gatewayConnection = (0, connection_details_js_1.buildGatewayConnectionDetailsWithResolvers)({ config: params.cfg });
    const { gatewayMode, remoteUrlMissing } = (0, probe_target_js_1.resolveGatewayProbeTarget)(params.cfg);
    const shouldResolveAuth = params.opts.skipProbe !== true &&
        (!remoteUrlMissing || params.opts.resolveAuthWhenRemoteUrlMissing === true);
    const shouldProbe = params.opts.skipProbe !== true &&
        (!remoteUrlMissing || params.opts.probeWhenRemoteUrlMissing === true);
    const gatewayProbeAuthResolution = shouldResolveAuth
        ? await loadGatewayProbeModule().then(({ resolveGatewayProbeAuthResolution }) => resolveGatewayProbeAuthResolution(params.cfg))
        : { auth: {}, warning: undefined };
    let gatewayProbeAuthWarning = gatewayProbeAuthResolution.warning;
    const gatewayProbe = shouldProbe
        ? await loadProbeGatewayModule()
            .then(({ probeGateway }) => probeGateway({
            url: gatewayConnection.url,
            auth: gatewayProbeAuthResolution.auth,
            timeoutMs: Math.min(params.opts.all ? 5000 : 2500, params.opts.timeoutMs ?? 10000),
            detailLevel: params.opts.detailLevel ?? "presence",
        }))
            .catch(() => null)
        : null;
    if ((params.opts.mergeAuthWarningIntoProbeError ?? true) &&
        gatewayProbeAuthWarning &&
        gatewayProbe?.ok === false) {
        gatewayProbe.error = gatewayProbe.error
            ? `${gatewayProbe.error}; ${gatewayProbeAuthWarning}`
            : gatewayProbeAuthWarning;
        gatewayProbeAuthWarning = undefined;
    }
    const gatewayReachable = gatewayProbe?.ok === true;
    const gatewaySelf = gatewayProbe?.presence
        ? (0, gateway_presence_js_1.pickGatewaySelfPresence)(gatewayProbe.presence)
        : null;
    return {
        gatewayConnection,
        remoteUrlMissing,
        gatewayMode,
        gatewayProbeAuth: gatewayProbeAuthResolution.auth,
        gatewayProbeAuthWarning,
        gatewayProbe,
        gatewayReachable,
        gatewaySelf,
        ...(remoteUrlMissing
            ? {
                gatewayCallOverrides: {
                    url: gatewayConnection.url,
                    token: gatewayProbeAuthResolution.auth.token,
                    password: gatewayProbeAuthResolution.auth.password,
                },
            }
            : {}),
    };
}
function buildTailscaleHttpsUrl(params) {
    return params.tailscaleMode !== "off" && params.tailscaleDns
        ? `https://${params.tailscaleDns}${(0, control_ui_shared_js_1.normalizeControlUiBasePath)(params.controlUiBasePath)}`
        : null;
}
async function resolveSharedMemoryStatusSnapshot(params) {
    const { cfg, agentStatus, memoryPlugin } = params;
    if (!memoryPlugin.enabled || !memoryPlugin.slot) {
        return null;
    }
    const agentId = agentStatus.defaultId ?? "main";
    const defaultStorePath = params.requireDefaultStore?.(agentId);
    if (defaultStorePath &&
        !hasExplicitMemorySearchConfig(cfg, agentId) &&
        !(0, node_fs_1.existsSync)(defaultStorePath)) {
        return null;
    }
    const resolvedMemory = params.resolveMemoryConfig(cfg, agentId);
    if (!resolvedMemory) {
        return null;
    }
    const shouldInspectStore = hasExplicitMemorySearchConfig(cfg, agentId) || (0, node_fs_1.existsSync)(resolvedMemory.store.path);
    if (!shouldInspectStore) {
        return null;
    }
    const { manager } = await params.getMemorySearchManager({ cfg, agentId, purpose: "status" });
    if (!manager) {
        return null;
    }
    try {
        await manager.probeVectorAvailability();
    }
    catch { }
    const status = manager.status();
    await manager.close?.().catch(() => { });
    return { agentId, ...status };
}
