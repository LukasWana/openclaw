"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadShellEnvFallback = loadShellEnvFallback;
exports.shouldEnableShellEnvFallback = shouldEnableShellEnvFallback;
exports.shouldDeferShellEnvFallback = shouldDeferShellEnvFallback;
exports.resolveShellEnvFallbackTimeoutMs = resolveShellEnvFallbackTimeoutMs;
exports.getShellPathFromLoginShell = getShellPathFromLoginShell;
exports.resetShellPathCacheForTests = resetShellPathCacheForTests;
exports.getShellEnvAppliedKeys = getShellEnvAppliedKeys;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const env_js_1 = require("./env.js");
const errors_js_1 = require("./errors.js");
const host_env_security_js_1 = require("./host-env-security.js");
const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAX_BUFFER_BYTES = 2 * 1024 * 1024;
const DEFAULT_SHELL = "/bin/sh";
let lastAppliedKeys = [];
let cachedShellPath;
let cachedEtcShells;
let nextExecCacheId = 1;
const loginShellEnvProbeCache = new Map();
const execCacheIds = new WeakMap();
function resolveShellExecEnv(env) {
    const execEnv = (0, host_env_security_js_1.sanitizeHostExecEnv)({ baseEnv: env });
    // Startup-file resolution must stay pinned to the real user home.
    const home = node_os_1.default.homedir().trim();
    if (home) {
        execEnv.HOME = home;
    }
    else {
        delete execEnv.HOME;
    }
    // Avoid zsh startup-file redirection via env poisoning.
    delete execEnv.ZDOTDIR;
    return execEnv;
}
function resolveTimeoutMs(timeoutMs) {
    if (typeof timeoutMs !== "number" || !Number.isFinite(timeoutMs)) {
        return DEFAULT_TIMEOUT_MS;
    }
    return Math.max(0, timeoutMs);
}
function readEtcShells() {
    if (cachedEtcShells !== undefined) {
        return cachedEtcShells;
    }
    try {
        const raw = node_fs_1.default.readFileSync("/etc/shells", "utf8");
        const entries = raw
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line.length > 0 && !line.startsWith("#") && node_path_1.default.isAbsolute(line));
        cachedEtcShells = new Set(entries);
    }
    catch {
        cachedEtcShells = null;
    }
    return cachedEtcShells;
}
function isTrustedShellPath(shell) {
    if (!node_path_1.default.isAbsolute(shell)) {
        return false;
    }
    const normalized = node_path_1.default.normalize(shell);
    if (normalized !== shell) {
        return false;
    }
    // Primary trust anchor: shell registered in /etc/shells.
    const registeredShells = readEtcShells();
    return registeredShells?.has(shell) === true;
}
function resolveShell(env) {
    const shell = env.SHELL?.trim();
    if (shell && isTrustedShellPath(shell)) {
        return shell;
    }
    return DEFAULT_SHELL;
}
function execLoginShellEnvZero(params) {
    return params.exec(params.shell, ["-l", "-c", "env -0"], {
        encoding: "buffer",
        timeout: params.timeoutMs,
        maxBuffer: DEFAULT_MAX_BUFFER_BYTES,
        env: params.env,
        stdio: ["ignore", "pipe", "pipe"],
    });
}
function parseShellEnv(stdout) {
    const shellEnv = new Map();
    const parts = stdout.toString("utf8").split("\0");
    for (const part of parts) {
        if (!part) {
            continue;
        }
        const eq = part.indexOf("=");
        if (eq <= 0) {
            continue;
        }
        const key = part.slice(0, eq);
        const value = part.slice(eq + 1);
        if (!key) {
            continue;
        }
        shellEnv.set(key, value);
    }
    return shellEnv;
}
function resolveExecCacheId(exec) {
    if (!exec) {
        return "default";
    }
    const key = exec;
    let id = execCacheIds.get(key);
    if (!id) {
        id = nextExecCacheId;
        nextExecCacheId += 1;
        execCacheIds.set(key, id);
    }
    return `exec:${id}`;
}
function createLoginShellEnvCacheKey(params) {
    const startupEnvEntries = Object.entries(params.execEnv)
        .filter(([key]) => {
        if (key === "HOME" ||
            key === "PATH" ||
            key === "TERM" ||
            key === "LANG" ||
            key === "LC_ALL" ||
            key === "LC_CTYPE" ||
            key === "USER" ||
            key === "LOGNAME" ||
            key === "TMPDIR") {
            return true;
        }
        return key.startsWith("XDG_") || key.startsWith("OPENCLAW_");
    })
        .toSorted(([left], [right]) => left.localeCompare(right));
    return JSON.stringify([
        params.shell,
        params.timeoutMs,
        resolveExecCacheId(params.exec),
        startupEnvEntries,
    ]);
}
function probeLoginShellEnv(params) {
    const exec = params.exec ?? node_child_process_1.execFileSync;
    const timeoutMs = resolveTimeoutMs(params.timeoutMs);
    const shell = resolveShell(params.env);
    const execEnv = resolveShellExecEnv(params.env);
    const cacheKey = createLoginShellEnvCacheKey({
        shell,
        timeoutMs,
        exec: params.exec,
        execEnv,
    });
    const cached = loginShellEnvProbeCache.get(cacheKey);
    if (cached) {
        return { ok: true, shellEnv: new Map(cached) };
    }
    try {
        const stdout = execLoginShellEnvZero({ shell, env: execEnv, exec, timeoutMs });
        const shellEnv = parseShellEnv(stdout);
        loginShellEnvProbeCache.set(cacheKey, [...shellEnv.entries()]);
        return { ok: true, shellEnv };
    }
    catch (err) {
        return { ok: false, error: (0, errors_js_1.formatErrorMessage)(err) };
    }
}
function hasExplicitEnvBinding(env, key) {
    return Object.prototype.hasOwnProperty.call(env, key);
}
function loadShellEnvFallback(opts) {
    const logger = opts.logger ?? console;
    if (!opts.enabled) {
        lastAppliedKeys = [];
        return { ok: true, applied: [], skippedReason: "disabled" };
    }
    const hasAnyKey = opts.expectedKeys.some((key) => hasExplicitEnvBinding(opts.env, key));
    if (hasAnyKey) {
        lastAppliedKeys = [];
        return { ok: true, applied: [], skippedReason: "already-has-keys" };
    }
    const probe = probeLoginShellEnv({
        env: opts.env,
        timeoutMs: opts.timeoutMs,
        exec: opts.exec,
    });
    if (!probe.ok) {
        logger.warn(`[openclaw] shell env fallback failed: ${probe.error}`);
        lastAppliedKeys = [];
        return { ok: false, error: probe.error, applied: [] };
    }
    const applied = [];
    for (const key of opts.expectedKeys) {
        if (hasExplicitEnvBinding(opts.env, key)) {
            continue;
        }
        const value = probe.shellEnv.get(key);
        if (!value?.trim()) {
            continue;
        }
        opts.env[key] = value;
        applied.push(key);
    }
    lastAppliedKeys = applied;
    return { ok: true, applied };
}
function shouldEnableShellEnvFallback(env) {
    return (0, env_js_1.isTruthyEnvValue)(env.OPENCLAW_LOAD_SHELL_ENV);
}
function shouldDeferShellEnvFallback(env) {
    return (0, env_js_1.isTruthyEnvValue)(env.OPENCLAW_DEFER_SHELL_ENV_FALLBACK);
}
function resolveShellEnvFallbackTimeoutMs(env) {
    const raw = env.OPENCLAW_SHELL_ENV_TIMEOUT_MS?.trim();
    if (!raw) {
        return DEFAULT_TIMEOUT_MS;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) {
        return DEFAULT_TIMEOUT_MS;
    }
    return Math.max(0, parsed);
}
function getShellPathFromLoginShell(opts) {
    if (cachedShellPath !== undefined) {
        return cachedShellPath;
    }
    const platform = opts.platform ?? process.platform;
    if (platform === "win32") {
        cachedShellPath = null;
        return cachedShellPath;
    }
    const probe = probeLoginShellEnv({
        env: opts.env,
        timeoutMs: opts.timeoutMs,
        exec: opts.exec,
    });
    if (!probe.ok) {
        cachedShellPath = null;
        return cachedShellPath;
    }
    const shellPath = probe.shellEnv.get("PATH")?.trim();
    cachedShellPath = shellPath && shellPath.length > 0 ? shellPath : null;
    return cachedShellPath;
}
function resetShellPathCacheForTests() {
    cachedShellPath = undefined;
    cachedEtcShells = undefined;
    loginShellEnvProbeCache.clear();
    nextExecCacheId = 1;
}
function getShellEnvAppliedKeys() {
    return [...lastAppliedKeys];
}
