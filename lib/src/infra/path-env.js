"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureOpenClawCliOnPath = ensureOpenClawCliOnPath;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const brew_js_1 = require("./brew.js");
const env_js_1 = require("./env.js");
function isExecutable(filePath) {
    try {
        node_fs_1.default.accessSync(filePath, node_fs_1.default.constants.X_OK);
        return true;
    }
    catch {
        return false;
    }
}
function isDirectory(dirPath) {
    try {
        return node_fs_1.default.statSync(dirPath).isDirectory();
    }
    catch {
        return false;
    }
}
function mergePath(params) {
    const partsExisting = params.existing
        .split(node_path_1.default.delimiter)
        .map((part) => part.trim())
        .filter(Boolean);
    const partsPrepend = (params.prepend ?? []).map((part) => part.trim()).filter(Boolean);
    const partsAppend = (params.append ?? []).map((part) => part.trim()).filter(Boolean);
    const seen = new Set();
    const merged = [];
    for (const part of [...partsPrepend, ...partsExisting, ...partsAppend]) {
        if (!seen.has(part)) {
            seen.add(part);
            merged.push(part);
        }
    }
    return merged.join(node_path_1.default.delimiter);
}
function candidateBinDirs(opts) {
    const execPath = opts.execPath ?? process.execPath;
    const cwd = opts.cwd ?? process.cwd();
    const homeDir = opts.homeDir ?? node_os_1.default.homedir();
    const platform = opts.platform ?? process.platform;
    const prepend = [];
    const append = [];
    // Keep the active runtime directory ahead of PATH hardening so shebang-based
    // subprocesses keep using the same Node/Bun the current OpenClaw process is on.
    try {
        const execDir = node_path_1.default.dirname(execPath);
        if (isExecutable(execPath)) {
            prepend.push(execDir);
        }
    }
    catch {
        // ignore
    }
    // Bundled macOS app: `openclaw` lives next to the executable (process.execPath).
    try {
        const execDir = node_path_1.default.dirname(execPath);
        const siblingCli = node_path_1.default.join(execDir, "openclaw");
        if (isExecutable(siblingCli)) {
            prepend.push(execDir);
        }
    }
    catch {
        // ignore
    }
    // Project-local installs are a common repo-based attack vector (bin hijacking). Keep this
    // disabled by default; if an operator explicitly enables it, only append (never prepend).
    const allowProjectLocalBin = opts.allowProjectLocalBin === true ||
        (0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_ALLOW_PROJECT_LOCAL_BIN);
    if (allowProjectLocalBin) {
        const localBinDir = node_path_1.default.join(cwd, "node_modules", ".bin");
        if (isExecutable(node_path_1.default.join(localBinDir, "openclaw"))) {
            append.push(localBinDir);
        }
    }
    // Only immutable OS directories go in prepend so they take priority over
    // user-writable locations, preventing PATH hijack of system binaries.
    prepend.push("/usr/bin", "/bin");
    // User-writable / package-manager directories are appended so they never
    // shadow trusted OS binaries.
    // This includes Brew/Homebrew dirs, which are useful for finding `openclaw`
    // in launchd/minimal environments but must not be treated as trusted.
    append.push(...(0, brew_js_1.resolveBrewPathDirs)({ homeDir }));
    const miseDataDir = process.env.MISE_DATA_DIR ?? node_path_1.default.join(homeDir, ".local", "share", "mise");
    const miseShims = node_path_1.default.join(miseDataDir, "shims");
    if (isDirectory(miseShims)) {
        append.push(miseShims);
    }
    if (platform === "darwin") {
        append.push(node_path_1.default.join(homeDir, "Library", "pnpm"));
    }
    if (process.env.XDG_BIN_HOME) {
        append.push(process.env.XDG_BIN_HOME);
    }
    append.push(node_path_1.default.join(homeDir, ".local", "bin"));
    append.push(node_path_1.default.join(homeDir, ".local", "share", "pnpm"));
    append.push(node_path_1.default.join(homeDir, ".bun", "bin"));
    append.push(node_path_1.default.join(homeDir, ".yarn", "bin"));
    return { prepend: prepend.filter(isDirectory), append: append.filter(isDirectory) };
}
/**
 * Best-effort PATH bootstrap so skills that require the `openclaw` CLI can run
 * under launchd/minimal environments (and inside the macOS app bundle).
 */
function ensureOpenClawCliOnPath(opts = {}) {
    if ((0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_PATH_BOOTSTRAPPED)) {
        return;
    }
    process.env.OPENCLAW_PATH_BOOTSTRAPPED = "1";
    const existing = opts.pathEnv ?? process.env.PATH ?? "";
    const { prepend, append } = candidateBinDirs(opts);
    if (prepend.length === 0 && append.length === 0) {
        return;
    }
    const merged = mergePath({ existing, prepend, append });
    if (merged) {
        process.env.PATH = merged;
    }
}
