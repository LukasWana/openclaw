"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_GATEWAY_WINDOWS_TASK_NAMES = exports.LEGACY_GATEWAY_SYSTEMD_SERVICE_NAMES = exports.LEGACY_GATEWAY_LAUNCH_AGENT_LABELS = exports.NODE_WINDOWS_TASK_SCRIPT_NAME = exports.NODE_SERVICE_KIND = exports.NODE_SERVICE_MARKER = exports.NODE_WINDOWS_TASK_NAME = exports.NODE_SYSTEMD_SERVICE_NAME = exports.NODE_LAUNCH_AGENT_LABEL = exports.GATEWAY_SERVICE_KIND = exports.GATEWAY_SERVICE_MARKER = exports.GATEWAY_WINDOWS_TASK_NAME = exports.GATEWAY_SYSTEMD_SERVICE_NAME = exports.GATEWAY_LAUNCH_AGENT_LABEL = void 0;
exports.normalizeGatewayProfile = normalizeGatewayProfile;
exports.resolveGatewayProfileSuffix = resolveGatewayProfileSuffix;
exports.resolveGatewayLaunchAgentLabel = resolveGatewayLaunchAgentLabel;
exports.resolveLegacyGatewayLaunchAgentLabels = resolveLegacyGatewayLaunchAgentLabels;
exports.resolveGatewaySystemdServiceName = resolveGatewaySystemdServiceName;
exports.resolveGatewayWindowsTaskName = resolveGatewayWindowsTaskName;
exports.formatGatewayServiceDescription = formatGatewayServiceDescription;
exports.resolveGatewayServiceDescription = resolveGatewayServiceDescription;
exports.resolveNodeLaunchAgentLabel = resolveNodeLaunchAgentLabel;
exports.resolveNodeSystemdServiceName = resolveNodeSystemdServiceName;
exports.resolveNodeWindowsTaskName = resolveNodeWindowsTaskName;
exports.formatNodeServiceDescription = formatNodeServiceDescription;
const string_coerce_js_1 = require("../shared/string-coerce.js");
// Default service labels (canonical + legacy compatibility)
exports.GATEWAY_LAUNCH_AGENT_LABEL = "ai.openclaw.gateway";
exports.GATEWAY_SYSTEMD_SERVICE_NAME = "openclaw-gateway";
exports.GATEWAY_WINDOWS_TASK_NAME = "OpenClaw Gateway";
exports.GATEWAY_SERVICE_MARKER = "openclaw";
exports.GATEWAY_SERVICE_KIND = "gateway";
exports.NODE_LAUNCH_AGENT_LABEL = "ai.openclaw.node";
exports.NODE_SYSTEMD_SERVICE_NAME = "openclaw-node";
exports.NODE_WINDOWS_TASK_NAME = "OpenClaw Node";
exports.NODE_SERVICE_MARKER = "openclaw";
exports.NODE_SERVICE_KIND = "node";
exports.NODE_WINDOWS_TASK_SCRIPT_NAME = "node.cmd";
exports.LEGACY_GATEWAY_LAUNCH_AGENT_LABELS = [];
exports.LEGACY_GATEWAY_SYSTEMD_SERVICE_NAMES = ["clawdbot-gateway"];
exports.LEGACY_GATEWAY_WINDOWS_TASK_NAMES = [];
function normalizeGatewayProfile(profile) {
    const trimmed = profile?.trim();
    if (!trimmed || (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed) === "default") {
        return null;
    }
    return trimmed;
}
function resolveGatewayProfileSuffix(profile) {
    const normalized = normalizeGatewayProfile(profile);
    return normalized ? `-${normalized}` : "";
}
function resolveGatewayLaunchAgentLabel(profile) {
    const normalized = normalizeGatewayProfile(profile);
    if (!normalized) {
        return exports.GATEWAY_LAUNCH_AGENT_LABEL;
    }
    return `ai.openclaw.${normalized}`;
}
function resolveLegacyGatewayLaunchAgentLabels(profile) {
    void profile;
    return [];
}
function resolveGatewaySystemdServiceName(profile) {
    const suffix = resolveGatewayProfileSuffix(profile);
    if (!suffix) {
        return exports.GATEWAY_SYSTEMD_SERVICE_NAME;
    }
    return `openclaw-gateway${suffix}`;
}
function resolveGatewayWindowsTaskName(profile) {
    const normalized = normalizeGatewayProfile(profile);
    if (!normalized) {
        return exports.GATEWAY_WINDOWS_TASK_NAME;
    }
    return `OpenClaw Gateway (${normalized})`;
}
function formatGatewayServiceDescription(params) {
    const profile = normalizeGatewayProfile(params?.profile);
    const version = params?.version?.trim();
    const parts = [];
    if (profile) {
        parts.push(`profile: ${profile}`);
    }
    if (version) {
        parts.push(`v${version}`);
    }
    if (parts.length === 0) {
        return "OpenClaw Gateway";
    }
    return `OpenClaw Gateway (${parts.join(", ")})`;
}
function resolveGatewayServiceDescription(params) {
    return (params.description ??
        formatGatewayServiceDescription({
            profile: params.env.OPENCLAW_PROFILE,
            version: params.environment?.OPENCLAW_SERVICE_VERSION ?? params.env.OPENCLAW_SERVICE_VERSION,
        }));
}
function resolveNodeLaunchAgentLabel() {
    return exports.NODE_LAUNCH_AGENT_LABEL;
}
function resolveNodeSystemdServiceName() {
    return exports.NODE_SYSTEMD_SERVICE_NAME;
}
function resolveNodeWindowsTaskName() {
    return exports.NODE_WINDOWS_TASK_NAME;
}
function formatNodeServiceDescription(params) {
    const version = params?.version?.trim();
    if (!version) {
        return "OpenClaw Node Host";
    }
    return `OpenClaw Node Host (v${version})`;
}
