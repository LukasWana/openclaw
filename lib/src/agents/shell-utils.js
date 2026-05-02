"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePowerShellPath = resolvePowerShellPath;
exports.getShellConfig = getShellConfig;
exports.resolveShellFromPath = resolveShellFromPath;
exports.detectRuntimeShell = detectRuntimeShell;
exports.sanitizeBinaryOutput = sanitizeBinaryOutput;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
function resolvePowerShellPath() {
    // Prefer PowerShell 7 when available; PS 5.1 lacks "&&" support.
    const programFiles = process.env.ProgramFiles || process.env.PROGRAMFILES || "C:\\Program Files";
    const pwsh7 = node_path_1.default.join(programFiles, "PowerShell", "7", "pwsh.exe");
    if (node_fs_1.default.existsSync(pwsh7)) {
        return pwsh7;
    }
    const programW6432 = process.env.ProgramW6432;
    if (programW6432 && programW6432 !== programFiles) {
        const pwsh7Alt = node_path_1.default.join(programW6432, "PowerShell", "7", "pwsh.exe");
        if (node_fs_1.default.existsSync(pwsh7Alt)) {
            return pwsh7Alt;
        }
    }
    const pwshInPath = resolveShellFromPath("pwsh");
    if (pwshInPath) {
        return pwshInPath;
    }
    const systemRoot = process.env.SystemRoot || process.env.WINDIR;
    if (systemRoot) {
        const candidate = node_path_1.default.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    return "powershell.exe";
}
function getShellConfig() {
    if (process.platform === "win32") {
        // Use PowerShell instead of cmd.exe on Windows.
        // Problem: Many Windows system utilities (ipconfig, systeminfo, etc.) write
        // directly to the console via WriteConsole API, bypassing stdout pipes.
        // When Node.js spawns cmd.exe with piped stdio, these utilities produce no output.
        // PowerShell properly captures and redirects their output to stdout.
        return {
            shell: resolvePowerShellPath(),
            args: ["-NoProfile", "-NonInteractive", "-Command"],
        };
    }
    const envShell = process.env.SHELL?.trim();
    const shellName = envShell ? node_path_1.default.basename(envShell) : "";
    // Fish rejects common bashisms used by tools, so prefer bash when detected.
    if (shellName === "fish") {
        const bash = resolveShellFromPath("bash");
        if (bash) {
            return { shell: bash, args: ["-c"] };
        }
        const sh = resolveShellFromPath("sh");
        if (sh) {
            return { shell: sh, args: ["-c"] };
        }
    }
    const shell = envShell && envShell.length > 0 ? envShell : "sh";
    return { shell, args: ["-c"] };
}
function resolveShellFromPath(name) {
    const envPath = process.env.PATH ?? "";
    if (!envPath) {
        return undefined;
    }
    const entries = envPath.split(node_path_1.default.delimiter).filter(Boolean);
    for (const entry of entries) {
        const candidate = node_path_1.default.join(entry, name);
        try {
            node_fs_1.default.accessSync(candidate, node_fs_1.default.constants.X_OK);
            return candidate;
        }
        catch {
            // ignore missing or non-executable entries
        }
    }
    return undefined;
}
function normalizeShellName(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        return "";
    }
    return node_path_1.default
        .basename(trimmed)
        .replace(/\.(exe|cmd|bat)$/i, "")
        .replace(/[^a-zA-Z0-9_-]/g, "");
}
function detectRuntimeShell() {
    const overrideShell = process.env.OPENCLAW_SHELL?.trim();
    if (overrideShell) {
        const name = normalizeShellName(overrideShell);
        if (name) {
            return name;
        }
    }
    if (process.platform === "win32") {
        if (process.env.POWERSHELL_DISTRIBUTION_CHANNEL) {
            return "pwsh";
        }
        return "powershell";
    }
    const envShell = process.env.SHELL?.trim();
    if (envShell) {
        const name = normalizeShellName(envShell);
        if (name) {
            return name;
        }
    }
    if (process.env.POWERSHELL_DISTRIBUTION_CHANNEL) {
        return "pwsh";
    }
    if (process.env.BASH_VERSION) {
        return "bash";
    }
    if (process.env.ZSH_VERSION) {
        return "zsh";
    }
    if (process.env.FISH_VERSION) {
        return "fish";
    }
    if (process.env.KSH_VERSION) {
        return "ksh";
    }
    if (process.env.NU_VERSION || process.env.NUSHELL_VERSION) {
        return "nu";
    }
    return undefined;
}
function sanitizeBinaryOutput(text) {
    const scrubbed = text.replace(/[\p{Format}\p{Surrogate}]/gu, "");
    if (!scrubbed) {
        return scrubbed;
    }
    const chunks = [];
    for (const char of scrubbed) {
        const code = char.codePointAt(0);
        if (code == null) {
            continue;
        }
        if (code === 0x09 || code === 0x0a || code === 0x0d) {
            chunks.push(char);
            continue;
        }
        if (code < 0x20) {
            continue;
        }
        chunks.push(char);
    }
    return chunks.join("");
}
