"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSubagentDepthFromSessionStore = getSubagentDepthFromSessionStore;
const node_fs_1 = __importDefault(require("node:fs"));
const paths_js_1 = require("../config/sessions/paths.js");
const session_key_utils_js_1 = require("../sessions/session-key-utils.js");
const parse_json_compat_js_1 = require("../utils/parse-json-compat.js");
const agent_scope_js_1 = require("./agent-scope.js");
const subagent_session_key_js_1 = require("./subagent-session-key.js");
function normalizeSpawnDepth(value) {
    if (typeof value === "number") {
        return Number.isInteger(value) && value >= 0 ? value : undefined;
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) {
            return undefined;
        }
        const numeric = Number(trimmed);
        return Number.isInteger(numeric) && numeric >= 0 ? numeric : undefined;
    }
    return undefined;
}
function readSessionStore(storePath) {
    try {
        const raw = node_fs_1.default.readFileSync(storePath, "utf-8");
        const parsed = (0, parse_json_compat_js_1.parseJsonWithJson5Fallback)(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            return parsed;
        }
    }
    catch {
        // ignore missing/invalid stores
    }
    return {};
}
function buildKeyCandidates(rawKey, cfg) {
    if (!cfg) {
        return [rawKey];
    }
    if (rawKey === "global" || rawKey === "unknown") {
        return [rawKey];
    }
    if ((0, session_key_utils_js_1.parseAgentSessionKey)(rawKey)) {
        return [rawKey];
    }
    const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    const prefixed = `agent:${defaultAgentId}:${rawKey}`;
    return prefixed === rawKey ? [rawKey] : [rawKey, prefixed];
}
function findEntryBySessionId(store, sessionId) {
    const normalizedSessionId = (0, subagent_session_key_js_1.normalizeSubagentSessionKey)(sessionId);
    if (!normalizedSessionId) {
        return undefined;
    }
    for (const entry of Object.values(store)) {
        const candidateSessionId = (0, subagent_session_key_js_1.normalizeSubagentSessionKey)(entry?.sessionId);
        if (candidateSessionId && candidateSessionId === normalizedSessionId) {
            return entry;
        }
    }
    return undefined;
}
function resolveEntryForSessionKey(params) {
    const candidates = buildKeyCandidates(params.sessionKey, params.cfg);
    if (params.store) {
        for (const key of candidates) {
            const entry = params.store[key];
            if (entry) {
                return entry;
            }
        }
        return findEntryBySessionId(params.store, params.sessionKey);
    }
    if (!params.cfg) {
        return undefined;
    }
    for (const key of candidates) {
        const parsed = (0, session_key_utils_js_1.parseAgentSessionKey)(key);
        if (!parsed?.agentId) {
            continue;
        }
        const storePath = (0, paths_js_1.resolveStorePath)(params.cfg.session?.store, { agentId: parsed.agentId });
        let store = params.cache.get(storePath);
        if (!store) {
            store = readSessionStore(storePath);
            params.cache.set(storePath, store);
        }
        const entry = store[key] ?? findEntryBySessionId(store, params.sessionKey);
        if (entry) {
            return entry;
        }
    }
    return undefined;
}
function getSubagentDepthFromSessionStore(sessionKey, opts) {
    const raw = (sessionKey ?? "").trim();
    const fallbackDepth = (0, session_key_utils_js_1.getSubagentDepth)(raw);
    if (!raw) {
        return fallbackDepth;
    }
    const cache = new Map();
    const visited = new Set();
    const depthFromStore = (key) => {
        const normalizedKey = (0, subagent_session_key_js_1.normalizeSubagentSessionKey)(key);
        if (!normalizedKey) {
            return undefined;
        }
        if (visited.has(normalizedKey)) {
            return undefined;
        }
        visited.add(normalizedKey);
        const entry = resolveEntryForSessionKey({
            sessionKey: normalizedKey,
            cfg: opts?.cfg,
            store: opts?.store,
            cache,
        });
        const storedDepth = normalizeSpawnDepth(entry?.spawnDepth);
        if (storedDepth !== undefined) {
            return storedDepth;
        }
        const spawnedBy = (0, subagent_session_key_js_1.normalizeSubagentSessionKey)(entry?.spawnedBy);
        if (!spawnedBy) {
            return undefined;
        }
        const parentDepth = depthFromStore(spawnedBy);
        if (parentDepth !== undefined) {
            return parentDepth + 1;
        }
        return (0, session_key_utils_js_1.getSubagentDepth)(spawnedBy) + 1;
    };
    return depthFromStore(raw) ?? fallbackDepth;
}
