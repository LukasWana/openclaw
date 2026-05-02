"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isHeartbeatEnabledForAgent = isHeartbeatEnabledForAgent;
exports.resolveHeartbeatIntervalMs = resolveHeartbeatIntervalMs;
exports.resolveHeartbeatSummaryForAgent = resolveHeartbeatSummaryForAgent;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const heartbeat_js_1 = require("../auto-reply/heartbeat.js");
const parse_duration_js_1 = require("../cli/parse-duration.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const DEFAULT_HEARTBEAT_TARGET = "none";
function hasExplicitHeartbeatAgents(cfg) {
    const list = cfg.agents?.list ?? [];
    return list.some((entry) => Boolean(entry?.heartbeat));
}
function isHeartbeatEnabledForAgent(cfg, agentId) {
    const resolvedAgentId = (0, session_key_js_1.normalizeAgentId)(agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const list = cfg.agents?.list ?? [];
    const hasExplicit = hasExplicitHeartbeatAgents(cfg);
    if (hasExplicit) {
        return list.some((entry) => Boolean(entry?.heartbeat) && (0, session_key_js_1.normalizeAgentId)(entry?.id) === resolvedAgentId);
    }
    return resolvedAgentId === (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
}
function resolveHeartbeatIntervalMs(cfg, overrideEvery, heartbeat) {
    const raw = overrideEvery ??
        heartbeat?.every ??
        cfg.agents?.defaults?.heartbeat?.every ??
        heartbeat_js_1.DEFAULT_HEARTBEAT_EVERY;
    if (!raw) {
        return null;
    }
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "";
    if (!trimmed) {
        return null;
    }
    let ms;
    try {
        ms = (0, parse_duration_js_1.parseDurationMs)(trimmed, { defaultUnit: "m" });
    }
    catch {
        return null;
    }
    if (ms <= 0) {
        return null;
    }
    return ms;
}
function resolveHeartbeatSummaryForAgent(cfg, agentId) {
    const defaults = cfg.agents?.defaults?.heartbeat;
    const overrides = agentId ? (0, agent_scope_js_1.resolveAgentConfig)(cfg, agentId)?.heartbeat : undefined;
    const enabled = isHeartbeatEnabledForAgent(cfg, agentId);
    if (!enabled) {
        return {
            enabled: false,
            every: "disabled",
            everyMs: null,
            prompt: (0, heartbeat_js_1.resolveHeartbeatPrompt)(defaults?.prompt),
            target: defaults?.target ?? DEFAULT_HEARTBEAT_TARGET,
            model: defaults?.model,
            ackMaxChars: Math.max(0, defaults?.ackMaxChars ?? heartbeat_js_1.DEFAULT_HEARTBEAT_ACK_MAX_CHARS),
        };
    }
    const merged = defaults || overrides ? { ...defaults, ...overrides } : undefined;
    const every = merged?.every ?? defaults?.every ?? overrides?.every ?? heartbeat_js_1.DEFAULT_HEARTBEAT_EVERY;
    const everyMs = resolveHeartbeatIntervalMs(cfg, undefined, merged);
    const prompt = (0, heartbeat_js_1.resolveHeartbeatPrompt)(merged?.prompt ?? defaults?.prompt ?? overrides?.prompt);
    const target = merged?.target ?? defaults?.target ?? overrides?.target ?? DEFAULT_HEARTBEAT_TARGET;
    const model = merged?.model ?? defaults?.model ?? overrides?.model;
    const ackMaxChars = Math.max(0, merged?.ackMaxChars ??
        defaults?.ackMaxChars ??
        overrides?.ackMaxChars ??
        heartbeat_js_1.DEFAULT_HEARTBEAT_ACK_MAX_CHARS);
    return {
        enabled: true,
        every,
        everyMs,
        prompt,
        target,
        model,
        ackMaxChars,
    };
}
