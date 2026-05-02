"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldIncludeHeartbeatGuidanceForSystemPrompt = shouldIncludeHeartbeatGuidanceForSystemPrompt;
exports.resolveHeartbeatPromptForSystemPrompt = resolveHeartbeatPromptForSystemPrompt;
const heartbeat_js_1 = require("../auto-reply/heartbeat.js");
const parse_duration_js_1 = require("../cli/parse-duration.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const agent_scope_js_1 = require("./agent-scope.js");
function resolveHeartbeatConfigForSystemPrompt(config, agentId) {
    const defaults = config?.agents?.defaults?.heartbeat;
    if (!config || !agentId) {
        return defaults;
    }
    const overrides = (0, agent_scope_js_1.resolveAgentConfig)(config, agentId)?.heartbeat;
    if (!defaults && !overrides) {
        return overrides;
    }
    return { ...defaults, ...overrides };
}
function isHeartbeatEnabledByAgentPolicy(config, agentId) {
    const resolvedAgentId = (0, session_key_js_1.normalizeAgentId)(agentId);
    const agents = (0, agent_scope_js_1.listAgentEntries)(config);
    const hasExplicitHeartbeatAgents = agents.some((entry) => Boolean(entry?.heartbeat));
    if (hasExplicitHeartbeatAgents) {
        return agents.some((entry) => Boolean(entry?.heartbeat) && (0, session_key_js_1.normalizeAgentId)(entry.id) === resolvedAgentId);
    }
    return resolvedAgentId === (0, agent_scope_js_1.resolveDefaultAgentId)(config);
}
function isHeartbeatCadenceEnabled(heartbeat) {
    const rawEvery = heartbeat?.every ?? heartbeat_js_1.DEFAULT_HEARTBEAT_EVERY;
    const trimmedEvery = (0, string_coerce_js_1.normalizeOptionalString)(rawEvery) ?? "";
    if (!trimmedEvery) {
        return false;
    }
    try {
        return (0, parse_duration_js_1.parseDurationMs)(trimmedEvery, { defaultUnit: "m" }) > 0;
    }
    catch {
        return false;
    }
}
function shouldIncludeHeartbeatGuidanceForSystemPrompt(params) {
    const defaultAgentId = params.defaultAgentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(params.config ?? {});
    const agentId = params.agentId ?? defaultAgentId;
    if (!agentId || (0, session_key_js_1.normalizeAgentId)(agentId) !== (0, session_key_js_1.normalizeAgentId)(defaultAgentId)) {
        return false;
    }
    if (params.config && !isHeartbeatEnabledByAgentPolicy(params.config, agentId)) {
        return false;
    }
    const heartbeat = resolveHeartbeatConfigForSystemPrompt(params.config, agentId);
    if (heartbeat?.includeSystemPromptSection === false) {
        return false;
    }
    return isHeartbeatCadenceEnabled(heartbeat);
}
function resolveHeartbeatPromptForSystemPrompt(params) {
    const agentId = params.agentId ?? params.defaultAgentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(params.config ?? {});
    const heartbeat = resolveHeartbeatConfigForSystemPrompt(params.config, agentId);
    if (!shouldIncludeHeartbeatGuidanceForSystemPrompt(params)) {
        return undefined;
    }
    return (0, heartbeat_js_1.resolveHeartbeatPrompt)(heartbeat?.prompt);
}
