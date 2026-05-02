"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSystemPromptOverride = resolveSystemPromptOverride;
const agent_scope_js_1 = require("./agent-scope.js");
function trimNonEmpty(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}
function resolveSystemPromptOverride(params) {
    const config = params.config;
    if (!config) {
        return undefined;
    }
    const agentOverride = trimNonEmpty(params.agentId ? (0, agent_scope_js_1.resolveAgentConfig)(config, params.agentId)?.systemPromptOverride : undefined);
    if (agentOverride) {
        return agentOverride;
    }
    return trimNonEmpty(config.agents?.defaults?.systemPromptOverride);
}
