"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeWorkspaceDir = normalizeWorkspaceDir;
exports.resolveWorkspaceRoot = resolveWorkspaceRoot;
const node_path_1 = __importDefault(require("node:path"));
const utils_js_1 = require("../utils.js");
function normalizeWorkspaceDir(workspaceDir) {
    const trimmed = workspaceDir?.trim();
    if (!trimmed) {
        return null;
    }
    const expanded = trimmed.startsWith("~") ? (0, utils_js_1.resolveUserPath)(trimmed) : trimmed;
    const resolved = node_path_1.default.resolve(expanded);
    // Refuse filesystem roots as "workspace" (too broad; almost always a bug).
    if (resolved === node_path_1.default.parse(resolved).root) {
        return null;
    }
    return resolved;
}
function resolveWorkspaceRoot(workspaceDir) {
    return normalizeWorkspaceDir(workspaceDir) ?? process.cwd();
}
