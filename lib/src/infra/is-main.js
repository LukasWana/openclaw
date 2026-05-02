"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isMainModule = isMainModule;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
function normalizePathCandidate(candidate, cwd) {
    if (!candidate) {
        return undefined;
    }
    const resolved = node_path_1.default.resolve(cwd, candidate);
    try {
        return node_fs_1.default.realpathSync.native(resolved);
    }
    catch {
        return resolved;
    }
}
function isMainModule({ currentFile, argv = process.argv, env = process.env, cwd = process.cwd(), wrapperEntryPairs = [], }) {
    const normalizedCurrent = normalizePathCandidate(currentFile, cwd);
    const normalizedArgv1 = normalizePathCandidate(argv[1], cwd);
    if (normalizedCurrent && normalizedArgv1 && normalizedCurrent === normalizedArgv1) {
        return true;
    }
    // PM2 runs the script via an internal wrapper; `argv[1]` points at the wrapper.
    // PM2 exposes the actual script path in `pm_exec_path`.
    const normalizedPmExecPath = normalizePathCandidate(env.pm_exec_path, cwd);
    if (normalizedCurrent && normalizedPmExecPath && normalizedCurrent === normalizedPmExecPath) {
        return true;
    }
    // Optional wrapper->entry mapping for wrapper launchers that import the real entry.
    if (normalizedCurrent && normalizedArgv1 && wrapperEntryPairs.length > 0) {
        const currentBase = node_path_1.default.basename(normalizedCurrent);
        const argvBase = node_path_1.default.basename(normalizedArgv1);
        const matched = wrapperEntryPairs.some(({ wrapperBasename, entryBasename }) => currentBase === entryBasename && argvBase === wrapperBasename);
        if (matched) {
            return true;
        }
    }
    return false;
}
