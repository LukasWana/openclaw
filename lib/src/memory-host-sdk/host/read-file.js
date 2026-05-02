"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readMemoryFile = readMemoryFile;
exports.readAgentMemoryFile = readAgentMemoryFile;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const memory_search_js_1 = require("../../agents/memory-search.js");
const fs_utils_js_1 = require("./fs-utils.js");
const internal_js_1 = require("./internal.js");
const read_file_shared_js_1 = require("./read-file-shared.js");
async function readMemoryFile(params) {
    const rawPath = params.relPath.trim();
    if (!rawPath) {
        throw new Error("path required");
    }
    const absPath = node_path_1.default.isAbsolute(rawPath)
        ? node_path_1.default.resolve(rawPath)
        : node_path_1.default.resolve(params.workspaceDir, rawPath);
    const relPath = node_path_1.default.relative(params.workspaceDir, absPath).replace(/\\/g, "/");
    const inWorkspace = relPath.length > 0 && !relPath.startsWith("..") && !node_path_1.default.isAbsolute(relPath);
    const allowedWorkspace = inWorkspace && (0, internal_js_1.isMemoryPath)(relPath);
    let allowedAdditional = false;
    if (!allowedWorkspace && (params.extraPaths?.length ?? 0) > 0) {
        const additionalPaths = (0, internal_js_1.normalizeExtraMemoryPaths)(params.workspaceDir, params.extraPaths);
        for (const additionalPath of additionalPaths) {
            try {
                const stat = await promises_1.default.lstat(additionalPath);
                if (stat.isSymbolicLink()) {
                    continue;
                }
                if (stat.isDirectory()) {
                    if (absPath === additionalPath || absPath.startsWith(`${additionalPath}${node_path_1.default.sep}`)) {
                        allowedAdditional = true;
                        break;
                    }
                    continue;
                }
                if (stat.isFile() && absPath === additionalPath && absPath.endsWith(".md")) {
                    allowedAdditional = true;
                    break;
                }
            }
            catch { }
        }
    }
    if (!allowedWorkspace && !allowedAdditional) {
        throw new Error("path required");
    }
    if (!absPath.endsWith(".md")) {
        throw new Error("path required");
    }
    const statResult = await (0, fs_utils_js_1.statRegularFile)(absPath);
    if (statResult.missing) {
        return { text: "", path: relPath };
    }
    let content;
    try {
        content = await promises_1.default.readFile(absPath, "utf-8");
    }
    catch (err) {
        if ((0, fs_utils_js_1.isFileMissingError)(err)) {
            return { text: "", path: relPath };
        }
        throw err;
    }
    return (0, read_file_shared_js_1.buildMemoryReadResult)({
        content,
        relPath,
        from: params.from,
        lines: params.lines,
        defaultLines: params.defaultLines ?? read_file_shared_js_1.DEFAULT_MEMORY_READ_LINES,
        maxChars: params.maxChars,
        suggestReadFallback: allowedWorkspace,
    });
}
async function readAgentMemoryFile(params) {
    const settings = (0, memory_search_js_1.resolveMemorySearchConfig)(params.cfg, params.agentId);
    if (!settings) {
        throw new Error("memory search disabled");
    }
    const contextLimits = (0, agent_scope_js_1.resolveAgentContextLimits)(params.cfg, params.agentId);
    return await readMemoryFile({
        workspaceDir: (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, params.agentId),
        extraPaths: settings.extraPaths,
        relPath: params.relPath,
        from: params.from,
        lines: params.lines,
        defaultLines: contextLimits?.memoryGetDefaultLines,
        maxChars: contextLimits?.memoryGetMaxChars,
    });
}
