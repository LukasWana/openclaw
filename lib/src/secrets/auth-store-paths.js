"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listAuthProfileStorePaths = listAuthProfileStorePaths;
exports.collectAuthStorePaths = collectAuthStorePaths;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const paths_js_1 = require("../agents/auth-profiles/paths.js");
const utils_js_1 = require("../utils.js");
function listAuthProfileStorePaths(config, stateDir) {
    const paths = new Set();
    // Scope default auth store discovery to the provided stateDir instead of
    // ambient process env, so scans do not include unrelated host-global stores.
    paths.add(node_path_1.default.join((0, utils_js_1.resolveUserPath)(stateDir), "agents", "main", "agent", "auth-profiles.json"));
    const agentsRoot = node_path_1.default.join((0, utils_js_1.resolveUserPath)(stateDir), "agents");
    if (node_fs_1.default.existsSync(agentsRoot)) {
        for (const entry of node_fs_1.default.readdirSync(agentsRoot, { withFileTypes: true })) {
            if (!entry.isDirectory()) {
                continue;
            }
            paths.add(node_path_1.default.join(agentsRoot, entry.name, "agent", "auth-profiles.json"));
        }
    }
    for (const agentId of (0, agent_scope_js_1.listAgentIds)(config)) {
        if (agentId === "main") {
            paths.add(node_path_1.default.join((0, utils_js_1.resolveUserPath)(stateDir), "agents", "main", "agent", "auth-profiles.json"));
            continue;
        }
        const agentDir = (0, agent_scope_js_1.resolveAgentDir)(config, agentId);
        paths.add((0, utils_js_1.resolveUserPath)((0, paths_js_1.resolveAuthStorePath)(agentDir)));
    }
    return [...paths];
}
function collectAuthStorePaths(config, stateDir) {
    return listAuthProfileStorePaths(config, stateDir);
}
