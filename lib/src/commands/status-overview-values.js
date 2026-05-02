"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.countActiveStatusAgents = countActiveStatusAgents;
exports.buildStatusAllAgentsValue = buildStatusAllAgentsValue;
exports.buildStatusSecretsValue = buildStatusSecretsValue;
exports.buildStatusEventsValue = buildStatusEventsValue;
exports.buildStatusProbesValue = buildStatusProbesValue;
exports.buildStatusPluginCompatibilityValue = buildStatusPluginCompatibilityValue;
exports.buildStatusSessionsOverviewValue = buildStatusSessionsOverviewValue;
function countActiveStatusAgents(params) {
    const activeThresholdMs = params.activeThresholdMs ?? 10 * 60000;
    return params.agentStatus.agents.filter((agent) => agent.lastActiveAgeMs != null && agent.lastActiveAgeMs <= activeThresholdMs).length;
}
function buildStatusAllAgentsValue(params) {
    const activeAgents = countActiveStatusAgents(params);
    return `${params.agentStatus.agents.length} total · ${params.agentStatus.bootstrapPendingCount} bootstrapping · ${activeAgents} active · ${params.agentStatus.totalSessions} sessions`;
}
function buildStatusSecretsValue(count) {
    return count > 0 ? `${count} diagnostic${count === 1 ? "" : "s"}` : "none";
}
function buildStatusEventsValue(params) {
    return params.queuedSystemEvents.length > 0
        ? `${params.queuedSystemEvents.length} queued`
        : "none";
}
function buildStatusProbesValue(params) {
    return params.health ? params.ok("enabled") : params.muted("skipped (use --deep)");
}
function buildStatusPluginCompatibilityValue(params) {
    if (params.notices.length === 0) {
        return params.ok("none");
    }
    const pluginCount = new Set(params.notices.map((notice) => notice.pluginId ?? notice.plugin ?? "")).size;
    return params.warn(`${params.notices.length} notice${params.notices.length === 1 ? "" : "s"} · ${pluginCount} plugin${pluginCount === 1 ? "" : "s"}`);
}
function buildStatusSessionsOverviewValue(params) {
    const defaultCtx = params.sessions.defaults.contextTokens
        ? ` (${params.formatKTokens(params.sessions.defaults.contextTokens)} ctx)`
        : "";
    const storeLabel = params.sessions.paths.length > 1
        ? `${params.sessions.paths.length} stores`
        : (params.sessions.paths[0] ?? "unknown");
    return `${params.sessions.count} active · default ${params.sessions.defaults.model ?? "unknown"}${defaultCtx} · ${storeLabel}`;
}
