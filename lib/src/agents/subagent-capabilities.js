"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SUBAGENT_CONTROL_SCOPES = exports.SUBAGENT_SESSION_ROLES = void 0;
exports.resolveSubagentRoleForDepth = resolveSubagentRoleForDepth;
exports.resolveSubagentControlScopeForRole = resolveSubagentControlScopeForRole;
exports.resolveSubagentCapabilities = resolveSubagentCapabilities;
exports.resolveStoredSubagentCapabilities = resolveStoredSubagentCapabilities;
const agent_limits_js_1 = require("../config/agent-limits.js");
const sessions_js_1 = require("../config/sessions.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const subagent_depth_js_1 = require("./subagent-depth.js");
const subagent_session_key_js_1 = require("./subagent-session-key.js");
exports.SUBAGENT_SESSION_ROLES = ["main", "orchestrator", "leaf"];
exports.SUBAGENT_CONTROL_SCOPES = ["children", "none"];
function normalizeSubagentRole(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    return exports.SUBAGENT_SESSION_ROLES.find((entry) => entry === trimmed);
}
function normalizeSubagentControlScope(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    return exports.SUBAGENT_CONTROL_SCOPES.find((entry) => entry === trimmed);
}
function readSessionStore(storePath) {
    try {
        return (0, sessions_js_1.loadSessionStore)(storePath);
    }
    catch {
        return {};
    }
}
function findEntryBySessionId(store, sessionId) {
    const normalizedSessionId = (0, subagent_session_key_js_1.normalizeSubagentSessionKey)(sessionId);
    if (!normalizedSessionId) {
        return undefined;
    }
    for (const entry of Object.values(store)) {
        const candidateSessionId = (0, subagent_session_key_js_1.normalizeSubagentSessionKey)(entry?.sessionId);
        if (candidateSessionId === normalizedSessionId) {
            return entry;
        }
    }
    return undefined;
}
function resolveSessionCapabilityEntry(params) {
    if (params.store) {
        return params.store[params.sessionKey] ?? findEntryBySessionId(params.store, params.sessionKey);
    }
    if (!params.cfg) {
        return undefined;
    }
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(params.sessionKey);
    if (!parsed?.agentId) {
        return undefined;
    }
    const storePath = (0, sessions_js_1.resolveStorePath)(params.cfg.session?.store, { agentId: parsed.agentId });
    const store = readSessionStore(storePath);
    return store[params.sessionKey] ?? findEntryBySessionId(store, params.sessionKey);
}
function resolveSubagentRoleForDepth(params) {
    const depth = Number.isInteger(params.depth) ? Math.max(0, params.depth) : 0;
    const maxSpawnDepth = typeof params.maxSpawnDepth === "number" && Number.isFinite(params.maxSpawnDepth)
        ? Math.max(1, Math.floor(params.maxSpawnDepth))
        : agent_limits_js_1.DEFAULT_SUBAGENT_MAX_SPAWN_DEPTH;
    if (depth <= 0) {
        return "main";
    }
    return depth < maxSpawnDepth ? "orchestrator" : "leaf";
}
function resolveSubagentControlScopeForRole(role) {
    return role === "leaf" ? "none" : "children";
}
function resolveSubagentCapabilities(params) {
    const role = resolveSubagentRoleForDepth(params);
    const controlScope = resolveSubagentControlScopeForRole(role);
    return {
        depth: Math.max(0, Math.floor(params.depth)),
        role,
        controlScope,
        canSpawn: role === "main" || role === "orchestrator",
        canControlChildren: controlScope === "children",
    };
}
function resolveStoredSubagentCapabilities(sessionKey, opts) {
    const normalizedSessionKey = (0, subagent_session_key_js_1.normalizeSubagentSessionKey)(sessionKey);
    const maxSpawnDepth = opts?.cfg?.agents?.defaults?.subagents?.maxSpawnDepth ?? agent_limits_js_1.DEFAULT_SUBAGENT_MAX_SPAWN_DEPTH;
    const depth = (0, subagent_depth_js_1.getSubagentDepthFromSessionStore)(normalizedSessionKey, {
        cfg: opts?.cfg,
        store: opts?.store,
    });
    if (!normalizedSessionKey || !(0, session_key_js_1.isSubagentSessionKey)(normalizedSessionKey)) {
        return resolveSubagentCapabilities({ depth, maxSpawnDepth });
    }
    const entry = resolveSessionCapabilityEntry({
        sessionKey: normalizedSessionKey,
        cfg: opts?.cfg,
        store: opts?.store,
    });
    const storedRole = normalizeSubagentRole(entry?.subagentRole);
    const storedControlScope = normalizeSubagentControlScope(entry?.subagentControlScope);
    const fallback = resolveSubagentCapabilities({ depth, maxSpawnDepth });
    const role = storedRole ?? fallback.role;
    const controlScope = storedControlScope ?? resolveSubagentControlScopeForRole(role);
    return {
        depth,
        role,
        controlScope,
        canSpawn: role === "main" || role === "orchestrator",
        canControlChildren: controlScope === "children",
    };
}
