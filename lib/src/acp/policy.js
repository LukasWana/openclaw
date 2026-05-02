"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isAcpEnabledByPolicy = isAcpEnabledByPolicy;
exports.resolveAcpDispatchPolicyState = resolveAcpDispatchPolicyState;
exports.isAcpDispatchEnabledByPolicy = isAcpDispatchEnabledByPolicy;
exports.resolveAcpDispatchPolicyMessage = resolveAcpDispatchPolicyMessage;
exports.resolveAcpDispatchPolicyError = resolveAcpDispatchPolicyError;
exports.isAcpAgentAllowedByPolicy = isAcpAgentAllowedByPolicy;
exports.resolveAcpAgentPolicyError = resolveAcpAgentPolicyError;
const session_key_js_1 = require("../routing/session-key.js");
const errors_js_1 = require("./runtime/errors.js");
const ACP_DISABLED_MESSAGE = "ACP is disabled by policy (`acp.enabled=false`).";
const ACP_DISPATCH_DISABLED_MESSAGE = "ACP dispatch is disabled by policy (`acp.dispatch.enabled=false`).";
function isAcpEnabledByPolicy(cfg) {
    return cfg.acp?.enabled !== false;
}
function resolveAcpDispatchPolicyState(cfg) {
    if (!isAcpEnabledByPolicy(cfg)) {
        return "acp_disabled";
    }
    // ACP dispatch is enabled unless explicitly disabled.
    if (cfg.acp?.dispatch?.enabled === false) {
        return "dispatch_disabled";
    }
    return "enabled";
}
function isAcpDispatchEnabledByPolicy(cfg) {
    return resolveAcpDispatchPolicyState(cfg) === "enabled";
}
function resolveAcpDispatchPolicyMessage(cfg) {
    const state = resolveAcpDispatchPolicyState(cfg);
    if (state === "acp_disabled") {
        return ACP_DISABLED_MESSAGE;
    }
    if (state === "dispatch_disabled") {
        return ACP_DISPATCH_DISABLED_MESSAGE;
    }
    return null;
}
function resolveAcpDispatchPolicyError(cfg) {
    const message = resolveAcpDispatchPolicyMessage(cfg);
    if (!message) {
        return null;
    }
    return new errors_js_1.AcpRuntimeError("ACP_DISPATCH_DISABLED", message);
}
function isAcpAgentAllowedByPolicy(cfg, agentId) {
    const allowed = (cfg.acp?.allowedAgents ?? [])
        .map((entry) => (0, session_key_js_1.normalizeAgentId)(entry))
        .filter(Boolean);
    if (allowed.length === 0) {
        return true;
    }
    return allowed.includes((0, session_key_js_1.normalizeAgentId)(agentId));
}
function resolveAcpAgentPolicyError(cfg, agentId) {
    if (isAcpAgentAllowedByPolicy(cfg, agentId)) {
        return null;
    }
    return new errors_js_1.AcpRuntimeError("ACP_SESSION_INIT_FAILED", `ACP agent "${(0, session_key_js_1.normalizeAgentId)(agentId)}" is not allowed by policy.`);
}
