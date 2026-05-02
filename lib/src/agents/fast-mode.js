"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveFastModeParam = resolveFastModeParam;
exports.resolveConfiguredFastMode = resolveConfiguredFastMode;
exports.resolveFastModeState = resolveFastModeState;
const thinking_shared_js_1 = require("../auto-reply/thinking.shared.js");
const agent_scope_js_1 = require("./agent-scope.js");
function resolveFastModeParam(extraParams) {
    return (0, thinking_shared_js_1.normalizeFastMode)((extraParams?.fastMode ?? extraParams?.fast_mode));
}
function resolveConfiguredFastModeRaw(params) {
    const modelKey = `${params.provider}/${params.model}`;
    const modelConfig = params.cfg?.agents?.defaults?.models?.[modelKey];
    return modelConfig?.params?.fastMode ?? modelConfig?.params?.fast_mode;
}
function resolveConfiguredFastMode(params) {
    return ((0, thinking_shared_js_1.normalizeFastMode)(resolveConfiguredFastModeRaw(params)) ?? false);
}
function resolveFastModeState(params) {
    const sessionOverride = (0, thinking_shared_js_1.normalizeFastMode)(params.sessionEntry?.fastMode);
    if (sessionOverride !== undefined) {
        return { enabled: sessionOverride, source: "session" };
    }
    const agentDefault = params.agentId && params.cfg
        ? (0, agent_scope_js_1.resolveAgentConfig)(params.cfg, params.agentId)?.fastModeDefault
        : undefined;
    if (typeof agentDefault === "boolean") {
        return { enabled: agentDefault, source: "agent" };
    }
    const configuredRaw = resolveConfiguredFastModeRaw(params);
    const configured = (0, thinking_shared_js_1.normalizeFastMode)(configuredRaw);
    if (configured !== undefined) {
        return { enabled: configured, source: "config" };
    }
    return { enabled: false, source: "default" };
}
