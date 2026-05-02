"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildSandboxEnv = buildSandboxEnv;
exports.coerceEnv = coerceEnv;
exports.buildDockerExecArgs = buildDockerExecArgs;
exports.resolveSandboxWorkdir = resolveSandboxWorkdir;
exports.resolveWorkdir = resolveWorkdir;
exports.clampWithDefault = clampWithDefault;
exports.readEnvInt = readEnvInt;
exports.chunkString = chunkString;
exports.truncateMiddle = truncateMiddle;
exports.sliceLogLines = sliceLogLines;
exports.deriveSessionName = deriveSessionName;
exports.pad = pad;
const node_fs_1 = require("node:fs");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = require("node:os");
const node_path_1 = __importDefault(require("node:path"));
const utils_js_1 = require("../utils.js");
const sandbox_paths_js_1 = require("./sandbox-paths.js");
const CHUNK_LIMIT = 8 * 1024;
function buildSandboxEnv(params) {
    const env = {
        PATH: params.defaultPath,
        HOME: params.containerWorkdir,
    };
    for (const [key, value] of Object.entries(params.sandboxEnv ?? {})) {
        env[key] = value;
    }
    for (const [key, value] of Object.entries(params.paramsEnv ?? {})) {
        env[key] = value;
    }
    return env;
}
function coerceEnv(env) {
    const record = {};
    if (!env) {
        return record;
    }
    for (const [key, value] of Object.entries(env)) {
        if (typeof value === "string") {
            record[key] = value;
        }
    }
    return record;
}
function buildDockerExecArgs(params) {
    const args = ["exec", "-i"];
    if (params.tty) {
        args.push("-t");
    }
    if (params.workdir) {
        args.push("-w", params.workdir);
    }
    for (const [key, value] of Object.entries(params.env)) {
        // Skip PATH — passing a host PATH (e.g. Windows paths) via -e poisons
        // Docker's executable lookup, causing "sh: not found" on Windows hosts.
        // PATH is handled separately via OPENCLAW_PREPEND_PATH below.
        if (key === "PATH") {
            continue;
        }
        args.push("-e", `${key}=${value}`);
    }
    const hasCustomPath = typeof params.env.PATH === "string" && params.env.PATH.length > 0;
    if (hasCustomPath) {
        // Avoid interpolating PATH into the shell command; pass it via env instead.
        args.push("-e", `OPENCLAW_PREPEND_PATH=${params.env.PATH}`);
    }
    // Login shell (-l) sources /etc/profile which resets PATH to a minimal set,
    // overriding both Docker ENV and -e PATH=... environment variables.
    // Prepend custom PATH after profile sourcing to ensure custom tools are accessible
    // while preserving system paths that /etc/profile may have added.
    const pathExport = hasCustomPath
        ? 'export PATH="${OPENCLAW_PREPEND_PATH}:$PATH"; unset OPENCLAW_PREPEND_PATH; '
        : "";
    // Use absolute path for sh to avoid dependency on PATH resolution during exec.
    args.push(params.containerName, "/bin/sh", "-lc", `${pathExport}${params.command}`);
    return args;
}
async function resolveSandboxWorkdir(params) {
    const fallback = params.sandbox.workspaceDir;
    const mappedHostWorkdir = mapContainerWorkdirToHost({
        workdir: params.workdir,
        sandbox: params.sandbox,
    });
    const candidateWorkdir = mappedHostWorkdir ?? params.workdir;
    try {
        const resolved = await (0, sandbox_paths_js_1.assertSandboxPath)({
            filePath: candidateWorkdir,
            cwd: process.cwd(),
            root: params.sandbox.workspaceDir,
        });
        const stats = await promises_1.default.stat(resolved.resolved);
        if (!stats.isDirectory()) {
            throw new Error("workdir is not a directory");
        }
        const relative = resolved.relative
            ? resolved.relative.split(node_path_1.default.sep).join(node_path_1.default.posix.sep)
            : "";
        const containerWorkdir = relative
            ? node_path_1.default.posix.join(params.sandbox.containerWorkdir, relative)
            : params.sandbox.containerWorkdir;
        return { hostWorkdir: resolved.resolved, containerWorkdir };
    }
    catch {
        params.warnings.push(`Warning: workdir "${params.workdir}" is unavailable; using "${fallback}".`);
        return {
            hostWorkdir: fallback,
            containerWorkdir: params.sandbox.containerWorkdir,
        };
    }
}
function mapContainerWorkdirToHost(params) {
    const workdir = normalizeContainerPath(params.workdir);
    const containerRoot = normalizeContainerPath(params.sandbox.containerWorkdir);
    if (containerRoot === ".") {
        return undefined;
    }
    if (workdir === containerRoot) {
        return node_path_1.default.resolve(params.sandbox.workspaceDir);
    }
    if (!workdir.startsWith(`${containerRoot}/`)) {
        return undefined;
    }
    const rel = workdir
        .slice(containerRoot.length + 1)
        .split("/")
        .filter(Boolean);
    return node_path_1.default.resolve(params.sandbox.workspaceDir, ...rel);
}
function normalizeContainerPath(input) {
    const normalized = input.trim().replace(/\\/g, "/");
    if (!normalized) {
        return ".";
    }
    return node_path_1.default.posix.normalize(normalized);
}
function resolveWorkdir(workdir, warnings) {
    const current = safeCwd();
    const fallback = current ?? (0, node_os_1.homedir)();
    try {
        const stats = (0, node_fs_1.statSync)(workdir);
        if (stats.isDirectory()) {
            return workdir;
        }
    }
    catch {
        // ignore, fallback below
    }
    warnings.push(`Warning: workdir "${workdir}" is unavailable; using "${fallback}".`);
    return fallback;
}
function safeCwd() {
    try {
        const cwd = process.cwd();
        return (0, node_fs_1.existsSync)(cwd) ? cwd : null;
    }
    catch {
        return null;
    }
}
/**
 * Clamp a number within min/max bounds, using defaultValue if undefined or NaN.
 */
function clampWithDefault(value, defaultValue, min, max) {
    if (value === undefined || Number.isNaN(value)) {
        return defaultValue;
    }
    return Math.min(Math.max(value, min), max);
}
function readEnvInt(key) {
    const raw = process.env[key];
    if (!raw) {
        return undefined;
    }
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : undefined;
}
function chunkString(input, limit = CHUNK_LIMIT) {
    const chunks = [];
    for (let i = 0; i < input.length; i += limit) {
        chunks.push(input.slice(i, i + limit));
    }
    return chunks;
}
function truncateMiddle(str, max) {
    if (str.length <= max) {
        return str;
    }
    const half = Math.floor((max - 3) / 2);
    return `${(0, utils_js_1.sliceUtf16Safe)(str, 0, half)}...${(0, utils_js_1.sliceUtf16Safe)(str, -half)}`;
}
function sliceLogLines(text, offset, limit) {
    if (!text) {
        return { slice: "", totalLines: 0, totalChars: 0 };
    }
    const normalized = text.replace(/\r\n/g, "\n");
    const lines = normalized.split("\n");
    if (lines.length > 0 && lines[lines.length - 1] === "") {
        lines.pop();
    }
    const totalLines = lines.length;
    const totalChars = text.length;
    let start = typeof offset === "number" && Number.isFinite(offset) ? Math.max(0, Math.floor(offset)) : 0;
    if (limit !== undefined && offset === undefined) {
        const tailCount = Math.max(0, Math.floor(limit));
        start = Math.max(totalLines - tailCount, 0);
    }
    const end = typeof limit === "number" && Number.isFinite(limit)
        ? start + Math.max(0, Math.floor(limit))
        : undefined;
    return { slice: lines.slice(start, end).join("\n"), totalLines, totalChars };
}
function deriveSessionName(command) {
    const tokens = tokenizeCommand(command);
    if (tokens.length === 0) {
        return undefined;
    }
    const verb = tokens[0];
    let target = tokens.slice(1).find((t) => !t.startsWith("-"));
    if (!target) {
        target = tokens[1];
    }
    if (!target) {
        return verb;
    }
    const cleaned = truncateMiddle(stripQuotes(target), 48);
    return `${stripQuotes(verb)} ${cleaned}`;
}
function tokenizeCommand(command) {
    const matches = command.match(/(?:[^\s"']+|"(?:\\.|[^"])*"|'(?:\\.|[^'])*')+/g) ?? [];
    return matches.map((token) => stripQuotes(token)).filter(Boolean);
}
function stripQuotes(value) {
    const trimmed = value.trim();
    if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        return trimmed.slice(1, -1);
    }
    return trimmed;
}
function pad(str, width) {
    if (str.length >= width) {
        return str;
    }
    return str + " ".repeat(width - str.length);
}
