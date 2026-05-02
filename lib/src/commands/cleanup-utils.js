"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectWorkspaceDirs = collectWorkspaceDirs;
exports.buildCleanupPlan = buildCleanupPlan;
exports.isPathWithin = isPathWithin;
exports.removePath = removePath;
exports.removeStateAndLinkedPaths = removeStateAndLinkedPaths;
exports.removeWorkspaceDirs = removeWorkspaceDirs;
exports.listAgentSessionDirs = listAgentSessionDirs;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const workspace_js_1 = require("../agents/workspace.js");
const utils_js_1 = require("../utils.js");
function collectWorkspaceDirs(cfg) {
    const dirs = new Set();
    const defaults = cfg?.agents?.defaults;
    if (typeof defaults?.workspace === "string" && defaults.workspace.trim()) {
        dirs.add((0, utils_js_1.resolveUserPath)(defaults.workspace));
    }
    const list = Array.isArray(cfg?.agents?.list) ? cfg?.agents?.list : [];
    for (const agent of list) {
        const workspace = agent.workspace;
        if (typeof workspace === "string" && workspace.trim()) {
            dirs.add((0, utils_js_1.resolveUserPath)(workspace));
        }
    }
    if (dirs.size === 0) {
        dirs.add((0, workspace_js_1.resolveDefaultAgentWorkspaceDir)());
    }
    return [...dirs];
}
function buildCleanupPlan(params) {
    return {
        configInsideState: isPathWithin(params.configPath, params.stateDir),
        oauthInsideState: isPathWithin(params.oauthDir, params.stateDir),
        workspaceDirs: collectWorkspaceDirs(params.cfg),
    };
}
function isPathWithin(child, parent) {
    const relative = node_path_1.default.relative(parent, child);
    return relative === "" || (!relative.startsWith("..") && !node_path_1.default.isAbsolute(relative));
}
function isUnsafeRemovalTarget(target) {
    if (!target.trim()) {
        return true;
    }
    const resolved = node_path_1.default.resolve(target);
    const root = node_path_1.default.parse(resolved).root;
    if (resolved === root) {
        return true;
    }
    const home = (0, utils_js_1.resolveHomeDir)();
    if (home && resolved === node_path_1.default.resolve(home)) {
        return true;
    }
    return false;
}
async function removePath(target, runtime, opts) {
    if (!target?.trim()) {
        return { ok: false, skipped: true };
    }
    const resolved = node_path_1.default.resolve(target);
    const label = opts?.label ?? resolved;
    const displayLabel = (0, utils_js_1.shortenHomeInString)(label);
    if (isUnsafeRemovalTarget(resolved)) {
        runtime.error(`Refusing to remove unsafe path: ${displayLabel}`);
        return { ok: false };
    }
    if (opts?.dryRun) {
        runtime.log(`[dry-run] remove ${displayLabel}`);
        return { ok: true, skipped: true };
    }
    try {
        await promises_1.default.rm(resolved, { recursive: true, force: true });
        runtime.log(`Removed ${displayLabel}`);
        return { ok: true };
    }
    catch (err) {
        runtime.error(`Failed to remove ${displayLabel}: ${String(err)}`);
        return { ok: false };
    }
}
async function removeStateAndLinkedPaths(cleanup, runtime, opts) {
    await removePath(cleanup.stateDir, runtime, {
        dryRun: opts?.dryRun,
        label: cleanup.stateDir,
    });
    if (!cleanup.configInsideState) {
        await removePath(cleanup.configPath, runtime, {
            dryRun: opts?.dryRun,
            label: cleanup.configPath,
        });
    }
    if (!cleanup.oauthInsideState) {
        await removePath(cleanup.oauthDir, runtime, {
            dryRun: opts?.dryRun,
            label: cleanup.oauthDir,
        });
    }
}
async function removeWorkspaceDirs(workspaceDirs, runtime, opts) {
    for (const workspace of workspaceDirs) {
        await removePath(workspace, runtime, {
            dryRun: opts?.dryRun,
            label: workspace,
        });
    }
}
async function listAgentSessionDirs(stateDir) {
    const root = node_path_1.default.join(stateDir, "agents");
    try {
        const entries = await promises_1.default.readdir(root, { withFileTypes: true });
        return entries
            .filter((entry) => entry.isDirectory())
            .map((entry) => node_path_1.default.join(root, entry.name, "sessions"));
    }
    catch {
        return [];
    }
}
