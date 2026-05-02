"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listAgentWorkspaceDirs = listAgentWorkspaceDirs;
const agent_scope_js_1 = require("./agent-scope.js");
function listAgentWorkspaceDirs(cfg) {
    const dirs = new Set();
    const list = cfg.agents?.list;
    if (Array.isArray(list)) {
        for (const entry of list) {
            if (entry && typeof entry === "object" && typeof entry.id === "string") {
                dirs.add((0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, entry.id));
            }
        }
    }
    dirs.add((0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg)));
    return [...dirs];
}
