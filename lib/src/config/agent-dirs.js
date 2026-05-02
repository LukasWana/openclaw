"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DuplicateAgentDirError = void 0;
exports.findDuplicateAgentDirs = findDuplicateAgentDirs;
exports.formatDuplicateAgentDirError = formatDuplicateAgentDirError;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const home_dir_js_1 = require("../infra/home-dir.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const paths_js_1 = require("./paths.js");
class DuplicateAgentDirError extends Error {
    constructor(duplicates) {
        super(formatDuplicateAgentDirError(duplicates));
        this.name = "DuplicateAgentDirError";
        this.duplicates = duplicates;
    }
}
exports.DuplicateAgentDirError = DuplicateAgentDirError;
function canonicalizeAgentDir(agentDir) {
    const resolved = node_path_1.default.resolve(agentDir);
    if (process.platform === "darwin" || process.platform === "win32") {
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(resolved);
    }
    return resolved;
}
function collectReferencedAgentIds(cfg) {
    const ids = new Set();
    const agents = Array.isArray(cfg.agents?.list) ? cfg.agents?.list : [];
    const defaultAgentId = agents.find((agent) => agent?.default)?.id ?? agents[0]?.id ?? session_key_js_1.DEFAULT_AGENT_ID;
    ids.add((0, session_key_js_1.normalizeAgentId)(defaultAgentId));
    for (const entry of agents) {
        if (entry?.id) {
            ids.add((0, session_key_js_1.normalizeAgentId)(entry.id));
        }
    }
    const bindings = cfg.bindings;
    if (Array.isArray(bindings)) {
        for (const binding of bindings) {
            const id = binding?.agentId;
            if (typeof id === "string" && id.trim()) {
                ids.add((0, session_key_js_1.normalizeAgentId)(id));
            }
        }
    }
    return [...ids];
}
function resolveEffectiveAgentDir(cfg, agentId, deps) {
    const id = (0, session_key_js_1.normalizeAgentId)(agentId);
    const configured = Array.isArray(cfg.agents?.list)
        ? cfg.agents?.list.find((agent) => (0, session_key_js_1.normalizeAgentId)(agent.id) === id)?.agentDir
        : undefined;
    const trimmed = configured?.trim();
    if (trimmed) {
        return (0, utils_js_1.resolveUserPath)(trimmed);
    }
    const env = deps?.env ?? process.env;
    const root = (0, paths_js_1.resolveStateDir)(env, deps?.homedir ?? (() => (0, home_dir_js_1.resolveRequiredHomeDir)(env, node_os_1.default.homedir)));
    return node_path_1.default.join(root, "agents", id, "agent");
}
function findDuplicateAgentDirs(cfg, deps) {
    const byDir = new Map();
    for (const agentId of collectReferencedAgentIds(cfg)) {
        const agentDir = resolveEffectiveAgentDir(cfg, agentId, deps);
        const key = canonicalizeAgentDir(agentDir);
        const entry = byDir.get(key);
        if (entry) {
            entry.agentIds.push(agentId);
        }
        else {
            byDir.set(key, { agentDir, agentIds: [agentId] });
        }
    }
    return [...byDir.values()].filter((v) => v.agentIds.length > 1);
}
function formatDuplicateAgentDirError(dups) {
    const lines = [
        "Duplicate agentDir detected (multi-agent config).",
        "Each agent must have a unique agentDir; sharing it causes auth/session state collisions and token invalidation.",
        "",
        "Conflicts:",
        ...dups.map((d) => `- ${d.agentDir}: ${d.agentIds.map((id) => `"${id}"`).join(", ")}`),
        "",
        "Fix: remove the shared agents.list[].agentDir override (or give each agent its own directory).",
        "If you want to share credentials, copy auth-profiles.json instead of sharing the entire agentDir.",
    ];
    return lines.join("\n");
}
