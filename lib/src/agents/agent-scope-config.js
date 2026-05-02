"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listAgentEntries = listAgentEntries;
exports.listAgentIds = listAgentIds;
exports.resolveDefaultAgentId = resolveDefaultAgentId;
exports.resolveAgentConfig = resolveAgentConfig;
exports.resolveAgentContextLimits = resolveAgentContextLimits;
exports.resolveAgentWorkspaceDir = resolveAgentWorkspaceDir;
exports.resolveAgentDir = resolveAgentDir;
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const workspace_js_1 = require("./workspace.js");
let log = null;
let defaultAgentWarned = false;
function getLog() {
    log ?? (log = (0, subsystem_js_1.createSubsystemLogger)("agent-scope"));
    return log;
}
/** Strip null bytes from paths to prevent ENOTDIR errors. */
function stripNullBytes(s) {
    return s.replaceAll("\0", "");
}
function listAgentEntries(cfg) {
    const list = cfg.agents?.list;
    if (!Array.isArray(list)) {
        return [];
    }
    return list.filter((entry) => entry !== null && typeof entry === "object");
}
function listAgentIds(cfg) {
    const agents = listAgentEntries(cfg);
    if (agents.length === 0) {
        return [session_key_js_1.DEFAULT_AGENT_ID];
    }
    const seen = new Set();
    const ids = [];
    for (const entry of agents) {
        const id = (0, session_key_js_1.normalizeAgentId)(entry?.id);
        if (seen.has(id)) {
            continue;
        }
        seen.add(id);
        ids.push(id);
    }
    return ids.length > 0 ? ids : [session_key_js_1.DEFAULT_AGENT_ID];
}
function resolveDefaultAgentId(cfg) {
    const agents = listAgentEntries(cfg);
    if (agents.length === 0) {
        return session_key_js_1.DEFAULT_AGENT_ID;
    }
    const defaults = agents.filter((agent) => agent?.default);
    if (defaults.length > 1 && !defaultAgentWarned) {
        defaultAgentWarned = true;
        getLog().warn("Multiple agents marked default=true; using the first entry as default.");
    }
    const chosen = (defaults[0] ?? agents[0])?.id?.trim();
    return (0, session_key_js_1.normalizeAgentId)(chosen || session_key_js_1.DEFAULT_AGENT_ID);
}
function resolveAgentEntry(cfg, agentId) {
    const id = (0, session_key_js_1.normalizeAgentId)(agentId);
    return listAgentEntries(cfg).find((entry) => (0, session_key_js_1.normalizeAgentId)(entry.id) === id);
}
function resolveAgentConfig(cfg, agentId) {
    const id = (0, session_key_js_1.normalizeAgentId)(agentId);
    const entry = resolveAgentEntry(cfg, id);
    if (!entry) {
        return undefined;
    }
    const agentDefaults = cfg.agents?.defaults;
    return {
        name: (0, string_coerce_js_1.readStringValue)(entry.name),
        workspace: (0, string_coerce_js_1.readStringValue)(entry.workspace),
        agentDir: (0, string_coerce_js_1.readStringValue)(entry.agentDir),
        systemPromptOverride: (0, string_coerce_js_1.readStringValue)(entry.systemPromptOverride),
        model: typeof entry.model === "string" || (entry.model && typeof entry.model === "object")
            ? entry.model
            : undefined,
        thinkingDefault: entry.thinkingDefault,
        verboseDefault: entry.verboseDefault ?? agentDefaults?.verboseDefault,
        reasoningDefault: entry.reasoningDefault,
        fastModeDefault: entry.fastModeDefault,
        skills: Array.isArray(entry.skills) ? entry.skills : undefined,
        memorySearch: entry.memorySearch,
        humanDelay: entry.humanDelay,
        contextLimits: typeof entry.contextLimits === "object" && entry.contextLimits
            ? { ...agentDefaults?.contextLimits, ...entry.contextLimits }
            : agentDefaults?.contextLimits,
        heartbeat: entry.heartbeat,
        identity: entry.identity,
        groupChat: entry.groupChat,
        subagents: typeof entry.subagents === "object" && entry.subagents ? entry.subagents : undefined,
        embeddedPi: typeof entry.embeddedPi === "object" && entry.embeddedPi ? entry.embeddedPi : undefined,
        sandbox: entry.sandbox,
        tools: entry.tools,
    };
}
function resolveAgentContextLimits(cfg, agentId) {
    const defaults = cfg?.agents?.defaults?.contextLimits;
    if (!cfg || !agentId) {
        return defaults;
    }
    return resolveAgentConfig(cfg, agentId)?.contextLimits ?? defaults;
}
function resolveAgentWorkspaceDir(cfg, agentId) {
    const id = (0, session_key_js_1.normalizeAgentId)(agentId);
    const configured = resolveAgentConfig(cfg, id)?.workspace?.trim();
    if (configured) {
        return stripNullBytes((0, utils_js_1.resolveUserPath)(configured));
    }
    const defaultAgentId = resolveDefaultAgentId(cfg);
    const fallback = cfg.agents?.defaults?.workspace?.trim();
    if (id === defaultAgentId) {
        if (fallback) {
            return stripNullBytes((0, utils_js_1.resolveUserPath)(fallback));
        }
        return stripNullBytes((0, workspace_js_1.resolveDefaultAgentWorkspaceDir)(process.env));
    }
    if (fallback) {
        return stripNullBytes(node_path_1.default.join((0, utils_js_1.resolveUserPath)(fallback), id));
    }
    const stateDir = (0, paths_js_1.resolveStateDir)(process.env);
    return stripNullBytes(node_path_1.default.join(stateDir, `workspace-${id}`));
}
function resolveAgentDir(cfg, agentId, env = process.env) {
    const id = (0, session_key_js_1.normalizeAgentId)(agentId);
    const configured = resolveAgentConfig(cfg, id)?.agentDir?.trim();
    if (configured) {
        return (0, utils_js_1.resolveUserPath)(configured, env);
    }
    const root = (0, paths_js_1.resolveStateDir)(env);
    return node_path_1.default.join(root, "agents", id, "agent");
}
