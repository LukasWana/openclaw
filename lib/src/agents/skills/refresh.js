"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_SKILLS_WATCH_IGNORED = exports.shouldRefreshSnapshotForVersion = exports.registerSkillsChangeListener = exports.getSkillsSnapshotVersion = exports.bumpSkillsSnapshotVersion = void 0;
exports.ensureSkillsWatcher = ensureSkillsWatcher;
exports.resetSkillsRefreshForTest = resetSkillsRefreshForTest;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const chokidar_1 = __importDefault(require("chokidar"));
const subsystem_js_1 = require("../../logging/subsystem.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const plugin_skills_js_1 = require("./plugin-skills.js");
const refresh_state_js_1 = require("./refresh-state.js");
var refresh_state_js_2 = require("./refresh-state.js");
Object.defineProperty(exports, "bumpSkillsSnapshotVersion", { enumerable: true, get: function () { return refresh_state_js_2.bumpSkillsSnapshotVersion; } });
Object.defineProperty(exports, "getSkillsSnapshotVersion", { enumerable: true, get: function () { return refresh_state_js_2.getSkillsSnapshotVersion; } });
Object.defineProperty(exports, "registerSkillsChangeListener", { enumerable: true, get: function () { return refresh_state_js_2.registerSkillsChangeListener; } });
Object.defineProperty(exports, "shouldRefreshSnapshotForVersion", { enumerable: true, get: function () { return refresh_state_js_2.shouldRefreshSnapshotForVersion; } });
const log = (0, subsystem_js_1.createSubsystemLogger)("gateway/skills");
const watchers = new Map();
(0, refresh_state_js_1.setSkillsChangeListenerErrorHandler)((err) => {
    log.warn(`skills change listener failed: ${String(err)}`);
});
exports.DEFAULT_SKILLS_WATCH_IGNORED = [
    /(^|[\\/])\.git([\\/]|$)/,
    /(^|[\\/])node_modules([\\/]|$)/,
    /(^|[\\/])dist([\\/]|$)/,
    // Python virtual environments and caches
    /(^|[\\/])\.venv([\\/]|$)/,
    /(^|[\\/])venv([\\/]|$)/,
    /(^|[\\/])__pycache__([\\/]|$)/,
    /(^|[\\/])\.mypy_cache([\\/]|$)/,
    /(^|[\\/])\.pytest_cache([\\/]|$)/,
    // Build artifacts and caches
    /(^|[\\/])build([\\/]|$)/,
    /(^|[\\/])\.cache([\\/]|$)/,
];
function resolveWatchPaths(workspaceDir, config) {
    const paths = [];
    if (workspaceDir.trim()) {
        paths.push(node_path_1.default.join(workspaceDir, "skills"));
        paths.push(node_path_1.default.join(workspaceDir, ".agents", "skills"));
    }
    paths.push(node_path_1.default.join(utils_js_1.CONFIG_DIR, "skills"));
    paths.push(node_path_1.default.join(node_os_1.default.homedir(), ".agents", "skills"));
    const extraDirsRaw = config?.skills?.load?.extraDirs ?? [];
    const extraDirs = extraDirsRaw
        .map((d) => (0, string_coerce_js_1.normalizeOptionalString)(d) ?? "")
        .filter(Boolean)
        .map((dir) => (0, utils_js_1.resolveUserPath)(dir));
    paths.push(...extraDirs);
    const pluginSkillDirs = (0, plugin_skills_js_1.resolvePluginSkillDirs)({ workspaceDir, config });
    paths.push(...pluginSkillDirs);
    return paths;
}
function toWatchGlobRoot(raw) {
    // Chokidar treats globs as POSIX-ish patterns. Normalize Windows separators
    // so `*` works consistently across platforms.
    return raw.replaceAll("\\", "/").replace(/\/+$/, "");
}
function resolveWatchTargets(workspaceDir, config) {
    // Skills are defined by SKILL.md; watch only those files to avoid traversing
    // or watching unrelated large trees (e.g. datasets) that can exhaust FDs.
    const targets = new Set();
    for (const root of resolveWatchPaths(workspaceDir, config)) {
        const globRoot = toWatchGlobRoot(root);
        // Some configs point directly at a skill folder.
        targets.add(`${globRoot}/SKILL.md`);
        // Standard layout: <skillsRoot>/<skillName>/SKILL.md
        targets.add(`${globRoot}/*/SKILL.md`);
    }
    return Array.from(targets).toSorted();
}
function ensureSkillsWatcher(params) {
    const workspaceDir = params.workspaceDir.trim();
    if (!workspaceDir) {
        return;
    }
    const watchEnabled = params.config?.skills?.load?.watch !== false;
    const debounceMsRaw = params.config?.skills?.load?.watchDebounceMs;
    const debounceMs = typeof debounceMsRaw === "number" && Number.isFinite(debounceMsRaw)
        ? Math.max(0, debounceMsRaw)
        : 250;
    const existing = watchers.get(workspaceDir);
    if (!watchEnabled) {
        if (existing) {
            watchers.delete(workspaceDir);
            if (existing.timer) {
                clearTimeout(existing.timer);
            }
            void existing.watcher.close().catch(() => { });
        }
        return;
    }
    const watchTargets = resolveWatchTargets(workspaceDir, params.config);
    const pathsKey = watchTargets.join("|");
    if (existing && existing.pathsKey === pathsKey && existing.debounceMs === debounceMs) {
        return;
    }
    if (existing) {
        watchers.delete(workspaceDir);
        if (existing.timer) {
            clearTimeout(existing.timer);
        }
        void existing.watcher.close().catch(() => { });
    }
    const watcher = chokidar_1.default.watch(watchTargets, {
        ignoreInitial: true,
        awaitWriteFinish: {
            stabilityThreshold: debounceMs,
            pollInterval: 100,
        },
        // Avoid FD exhaustion on macOS when a workspace contains huge trees.
        // This watcher only needs to react to SKILL.md changes.
        ignored: exports.DEFAULT_SKILLS_WATCH_IGNORED,
    });
    const state = { watcher, pathsKey, debounceMs };
    const schedule = (changedPath) => {
        state.pendingPath = changedPath ?? state.pendingPath;
        if (state.timer) {
            clearTimeout(state.timer);
        }
        state.timer = setTimeout(() => {
            const pendingPath = state.pendingPath;
            state.pendingPath = undefined;
            state.timer = undefined;
            (0, refresh_state_js_1.bumpSkillsSnapshotVersion)({
                workspaceDir,
                reason: "watch",
                changedPath: pendingPath,
            });
        }, debounceMs);
    };
    watcher.on("add", (p) => schedule(p));
    watcher.on("change", (p) => schedule(p));
    watcher.on("unlink", (p) => schedule(p));
    watcher.on("error", (err) => {
        log.warn(`skills watcher error (${workspaceDir}): ${String(err)}`);
    });
    watchers.set(workspaceDir, state);
}
async function resetSkillsRefreshForTest() {
    (0, refresh_state_js_1.resetSkillsRefreshStateForTest)();
    const active = Array.from(watchers.values());
    watchers.clear();
    await Promise.all(active.map(async (state) => {
        if (state.timer) {
            clearTimeout(state.timer);
        }
        try {
            await state.watcher.close();
        }
        catch {
            // Best-effort test cleanup.
        }
    }));
}
