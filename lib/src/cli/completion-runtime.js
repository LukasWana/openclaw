"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.COMPLETION_SHELLS = void 0;
exports.isCompletionShell = isCompletionShell;
exports.resolveShellFromEnv = resolveShellFromEnv;
exports.resolveCompletionCachePath = resolveCompletionCachePath;
exports.completionCacheExists = completionCacheExists;
exports.isCompletionInstalled = isCompletionInstalled;
exports.usesSlowDynamicCompletion = usesSlowDynamicCompletion;
exports.installCompletion = installCompletion;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
exports.COMPLETION_SHELLS = ["zsh", "bash", "powershell", "fish"];
function isCompletionShell(value) {
    return exports.COMPLETION_SHELLS.includes(value);
}
function resolveShellFromEnv(env = process.env) {
    const shellPath = (0, string_coerce_js_1.normalizeOptionalString)(env.SHELL) ?? "";
    const shellName = shellPath ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.basename(shellPath)) : "";
    if (shellName === "zsh") {
        return "zsh";
    }
    if (shellName === "bash") {
        return "bash";
    }
    if (shellName === "fish") {
        return "fish";
    }
    if (shellName === "pwsh" || shellName === "powershell") {
        return "powershell";
    }
    return "zsh";
}
function sanitizeCompletionBasename(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        return "openclaw";
    }
    return trimmed.replace(/[^a-zA-Z0-9._-]/g, "-");
}
function resolveCompletionCacheDir(env = process.env) {
    const stateDir = (0, paths_js_1.resolveStateDir)(env, node_os_1.default.homedir);
    return node_path_1.default.join(stateDir, "completions");
}
function resolveCompletionCachePath(shell, binName) {
    const basename = sanitizeCompletionBasename(binName);
    const extension = shell === "powershell" ? "ps1" : shell === "fish" ? "fish" : shell === "bash" ? "bash" : "zsh";
    return node_path_1.default.join(resolveCompletionCacheDir(), `${basename}.${extension}`);
}
/** Check if the completion cache file exists for the given shell. */
async function completionCacheExists(shell, binName = "openclaw") {
    const cachePath = resolveCompletionCachePath(shell, binName);
    return (0, utils_js_1.pathExists)(cachePath);
}
function formatCompletionSourceLine(shell, _binName, cachePath) {
    if (shell === "fish") {
        return `source "${cachePath}"`;
    }
    return `source "${cachePath}"`;
}
function isCompletionProfileHeader(line) {
    return line.trim() === "# OpenClaw Completion";
}
function isCompletionProfileLine(line, binName, cachePath) {
    if (line.includes(`${binName} completion`)) {
        return true;
    }
    if (cachePath && line.includes(cachePath)) {
        return true;
    }
    return false;
}
/** Check if a line uses the slow dynamic completion pattern (source <(...)) */
function isSlowDynamicCompletionLine(line, binName) {
    return (line.includes(`<(${binName} completion`) ||
        (line.includes(`${binName} completion`) && line.includes("| source")));
}
function updateCompletionProfile(content, binName, cachePath, sourceLine) {
    const lines = content.split("\n");
    const filtered = [];
    let hadExisting = false;
    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i] ?? "";
        if (isCompletionProfileHeader(line)) {
            hadExisting = true;
            i += 1;
            continue;
        }
        if (isCompletionProfileLine(line, binName, cachePath)) {
            hadExisting = true;
            continue;
        }
        filtered.push(line);
    }
    const trimmed = filtered.join("\n").trimEnd();
    const block = `# OpenClaw Completion\n${sourceLine}`;
    const next = trimmed ? `${trimmed}\n\n${block}\n` : `${block}\n`;
    return { next, changed: next !== content, hadExisting };
}
function getShellProfilePath(shell) {
    const home = process.env.HOME || node_os_1.default.homedir();
    if (shell === "zsh") {
        return node_path_1.default.join(home, ".zshrc");
    }
    if (shell === "bash") {
        return node_path_1.default.join(home, ".bashrc");
    }
    if (shell === "fish") {
        return node_path_1.default.join(home, ".config", "fish", "config.fish");
    }
    if (process.platform === "win32") {
        return node_path_1.default.join(process.env.USERPROFILE || home, "Documents", "PowerShell", "Microsoft.PowerShell_profile.ps1");
    }
    return node_path_1.default.join(home, ".config", "powershell", "Microsoft.PowerShell_profile.ps1");
}
async function isCompletionInstalled(shell, binName = "openclaw") {
    const profilePath = getShellProfilePath(shell);
    if (!(await (0, utils_js_1.pathExists)(profilePath))) {
        return false;
    }
    const cachePathCandidate = resolveCompletionCachePath(shell, binName);
    const cachedPath = (await (0, utils_js_1.pathExists)(cachePathCandidate)) ? cachePathCandidate : null;
    const content = await promises_1.default.readFile(profilePath, "utf-8");
    const lines = content.split("\n");
    return lines.some((line) => isCompletionProfileHeader(line) || isCompletionProfileLine(line, binName, cachedPath));
}
/**
 * Check if the profile uses the slow dynamic completion pattern.
 * Returns true if profile has `source <(openclaw completion ...)` instead of cached file.
 */
async function usesSlowDynamicCompletion(shell, binName = "openclaw") {
    const profilePath = getShellProfilePath(shell);
    if (!(await (0, utils_js_1.pathExists)(profilePath))) {
        return false;
    }
    const cachePath = resolveCompletionCachePath(shell, binName);
    const content = await promises_1.default.readFile(profilePath, "utf-8");
    const lines = content.split("\n");
    for (const line of lines) {
        if (isSlowDynamicCompletionLine(line, binName) && !line.includes(cachePath)) {
            return true;
        }
    }
    return false;
}
async function installCompletion(shell, yes, binName = "openclaw") {
    const home = process.env.HOME || node_os_1.default.homedir();
    let profilePath = "";
    let sourceLine = "";
    const isShellSupported = isCompletionShell(shell);
    if (!isShellSupported) {
        console.error(`Automated installation not supported for ${shell} yet.`);
        return;
    }
    const cachePath = resolveCompletionCachePath(shell, binName);
    const cacheExists = await (0, utils_js_1.pathExists)(cachePath);
    if (!cacheExists) {
        console.error(`Completion cache not found at ${cachePath}. Run \`${binName} completion --write-state\` first.`);
        return;
    }
    if (shell === "zsh") {
        profilePath = node_path_1.default.join(home, ".zshrc");
        sourceLine = formatCompletionSourceLine("zsh", binName, cachePath);
    }
    else if (shell === "bash") {
        profilePath = node_path_1.default.join(home, ".bashrc");
        try {
            await promises_1.default.access(profilePath);
        }
        catch {
            profilePath = node_path_1.default.join(home, ".bash_profile");
        }
        sourceLine = formatCompletionSourceLine("bash", binName, cachePath);
    }
    else if (shell === "fish") {
        profilePath = node_path_1.default.join(home, ".config", "fish", "config.fish");
        sourceLine = formatCompletionSourceLine("fish", binName, cachePath);
    }
    else {
        console.error(`Automated installation not supported for ${shell} yet.`);
        return;
    }
    try {
        try {
            await promises_1.default.access(profilePath);
        }
        catch {
            if (!yes) {
                console.warn(`Profile not found at ${profilePath}. Created a new one.`);
            }
            await promises_1.default.mkdir(node_path_1.default.dirname(profilePath), { recursive: true });
            await promises_1.default.writeFile(profilePath, "", "utf-8");
        }
        const content = await promises_1.default.readFile(profilePath, "utf-8");
        const update = updateCompletionProfile(content, binName, cachePath, sourceLine);
        if (!update.changed) {
            if (!yes) {
                console.log(`Completion already installed in ${profilePath}`);
            }
            return;
        }
        if (!yes) {
            const action = update.hadExisting ? "Updating" : "Installing";
            console.log(`${action} completion in ${profilePath}...`);
        }
        await promises_1.default.writeFile(profilePath, update.next, "utf-8");
        if (!yes) {
            console.log(`Completion installed. Restart your shell or run: source ${profilePath}`);
        }
    }
    catch (err) {
        console.error(`Failed to install completion: ${err}`);
    }
}
