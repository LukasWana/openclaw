"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatBonjourInstanceName = formatBonjourInstanceName;
exports.resolveBonjourCliPath = resolveBonjourCliPath;
exports.resolveTailnetDnsHint = resolveTailnetDnsHint;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const tailscale_js_1 = require("../infra/tailscale.js");
const exec_js_1 = require("../process/exec.js");
function formatBonjourInstanceName(displayName) {
    const trimmed = displayName.trim();
    if (!trimmed) {
        return "OpenClaw";
    }
    if (/openclaw/i.test(trimmed)) {
        return trimmed;
    }
    return `${trimmed} (OpenClaw)`;
}
function resolveBonjourCliPath(opts = {}) {
    const env = opts.env ?? process.env;
    const envPath = env.OPENCLAW_CLI_PATH?.trim();
    if (envPath) {
        return envPath;
    }
    const statSync = opts.statSync ?? node_fs_1.default.statSync;
    const isFile = (candidate) => {
        try {
            return statSync(candidate).isFile();
        }
        catch {
            return false;
        }
    };
    const execPath = opts.execPath ?? process.execPath;
    const execDir = node_path_1.default.dirname(execPath);
    const siblingCli = node_path_1.default.join(execDir, "openclaw");
    if (isFile(siblingCli)) {
        return siblingCli;
    }
    const argv = opts.argv ?? process.argv;
    const argvPath = argv[1];
    if (argvPath && isFile(argvPath)) {
        return argvPath;
    }
    const cwd = opts.cwd ?? process.cwd();
    const distCli = node_path_1.default.join(cwd, "dist", "index.js");
    if (isFile(distCli)) {
        return distCli;
    }
    const binCli = node_path_1.default.join(cwd, "bin", "openclaw");
    if (isFile(binCli)) {
        return binCli;
    }
    return undefined;
}
async function resolveTailnetDnsHint(opts) {
    const env = opts?.env ?? process.env;
    const envRaw = env.OPENCLAW_TAILNET_DNS?.trim();
    const envValue = envRaw && envRaw.length > 0 ? envRaw.replace(/\.$/, "") : "";
    if (envValue) {
        return envValue;
    }
    if (opts?.enabled === false) {
        return undefined;
    }
    const exec = opts?.exec ??
        ((command, args) => (0, exec_js_1.runExec)(command, args, { timeoutMs: 1500, maxBuffer: 200000 }));
    try {
        return await (0, tailscale_js_1.getTailnetHostname)(exec);
    }
    catch {
        return undefined;
    }
}
