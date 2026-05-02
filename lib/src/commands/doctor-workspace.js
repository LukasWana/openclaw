"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MEMORY_SYSTEM_PROMPT = void 0;
exports.shouldSuggestMemorySystem = shouldSuggestMemorySystem;
exports.detectLegacyWorkspaceDirs = detectLegacyWorkspaceDirs;
exports.formatLegacyWorkspaceWarning = formatLegacyWorkspaceWarning;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const workspace_js_1 = require("../agents/workspace.js");
const utils_js_1 = require("../utils.js");
exports.MEMORY_SYSTEM_PROMPT = [
    "Memory system not found in workspace.",
    "Paste this into your agent:",
    "",
    "Install the memory system by applying:",
    "https://github.com/openclaw/openclaw/commit/9ffea23f31ca1df5183b25668f8f814bee0fb34e",
    "https://github.com/openclaw/openclaw/commit/7d1fee70e76f2f634f1b41fca927ee663914183a",
].join("\n");
async function shouldSuggestMemorySystem(workspaceDir) {
    const memoryPaths = [node_path_1.default.join(workspaceDir, "MEMORY.md"), node_path_1.default.join(workspaceDir, "memory.md")];
    for (const memoryPath of memoryPaths) {
        try {
            await node_fs_1.default.promises.access(memoryPath);
            return false;
        }
        catch {
            // keep scanning
        }
    }
    const agentsPath = node_path_1.default.join(workspaceDir, workspace_js_1.DEFAULT_AGENTS_FILENAME);
    try {
        const content = await node_fs_1.default.promises.readFile(agentsPath, "utf-8");
        if (/memory\.md/i.test(content)) {
            return false;
        }
    }
    catch {
        // no AGENTS.md or unreadable; treat as missing memory guidance
    }
    return true;
}
function detectLegacyWorkspaceDirs(params) {
    const activeWorkspace = node_path_1.default.resolve(params.workspaceDir);
    const legacyDirs = [];
    return { activeWorkspace, legacyDirs };
}
function formatLegacyWorkspaceWarning(detection) {
    return [
        "Extra workspace directories detected (may contain old agent files):",
        ...detection.legacyDirs.map((dir) => `- ${(0, utils_js_1.shortenHomePath)(dir)}`),
        `Active workspace: ${(0, utils_js_1.shortenHomePath)(detection.activeWorkspace)}`,
        "If unused, archive or move to Trash.",
    ].join("\n");
}
