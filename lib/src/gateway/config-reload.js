"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildGatewayReloadPlan = void 0;
exports.shouldInvalidateSkillsSnapshotForPaths = shouldInvalidateSkillsSnapshotForPaths;
exports.diffConfigPaths = diffConfigPaths;
exports.resolveGatewayReloadSettings = resolveGatewayReloadSettings;
exports.startGatewayConfigReloader = startGatewayConfigReloader;
const node_util_1 = require("node:util");
const chokidar_1 = __importDefault(require("chokidar"));
const refresh_state_js_1 = require("../agents/skills/refresh-state.js");
const issue_format_js_1 = require("../config/issue-format.js");
const utils_js_1 = require("../utils.js");
const config_reload_plan_js_1 = require("./config-reload-plan.js");
Object.defineProperty(exports, "buildGatewayReloadPlan", { enumerable: true, get: function () { return config_reload_plan_js_1.buildGatewayReloadPlan; } });
const DEFAULT_RELOAD_SETTINGS = {
    mode: "hybrid",
    debounceMs: 300,
};
const MISSING_CONFIG_RETRY_DELAY_MS = 150;
const MISSING_CONFIG_MAX_RETRIES = 2;
/**
 * Paths under `skills.*` always change the snapshot that sessions cache in
 * sessions.json. Any prefix match here (for example `skills.allowBundled`,
 * `skills.entries.X.enabled`, `skills.profile`) forces sessions to rebuild
 * their snapshot on the next turn rather than silently advertising stale
 * tools to the model.
 */
const SKILLS_INVALIDATION_PREFIXES = ["skills"];
function matchesSkillsInvalidationPrefix(path) {
    return SKILLS_INVALIDATION_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}.`));
}
function firstSkillsChangedPath(changedPaths) {
    return changedPaths.find(matchesSkillsInvalidationPrefix);
}
function shouldInvalidateSkillsSnapshotForPaths(changedPaths) {
    return firstSkillsChangedPath(changedPaths) !== undefined;
}
function diffConfigPaths(prev, next, prefix = "") {
    if (prev === next) {
        return [];
    }
    if ((0, utils_js_1.isPlainObject)(prev) && (0, utils_js_1.isPlainObject)(next)) {
        const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
        const paths = [];
        for (const key of keys) {
            const prevValue = prev[key];
            const nextValue = next[key];
            if (prevValue === undefined && nextValue === undefined) {
                continue;
            }
            const childPrefix = prefix ? `${prefix}.${key}` : key;
            const childPaths = diffConfigPaths(prevValue, nextValue, childPrefix);
            if (childPaths.length > 0) {
                paths.push(...childPaths);
            }
        }
        return paths;
    }
    if (Array.isArray(prev) && Array.isArray(next)) {
        // Arrays can contain object entries (for example memory.qmd.paths/scope.rules);
        // compare structurally so identical values are not reported as changed.
        if ((0, node_util_1.isDeepStrictEqual)(prev, next)) {
            return [];
        }
    }
    return [prefix || "<root>"];
}
function resolveGatewayReloadSettings(cfg) {
    const rawMode = cfg.gateway?.reload?.mode;
    const mode = rawMode === "off" || rawMode === "restart" || rawMode === "hot" || rawMode === "hybrid"
        ? rawMode
        : DEFAULT_RELOAD_SETTINGS.mode;
    const debounceRaw = cfg.gateway?.reload?.debounceMs;
    const debounceMs = typeof debounceRaw === "number" && Number.isFinite(debounceRaw)
        ? Math.max(0, Math.floor(debounceRaw))
        : DEFAULT_RELOAD_SETTINGS.debounceMs;
    return { mode, debounceMs };
}
function startGatewayConfigReloader(opts) {
    let currentConfig = opts.initialConfig;
    let settings = resolveGatewayReloadSettings(currentConfig);
    let debounceTimer = null;
    let pending = false;
    let running = false;
    let stopped = false;
    let restartQueued = false;
    let missingConfigRetries = 0;
    let pendingInProcessConfig = null;
    let lastAppliedWriteHash = opts.initialInternalWriteHash ?? null;
    const scheduleAfter = (wait) => {
        if (stopped) {
            return;
        }
        if (debounceTimer) {
            clearTimeout(debounceTimer);
        }
        debounceTimer = setTimeout(() => {
            void runReload();
        }, wait);
    };
    const schedule = () => {
        scheduleAfter(settings.debounceMs);
    };
    const queueRestart = (plan, nextConfig) => {
        if (restartQueued) {
            return;
        }
        restartQueued = true;
        void (async () => {
            try {
                await opts.onRestart(plan, nextConfig);
            }
            catch (err) {
                // Restart checks can fail (for example unresolved SecretRefs). Keep the
                // reloader alive and allow a future change to retry restart scheduling.
                restartQueued = false;
                opts.log.error(`config restart failed: ${String(err)}`);
            }
        })();
    };
    const handleMissingSnapshot = (snapshot) => {
        if (snapshot.exists) {
            missingConfigRetries = 0;
            return false;
        }
        if (missingConfigRetries < MISSING_CONFIG_MAX_RETRIES) {
            missingConfigRetries += 1;
            opts.log.info(`config reload retry (${missingConfigRetries}/${MISSING_CONFIG_MAX_RETRIES}): config file not found`);
            scheduleAfter(MISSING_CONFIG_RETRY_DELAY_MS);
            return true;
        }
        opts.log.warn("config reload skipped (config file not found)");
        return true;
    };
    const handleInvalidSnapshot = (snapshot) => {
        if (snapshot.valid) {
            return false;
        }
        const issues = (0, issue_format_js_1.formatConfigIssueLines)(snapshot.issues, "").join(", ");
        opts.log.warn(`config reload skipped (invalid config): ${issues}`);
        return true;
    };
    const applySnapshot = async (nextConfig) => {
        const changedPaths = diffConfigPaths(currentConfig, nextConfig);
        currentConfig = nextConfig;
        settings = resolveGatewayReloadSettings(nextConfig);
        if (changedPaths.length === 0) {
            return;
        }
        // Invalidate cached skills snapshots (persisted in sessions.json) whenever
        // the user touches skills.* config. Without this, sessions keep advertising
        // tools that no longer exist in the allowlist, which causes infinite
        // tool-not-found loops against the model.
        const skillsChangedPath = firstSkillsChangedPath(changedPaths);
        if (skillsChangedPath !== undefined) {
            (0, refresh_state_js_1.bumpSkillsSnapshotVersion)({ reason: "config-change", changedPath: skillsChangedPath });
            opts.log.info(`skills snapshot invalidated by config change (${skillsChangedPath})`);
        }
        opts.log.info(`config change detected; evaluating reload (${changedPaths.join(", ")})`);
        const plan = (0, config_reload_plan_js_1.buildGatewayReloadPlan)(changedPaths);
        if (settings.mode === "off") {
            opts.log.info("config reload disabled (gateway.reload.mode=off)");
            return;
        }
        if (settings.mode === "restart") {
            queueRestart(plan, nextConfig);
            return;
        }
        if (plan.restartGateway) {
            if (settings.mode === "hot") {
                opts.log.warn(`config reload requires gateway restart; hot mode ignoring (${plan.restartReasons.join(", ")})`);
                return;
            }
            queueRestart(plan, nextConfig);
            return;
        }
        await opts.onHotReload(plan, nextConfig);
    };
    const runReload = async () => {
        if (stopped) {
            return;
        }
        if (running) {
            pending = true;
            return;
        }
        running = true;
        if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
        }
        try {
            if (pendingInProcessConfig) {
                const nextConfig = pendingInProcessConfig;
                pendingInProcessConfig = null;
                missingConfigRetries = 0;
                await applySnapshot(nextConfig);
                return;
            }
            const snapshot = await opts.readSnapshot();
            if (lastAppliedWriteHash && typeof snapshot.hash === "string") {
                if (snapshot.hash === lastAppliedWriteHash) {
                    return;
                }
                lastAppliedWriteHash = null;
            }
            if (handleMissingSnapshot(snapshot)) {
                return;
            }
            if (handleInvalidSnapshot(snapshot)) {
                return;
            }
            await applySnapshot(snapshot.config);
        }
        catch (err) {
            opts.log.error(`config reload failed: ${String(err)}`);
        }
        finally {
            running = false;
            if (pending) {
                pending = false;
                schedule();
            }
        }
    };
    const watcher = chokidar_1.default.watch(opts.watchPath, {
        ignoreInitial: true,
        awaitWriteFinish: { stabilityThreshold: 200, pollInterval: 50 },
        usePolling: Boolean(process.env.VITEST),
    });
    const scheduleFromWatcher = () => {
        schedule();
    };
    const unsubscribeFromWrites = opts.subscribeToWrites?.((event) => {
        if (event.configPath !== opts.watchPath) {
            return;
        }
        pendingInProcessConfig = event.runtimeConfig;
        lastAppliedWriteHash = event.persistedHash;
        scheduleAfter(0);
    }) ?? (() => { });
    watcher.on("add", scheduleFromWatcher);
    watcher.on("change", scheduleFromWatcher);
    watcher.on("unlink", scheduleFromWatcher);
    let watcherClosed = false;
    watcher.on("error", (err) => {
        if (watcherClosed) {
            return;
        }
        watcherClosed = true;
        opts.log.warn(`config watcher error: ${String(err)}`);
        void watcher.close().catch(() => { });
    });
    return {
        stop: async () => {
            stopped = true;
            if (debounceTimer) {
                clearTimeout(debounceTimer);
            }
            debounceTimer = null;
            watcherClosed = true;
            unsubscribeFromWrites();
            await watcher.close().catch(() => { });
        },
    };
}
