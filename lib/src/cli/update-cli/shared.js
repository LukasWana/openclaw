"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readPackageVersion = exports.readPackageName = exports.DEFAULT_PACKAGE_NAME = void 0;
exports.parseTimeoutMsOrExit = parseTimeoutMsOrExit;
exports.normalizeTag = normalizeTag;
exports.normalizeVersionTag = normalizeVersionTag;
exports.resolveTargetVersion = resolveTargetVersion;
exports.isGitCheckout = isGitCheckout;
exports.isCorePackage = isCorePackage;
exports.isEmptyDir = isEmptyDir;
exports.resolveGitInstallDir = resolveGitInstallDir;
exports.resolveNodeRunner = resolveNodeRunner;
exports.resolveUpdateRoot = resolveUpdateRoot;
exports.runUpdateStep = runUpdateStep;
exports.ensureGitCheckout = ensureGitCheckout;
exports.resolveGlobalManager = resolveGlobalManager;
exports.tryWriteCompletionCache = tryWriteCompletionCache;
exports.createGlobalCommandRunner = createGlobalCommandRunner;
const node_child_process_1 = require("node:child_process");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const openclaw_root_js_1 = require("../../infra/openclaw-root.js");
const package_json_js_1 = require("../../infra/package-json.js");
Object.defineProperty(exports, "readPackageName", { enumerable: true, get: function () { return package_json_js_1.readPackageName; } });
Object.defineProperty(exports, "readPackageVersion", { enumerable: true, get: function () { return package_json_js_1.readPackageVersion; } });
const package_tag_js_1 = require("../../infra/package-tag.js");
const restart_sentinel_js_1 = require("../../infra/restart-sentinel.js");
const runtime_guard_js_1 = require("../../infra/runtime-guard.js");
const update_check_js_1 = require("../../infra/update-check.js");
const update_global_js_1 = require("../../infra/update-global.js");
const exec_js_1 = require("../../process/exec.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const theme_js_1 = require("../../terminal/theme.js");
const utils_js_1 = require("../../utils.js");
const INVALID_TIMEOUT_ERROR = "--timeout must be a positive integer (seconds)";
function parseTimeoutMsOrExit(timeout) {
    const timeoutMs = timeout ? Number.parseInt(timeout, 10) * 1000 : undefined;
    if (timeoutMs !== undefined && (Number.isNaN(timeoutMs) || timeoutMs <= 0)) {
        runtime_js_1.defaultRuntime.error(INVALID_TIMEOUT_ERROR);
        runtime_js_1.defaultRuntime.exit(1);
        return null;
    }
    return timeoutMs;
}
const OPENCLAW_REPO_URL = "https://github.com/openclaw/openclaw.git";
const MAX_LOG_CHARS = 8000;
exports.DEFAULT_PACKAGE_NAME = "openclaw";
const CORE_PACKAGE_NAMES = new Set([exports.DEFAULT_PACKAGE_NAME]);
function normalizeTag(value) {
    return (0, package_tag_js_1.normalizePackageTagInput)(value, ["openclaw", exports.DEFAULT_PACKAGE_NAME]);
}
function normalizeVersionTag(tag) {
    const trimmed = tag.trim();
    if (!trimmed) {
        return null;
    }
    const cleaned = trimmed.startsWith("v") ? trimmed.slice(1) : trimmed;
    return (0, runtime_guard_js_1.parseSemver)(cleaned) ? cleaned : null;
}
async function resolveTargetVersion(tag, timeoutMs) {
    if (!(0, update_global_js_1.canResolveRegistryVersionForPackageTarget)(tag)) {
        return null;
    }
    const direct = normalizeVersionTag(tag);
    if (direct) {
        return direct;
    }
    const res = await (0, update_check_js_1.fetchNpmTagVersion)({ tag, timeoutMs });
    return res.version ?? null;
}
async function isGitCheckout(root) {
    try {
        await promises_1.default.stat(node_path_1.default.join(root, ".git"));
        return true;
    }
    catch {
        return false;
    }
}
async function isCorePackage(root) {
    const name = await (0, package_json_js_1.readPackageName)(root);
    return Boolean(name && CORE_PACKAGE_NAMES.has(name));
}
async function isEmptyDir(targetPath) {
    try {
        const entries = await promises_1.default.readdir(targetPath);
        return entries.length === 0;
    }
    catch {
        return false;
    }
}
function resolveGitInstallDir() {
    const override = process.env.OPENCLAW_GIT_DIR?.trim();
    if (override) {
        return node_path_1.default.resolve(override);
    }
    return resolveDefaultGitDir();
}
function resolveDefaultGitDir() {
    const home = node_os_1.default.homedir();
    if (home.startsWith("/")) {
        return node_path_1.default.posix.join(home, "openclaw");
    }
    return node_path_1.default.join(home, "openclaw");
}
function resolveNodeRunner() {
    const base = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.basename(process.execPath));
    if (base === "node" || base === "node.exe") {
        return process.execPath;
    }
    return "node";
}
async function resolveUpdateRoot() {
    return ((await (0, openclaw_root_js_1.resolveOpenClawPackageRoot)({
        moduleUrl: import.meta.url,
        argv1: process.argv[1],
        cwd: process.cwd(),
    })) ?? process.cwd());
}
async function runUpdateStep(params) {
    const command = params.argv.join(" ");
    params.progress?.onStepStart?.({
        name: params.name,
        command,
        index: 0,
        total: 0,
    });
    const started = Date.now();
    const res = await (0, exec_js_1.runCommandWithTimeout)(params.argv, {
        cwd: params.cwd,
        env: params.env,
        timeoutMs: params.timeoutMs,
    });
    const durationMs = Date.now() - started;
    const stderrTail = (0, restart_sentinel_js_1.trimLogTail)(res.stderr, MAX_LOG_CHARS);
    params.progress?.onStepComplete?.({
        name: params.name,
        command,
        index: 0,
        total: 0,
        durationMs,
        exitCode: res.code,
        stderrTail,
    });
    return {
        name: params.name,
        command,
        cwd: params.cwd ?? process.cwd(),
        durationMs,
        exitCode: res.code,
        stdoutTail: (0, restart_sentinel_js_1.trimLogTail)(res.stdout, MAX_LOG_CHARS),
        stderrTail,
    };
}
async function ensureGitCheckout(params) {
    const gitEnv = params.env ?? (await (0, update_global_js_1.createGlobalInstallEnv)());
    const dirExists = await (0, utils_js_1.pathExists)(params.dir);
    if (!dirExists) {
        return await runUpdateStep({
            name: "git clone",
            argv: ["git", "clone", OPENCLAW_REPO_URL, params.dir],
            env: gitEnv,
            timeoutMs: params.timeoutMs,
            progress: params.progress,
        });
    }
    if (!(await isGitCheckout(params.dir))) {
        const empty = await isEmptyDir(params.dir);
        if (!empty) {
            throw new Error(`OPENCLAW_GIT_DIR points at a non-git directory: ${params.dir}. Set OPENCLAW_GIT_DIR to an empty folder or an openclaw checkout.`);
        }
        return await runUpdateStep({
            name: "git clone",
            argv: ["git", "clone", OPENCLAW_REPO_URL, params.dir],
            cwd: params.dir,
            env: gitEnv,
            timeoutMs: params.timeoutMs,
            progress: params.progress,
        });
    }
    if (!(await isCorePackage(params.dir))) {
        throw new Error(`OPENCLAW_GIT_DIR does not look like a core checkout: ${params.dir}.`);
    }
    return null;
}
async function resolveGlobalManager(params) {
    const runCommand = createGlobalCommandRunner();
    if (params.installKind === "package") {
        const detected = await (0, update_global_js_1.detectGlobalInstallManagerForRoot)(runCommand, params.root, params.timeoutMs);
        if (detected) {
            return detected;
        }
    }
    const byPresence = await (0, update_global_js_1.detectGlobalInstallManagerByPresence)(runCommand, params.timeoutMs);
    return byPresence ?? "npm";
}
async function tryWriteCompletionCache(root, jsonMode) {
    const binPath = node_path_1.default.join(root, "openclaw.mjs");
    if (!(await (0, utils_js_1.pathExists)(binPath))) {
        return;
    }
    const result = (0, node_child_process_1.spawnSync)(resolveNodeRunner(), [binPath, "completion", "--write-state"], {
        cwd: root,
        env: process.env,
        encoding: "utf-8",
    });
    if (result.error) {
        if (!jsonMode) {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(`Completion cache update failed: ${String(result.error)}`));
        }
        return;
    }
    if (result.status !== 0 && !jsonMode) {
        const stderr = (result.stderr ?? "").trim();
        const detail = stderr ? ` (${stderr})` : "";
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(`Completion cache update failed${detail}.`));
    }
}
function createGlobalCommandRunner() {
    return async (argv, options) => {
        const res = await (0, exec_js_1.runCommandWithTimeout)(argv, options);
        return { stdout: res.stdout, stderr: res.stderr, code: res.code };
    };
}
