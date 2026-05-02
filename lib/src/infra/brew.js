"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBrewPathDirs = resolveBrewPathDirs;
exports.resolveBrewExecutable = resolveBrewExecutable;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
function isExecutable(filePath) {
    try {
        node_fs_1.default.accessSync(filePath, node_fs_1.default.constants.X_OK);
        return true;
    }
    catch {
        return false;
    }
}
function normalizePathValue(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
}
function resolveBrewPathDirs(opts) {
    const homeDir = opts?.homeDir ?? node_os_1.default.homedir();
    const env = opts?.env ?? process.env;
    const dirs = [];
    const prefix = normalizePathValue(env.HOMEBREW_PREFIX);
    if (prefix) {
        dirs.push(node_path_1.default.join(prefix, "bin"), node_path_1.default.join(prefix, "sbin"));
    }
    // Linuxbrew defaults.
    dirs.push(node_path_1.default.join(homeDir, ".linuxbrew", "bin"));
    dirs.push(node_path_1.default.join(homeDir, ".linuxbrew", "sbin"));
    dirs.push("/home/linuxbrew/.linuxbrew/bin", "/home/linuxbrew/.linuxbrew/sbin");
    // macOS defaults (also used by some Linux setups).
    dirs.push("/opt/homebrew/bin", "/usr/local/bin");
    return dirs;
}
function resolveBrewExecutable(opts) {
    const homeDir = opts?.homeDir ?? node_os_1.default.homedir();
    const env = opts?.env ?? process.env;
    const candidates = [];
    const brewFile = normalizePathValue(env.HOMEBREW_BREW_FILE);
    if (brewFile) {
        candidates.push(brewFile);
    }
    const prefix = normalizePathValue(env.HOMEBREW_PREFIX);
    if (prefix) {
        candidates.push(node_path_1.default.join(prefix, "bin", "brew"));
    }
    // Linuxbrew defaults.
    candidates.push(node_path_1.default.join(homeDir, ".linuxbrew", "bin", "brew"));
    candidates.push("/home/linuxbrew/.linuxbrew/bin/brew");
    // macOS defaults.
    candidates.push("/opt/homebrew/bin/brew", "/usr/local/bin/brew");
    for (const candidate of candidates) {
        if (isExecutable(candidate)) {
            return candidate;
        }
    }
    return undefined;
}
