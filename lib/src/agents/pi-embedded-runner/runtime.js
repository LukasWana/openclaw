"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeEmbeddedAgentRuntime = normalizeEmbeddedAgentRuntime;
exports.resolveEmbeddedAgentRuntime = resolveEmbeddedAgentRuntime;
exports.resolveEmbeddedAgentHarnessFallback = resolveEmbeddedAgentHarnessFallback;
function normalizeEmbeddedAgentRuntime(raw) {
    const value = raw?.trim();
    if (!value) {
        return "auto";
    }
    if (value === "pi") {
        return "pi";
    }
    if (value === "auto") {
        return "auto";
    }
    return value;
}
function resolveEmbeddedAgentRuntime(env = process.env) {
    return normalizeEmbeddedAgentRuntime(env.OPENCLAW_AGENT_RUNTIME?.trim());
}
function resolveEmbeddedAgentHarnessFallback(env = process.env) {
    const raw = env.OPENCLAW_AGENT_HARNESS_FALLBACK?.trim().toLowerCase();
    if (raw === "pi" || raw === "none") {
        return raw;
    }
    return undefined;
}
