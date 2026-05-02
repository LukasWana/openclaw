"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAgentLocalStatuses = getAgentLocalStatuses;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const paths_js_1 = require("../config/sessions/paths.js");
const store_read_js_1 = require("../config/sessions/store-read.js");
const agent_list_js_1 = require("../gateway/agent-list.js");
async function fileExists(p) {
    try {
        await promises_1.default.access(p);
        return true;
    }
    catch {
        return false;
    }
}
async function getAgentLocalStatuses(cfg) {
    const agentList = (0, agent_list_js_1.listGatewayAgentsBasic)(cfg);
    const now = Date.now();
    const statuses = [];
    for (const agent of agentList.agents) {
        const agentId = agent.id;
        const workspaceDir = (() => {
            try {
                return (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
            }
            catch {
                return null;
            }
        })();
        const bootstrapPath = workspaceDir != null ? node_path_1.default.join(workspaceDir, "BOOTSTRAP.md") : null;
        const bootstrapPending = bootstrapPath != null ? await fileExists(bootstrapPath) : null;
        const sessionsPath = (0, paths_js_1.resolveStorePath)(cfg.session?.store, { agentId });
        const store = (0, store_read_js_1.readSessionStoreReadOnly)(sessionsPath);
        const sessions = Object.entries(store)
            .filter(([key]) => key !== "global" && key !== "unknown")
            .map(([, entry]) => entry);
        const sessionsCount = sessions.length;
        const lastUpdatedAt = sessions.reduce((max, e) => Math.max(max, e?.updatedAt ?? 0), 0);
        const resolvedLastUpdatedAt = lastUpdatedAt > 0 ? lastUpdatedAt : null;
        const lastActiveAgeMs = resolvedLastUpdatedAt ? now - resolvedLastUpdatedAt : null;
        statuses.push({
            id: agentId,
            name: agent.name,
            workspaceDir,
            bootstrapPending,
            sessionsPath,
            sessionsCount,
            lastUpdatedAt: resolvedLastUpdatedAt,
            lastActiveAgeMs,
        });
    }
    const totalSessions = statuses.reduce((sum, s) => sum + s.sessionsCount, 0);
    const bootstrapPendingCount = statuses.reduce((sum, s) => sum + (s.bootstrapPending ? 1 : 0), 0);
    return {
        defaultId: agentList.defaultId,
        agents: statuses,
        totalSessions,
        bootstrapPendingCount,
    };
}
