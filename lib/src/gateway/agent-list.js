"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listGatewayAgentsBasic = listGatewayAgentsBasic;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const paths_js_1 = require("../config/paths.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function listExistingAgentIdsFromDisk() {
    const root = (0, paths_js_1.resolveStateDir)();
    const agentsDir = node_path_1.default.join(root, "agents");
    try {
        const entries = node_fs_1.default.readdirSync(agentsDir, { withFileTypes: true });
        return entries
            .filter((entry) => entry.isDirectory())
            .map((entry) => (0, session_key_js_1.normalizeAgentId)(entry.name))
            .filter(Boolean);
    }
    catch {
        return [];
    }
}
function listConfiguredAgentIds(cfg) {
    const ids = new Set();
    const defaultId = (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    ids.add(defaultId);
    for (const entry of cfg.agents?.list ?? []) {
        if (entry?.id) {
            ids.add((0, session_key_js_1.normalizeAgentId)(entry.id));
        }
    }
    for (const id of listExistingAgentIdsFromDisk()) {
        ids.add(id);
    }
    const sorted = Array.from(ids).filter(Boolean);
    sorted.sort((a, b) => a.localeCompare(b));
    return sorted.includes(defaultId)
        ? [defaultId, ...sorted.filter((id) => id !== defaultId)]
        : sorted;
}
function listGatewayAgentsBasic(cfg) {
    const defaultId = (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const mainKey = (0, session_key_js_1.normalizeMainKey)(cfg.session?.mainKey);
    const scope = cfg.session?.scope ?? "per-sender";
    const configuredById = new Map();
    for (const entry of cfg.agents?.list ?? []) {
        if (!entry?.id) {
            continue;
        }
        configuredById.set((0, session_key_js_1.normalizeAgentId)(entry.id), {
            name: (0, string_coerce_js_1.normalizeOptionalString)(entry.name),
        });
    }
    const explicitIds = new Set((cfg.agents?.list ?? [])
        .map((entry) => (entry?.id ? (0, session_key_js_1.normalizeAgentId)(entry.id) : ""))
        .filter(Boolean));
    const allowedIds = explicitIds.size > 0 ? new Set([...explicitIds, defaultId]) : null;
    let agentIds = listConfiguredAgentIds(cfg).filter((id) => allowedIds ? allowedIds.has(id) : true);
    if (mainKey && !agentIds.includes(mainKey) && (!allowedIds || allowedIds.has(mainKey))) {
        agentIds = [...agentIds, mainKey];
    }
    const agents = agentIds.map((id) => {
        const meta = configuredById.get(id);
        return {
            id,
            name: meta?.name,
        };
    });
    return { defaultId, mainKey, scope, agents };
}
