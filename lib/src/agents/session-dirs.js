"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAgentSessionDirsFromAgentsDir = resolveAgentSessionDirsFromAgentsDir;
exports.resolveAgentSessionDirsFromAgentsDirSync = resolveAgentSessionDirsFromAgentsDirSync;
exports.resolveAgentSessionDirs = resolveAgentSessionDirs;
const node_fs_1 = __importDefault(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
function mapAgentSessionDirs(agentsDir, entries) {
    return entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => node_path_1.default.join(agentsDir, entry.name, "sessions"))
        .toSorted((a, b) => a.localeCompare(b));
}
async function resolveAgentSessionDirsFromAgentsDir(agentsDir) {
    let entries = [];
    try {
        entries = await promises_1.default.readdir(agentsDir, { withFileTypes: true });
    }
    catch (err) {
        const code = err.code;
        if (code === "ENOENT") {
            return [];
        }
        throw err;
    }
    return mapAgentSessionDirs(agentsDir, entries);
}
function resolveAgentSessionDirsFromAgentsDirSync(agentsDir) {
    let entries = [];
    try {
        entries = node_fs_1.default.readdirSync(agentsDir, { withFileTypes: true });
    }
    catch (err) {
        const code = err.code;
        if (code === "ENOENT") {
            return [];
        }
        throw err;
    }
    return mapAgentSessionDirs(agentsDir, entries);
}
async function resolveAgentSessionDirs(stateDir) {
    return await resolveAgentSessionDirsFromAgentsDir(node_path_1.default.join(stateDir, "agents"));
}
