"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUpdateAvailable = getUpdateAvailable;
exports.resetUpdateAvailableStateForTest = resetUpdateAvailableStateForTest;
exports.runGatewayUpdateCheck = runGatewayUpdateCheck;
exports.scheduleGatewayUpdateCheck = scheduleGatewayUpdateCheck;
const node_crypto_1 = require("node:crypto");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const command_format_js_1 = require("../cli/command-format.js");
const paths_js_1 = require("../config/paths.js");
const exec_js_1 = require("../process/exec.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const version_js_1 = require("../version.js");
const json_files_js_1 = require("./json-files.js");
const openclaw_root_js_1 = require("./openclaw-root.js");
const update_channels_js_1 = require("./update-channels.js");
const update_check_js_1 = require("./update-check.js");
let updateAvailableCache = null;
function getUpdateAvailable() {
    return updateAvailableCache;
}
function resetUpdateAvailableStateForTest() {
    updateAvailableCache = null;
}
const UPDATE_CHECK_FILENAME = "update-check.json";
const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const AUTO_UPDATE_COMMAND_TIMEOUT_MS = 45 * 60 * 1000;
const AUTO_STABLE_DELAY_HOURS_DEFAULT = 6;
const AUTO_STABLE_JITTER_HOURS_DEFAULT = 12;
const AUTO_BETA_CHECK_INTERVAL_HOURS_DEFAULT = 1;
function shouldSkipCheck(allowInTests) {
    if (allowInTests) {
        return false;
    }
    if (process.env.VITEST || process.env.NODE_ENV === "test") {
        return true;
    }
    return false;
}
function resolveAutoUpdatePolicy(cfg) {
    const auto = cfg.update?.auto;
    const stableDelayHours = typeof auto?.stableDelayHours === "number" && Number.isFinite(auto.stableDelayHours)
        ? Math.max(0, auto.stableDelayHours)
        : AUTO_STABLE_DELAY_HOURS_DEFAULT;
    const stableJitterHours = typeof auto?.stableJitterHours === "number" && Number.isFinite(auto.stableJitterHours)
        ? Math.max(0, auto.stableJitterHours)
        : AUTO_STABLE_JITTER_HOURS_DEFAULT;
    const betaCheckIntervalHours = typeof auto?.betaCheckIntervalHours === "number" && Number.isFinite(auto.betaCheckIntervalHours)
        ? Math.max(0.25, auto.betaCheckIntervalHours)
        : AUTO_BETA_CHECK_INTERVAL_HOURS_DEFAULT;
    return {
        enabled: Boolean(auto?.enabled),
        stableDelayHours,
        stableJitterHours,
        betaCheckIntervalHours,
    };
}
function resolveCheckIntervalMs(cfg) {
    const channel = (0, update_channels_js_1.normalizeUpdateChannel)(cfg.update?.channel) ?? update_channels_js_1.DEFAULT_PACKAGE_CHANNEL;
    const auto = resolveAutoUpdatePolicy(cfg);
    if (!auto.enabled) {
        return UPDATE_CHECK_INTERVAL_MS;
    }
    if (channel === "beta") {
        return Math.max(ONE_HOUR_MS / 4, Math.floor(auto.betaCheckIntervalHours * ONE_HOUR_MS));
    }
    if (channel === "stable") {
        return ONE_HOUR_MS;
    }
    return UPDATE_CHECK_INTERVAL_MS;
}
async function readState(statePath) {
    try {
        const raw = await promises_1.default.readFile(statePath, "utf-8");
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" ? parsed : {};
    }
    catch {
        return {};
    }
}
async function writeState(statePath, state) {
    await (0, json_files_js_1.writeJsonAtomic)(statePath, state);
}
function sameUpdateAvailable(a, b) {
    if (a === b) {
        return true;
    }
    if (!a || !b) {
        return false;
    }
    return (a.currentVersion === b.currentVersion &&
        a.latestVersion === b.latestVersion &&
        a.channel === b.channel);
}
function setUpdateAvailableCache(params) {
    if (sameUpdateAvailable(updateAvailableCache, params.next)) {
        return;
    }
    updateAvailableCache = params.next;
    params.onUpdateAvailableChange?.(params.next);
}
function resolvePersistedUpdateAvailable(state) {
    const latestVersion = state.lastAvailableVersion?.trim();
    if (!latestVersion) {
        return null;
    }
    const cmp = (0, update_check_js_1.compareSemverStrings)(version_js_1.VERSION, latestVersion);
    if (cmp == null || cmp >= 0) {
        return null;
    }
    const channel = state.lastAvailableTag?.trim() || update_channels_js_1.DEFAULT_PACKAGE_CHANNEL;
    return {
        currentVersion: version_js_1.VERSION,
        latestVersion,
        channel,
    };
}
function resolveStableJitterMs(params) {
    if (params.jitterWindowMs <= 0) {
        return 0;
    }
    const hash = (0, node_crypto_1.createHash)("sha256")
        .update(`${params.installId}:${params.version}:${params.tag}`)
        .digest();
    const bucket = hash.readUInt32BE(0);
    return bucket % (Math.floor(params.jitterWindowMs) + 1);
}
function resolveStableAutoApplyAtMs(params) {
    if (!params.nextState.autoInstallId) {
        params.nextState.autoInstallId = params.state.autoInstallId?.trim() || (0, node_crypto_1.randomUUID)();
    }
    const installId = params.nextState.autoInstallId;
    const matchesExisting = params.state.autoFirstSeenVersion === params.version &&
        params.state.autoFirstSeenTag === params.tag;
    if (!matchesExisting) {
        params.nextState.autoFirstSeenVersion = params.version;
        params.nextState.autoFirstSeenTag = params.tag;
        params.nextState.autoFirstSeenAt = new Date(params.nowMs).toISOString();
    }
    else {
        params.nextState.autoFirstSeenVersion = params.state.autoFirstSeenVersion;
        params.nextState.autoFirstSeenTag = params.state.autoFirstSeenTag;
        params.nextState.autoFirstSeenAt = params.state.autoFirstSeenAt;
    }
    const firstSeenMs = params.nextState.autoFirstSeenAt
        ? Date.parse(params.nextState.autoFirstSeenAt)
        : params.nowMs;
    const baseDelayMs = Math.max(0, params.stableDelayHours) * ONE_HOUR_MS;
    const jitterWindowMs = Math.max(0, params.stableJitterHours) * ONE_HOUR_MS;
    const jitterMs = resolveStableJitterMs({
        installId,
        version: params.version,
        tag: params.tag,
        jitterWindowMs,
    });
    return firstSeenMs + baseDelayMs + jitterMs;
}
async function runAutoUpdateCommand(params) {
    const baseArgs = ["update", "--yes", "--channel", params.channel, "--json"];
    const execPath = process.execPath?.trim();
    const argv1 = process.argv[1]?.trim();
    const lowerExecBase = execPath ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.basename(execPath)) : "";
    const runtimeIsNodeOrBun = lowerExecBase === "node" ||
        lowerExecBase === "node.exe" ||
        lowerExecBase === "bun" ||
        lowerExecBase === "bun.exe";
    const argv = [];
    if (execPath && argv1) {
        argv.push(execPath, argv1, ...baseArgs);
    }
    else if (execPath && !runtimeIsNodeOrBun) {
        argv.push(execPath, ...baseArgs);
    }
    else if (execPath && params.root) {
        const candidates = [
            node_path_1.default.join(params.root, "dist", "entry.js"),
            node_path_1.default.join(params.root, "dist", "entry.mjs"),
            node_path_1.default.join(params.root, "dist", "index.js"),
            node_path_1.default.join(params.root, "dist", "index.mjs"),
        ];
        for (const candidate of candidates) {
            try {
                await promises_1.default.access(candidate);
                argv.push(execPath, candidate, ...baseArgs);
                break;
            }
            catch {
                // try next candidate
            }
        }
    }
    if (argv.length === 0) {
        argv.push("openclaw", ...baseArgs);
    }
    try {
        const res = await (0, exec_js_1.runCommandWithTimeout)(argv, {
            timeoutMs: params.timeoutMs,
            env: {
                OPENCLAW_AUTO_UPDATE: "1",
            },
        });
        return {
            ok: res.code === 0,
            code: res.code,
            stdout: res.stdout,
            stderr: res.stderr,
            reason: res.code === 0 ? undefined : "non-zero-exit",
        };
    }
    catch (err) {
        return {
            ok: false,
            code: null,
            reason: String(err),
        };
    }
}
function clearAutoState(nextState) {
    delete nextState.autoFirstSeenVersion;
    delete nextState.autoFirstSeenTag;
    delete nextState.autoFirstSeenAt;
}
async function runGatewayUpdateCheck(params) {
    if (shouldSkipCheck(Boolean(params.allowInTests))) {
        return;
    }
    if (params.isNixMode) {
        return;
    }
    const auto = resolveAutoUpdatePolicy(params.cfg);
    const shouldRunUpdateHints = params.cfg.update?.checkOnStart !== false;
    if (!shouldRunUpdateHints && !auto.enabled) {
        return;
    }
    const statePath = node_path_1.default.join((0, paths_js_1.resolveStateDir)(), UPDATE_CHECK_FILENAME);
    const state = await readState(statePath);
    const now = Date.now();
    const lastCheckedAt = state.lastCheckedAt ? Date.parse(state.lastCheckedAt) : null;
    if (shouldRunUpdateHints) {
        const persistedAvailable = resolvePersistedUpdateAvailable(state);
        setUpdateAvailableCache({
            next: persistedAvailable,
            onUpdateAvailableChange: params.onUpdateAvailableChange,
        });
    }
    else {
        setUpdateAvailableCache({
            next: null,
            onUpdateAvailableChange: params.onUpdateAvailableChange,
        });
    }
    const checkIntervalMs = resolveCheckIntervalMs(params.cfg);
    if (lastCheckedAt && Number.isFinite(lastCheckedAt)) {
        if (now - lastCheckedAt < checkIntervalMs) {
            return;
        }
    }
    const root = await (0, openclaw_root_js_1.resolveOpenClawPackageRoot)({
        moduleUrl: import.meta.url,
        argv1: process.argv[1],
        cwd: process.cwd(),
    });
    const status = await (0, update_check_js_1.checkUpdateStatus)({
        root,
        timeoutMs: 2500,
        fetchGit: false,
        includeRegistry: false,
    });
    const nextState = {
        ...state,
        lastCheckedAt: new Date(now).toISOString(),
    };
    if (status.installKind !== "package") {
        delete nextState.lastAvailableVersion;
        delete nextState.lastAvailableTag;
        clearAutoState(nextState);
        setUpdateAvailableCache({
            next: null,
            onUpdateAvailableChange: params.onUpdateAvailableChange,
        });
        await writeState(statePath, nextState);
        return;
    }
    const channel = (0, update_channels_js_1.normalizeUpdateChannel)(params.cfg.update?.channel) ?? update_channels_js_1.DEFAULT_PACKAGE_CHANNEL;
    const resolved = await (0, update_check_js_1.resolveNpmChannelTag)({ channel, timeoutMs: 2500 });
    const tag = resolved.tag;
    if (!resolved.version) {
        await writeState(statePath, nextState);
        return;
    }
    const cmp = (0, update_check_js_1.compareSemverStrings)(version_js_1.VERSION, resolved.version);
    if (cmp != null && cmp < 0) {
        const nextAvailable = {
            currentVersion: version_js_1.VERSION,
            latestVersion: resolved.version,
            channel: tag,
        };
        if (shouldRunUpdateHints) {
            setUpdateAvailableCache({
                next: nextAvailable,
                onUpdateAvailableChange: params.onUpdateAvailableChange,
            });
        }
        nextState.lastAvailableVersion = resolved.version;
        nextState.lastAvailableTag = tag;
        const shouldNotify = state.lastNotifiedVersion !== resolved.version || state.lastNotifiedTag !== tag;
        if (shouldRunUpdateHints && shouldNotify) {
            params.log.info(`update available (${tag}): v${resolved.version} (current v${version_js_1.VERSION}). Run: ${(0, command_format_js_1.formatCliCommand)("openclaw update")}`);
            nextState.lastNotifiedVersion = resolved.version;
            nextState.lastNotifiedTag = tag;
        }
        if (auto.enabled && (channel === "stable" || channel === "beta")) {
            const runAuto = params.runAutoUpdate ?? runAutoUpdateCommand;
            const attemptIntervalMs = channel === "beta"
                ? Math.max(ONE_HOUR_MS / 4, Math.floor(auto.betaCheckIntervalHours * ONE_HOUR_MS))
                : ONE_HOUR_MS;
            const lastAttemptAt = state.autoLastAttemptAt ? Date.parse(state.autoLastAttemptAt) : null;
            const recentAttemptForSameVersion = state.autoLastAttemptVersion === resolved.version &&
                lastAttemptAt != null &&
                Number.isFinite(lastAttemptAt) &&
                now - lastAttemptAt < attemptIntervalMs;
            let dueNow = channel === "beta";
            let applyAfterMs = null;
            if (channel === "stable") {
                applyAfterMs = resolveStableAutoApplyAtMs({
                    state,
                    nextState,
                    nowMs: now,
                    version: resolved.version,
                    tag,
                    stableDelayHours: auto.stableDelayHours,
                    stableJitterHours: auto.stableJitterHours,
                });
                dueNow = now >= applyAfterMs;
            }
            if (!dueNow) {
                params.log.info("auto-update deferred (stable rollout window active)", {
                    version: resolved.version,
                    tag,
                    applyAfter: applyAfterMs ? new Date(applyAfterMs).toISOString() : undefined,
                });
            }
            else if (recentAttemptForSameVersion) {
                params.log.info("auto-update deferred (recent attempt exists)", {
                    version: resolved.version,
                    tag,
                });
            }
            else {
                nextState.autoLastAttemptVersion = resolved.version;
                nextState.autoLastAttemptAt = new Date(now).toISOString();
                const outcome = await runAuto({
                    channel,
                    timeoutMs: AUTO_UPDATE_COMMAND_TIMEOUT_MS,
                    root: root ?? undefined,
                });
                if (outcome.ok) {
                    nextState.autoLastSuccessVersion = resolved.version;
                    nextState.autoLastSuccessAt = new Date(now).toISOString();
                    params.log.info("auto-update applied", {
                        channel,
                        version: resolved.version,
                        tag,
                    });
                }
                else {
                    params.log.info("auto-update attempt failed", {
                        channel,
                        version: resolved.version,
                        tag,
                        reason: outcome.reason ?? `exit:${outcome.code}`,
                    });
                }
            }
        }
    }
    else {
        delete nextState.lastAvailableVersion;
        delete nextState.lastAvailableTag;
        clearAutoState(nextState);
        setUpdateAvailableCache({
            next: null,
            onUpdateAvailableChange: params.onUpdateAvailableChange,
        });
    }
    await writeState(statePath, nextState);
}
function scheduleGatewayUpdateCheck(params) {
    let stopped = false;
    let timer = null;
    let running = false;
    const tick = async () => {
        if (stopped || running) {
            return;
        }
        running = true;
        try {
            await runGatewayUpdateCheck(params);
        }
        catch {
            // Intentionally ignored: update checks should never crash the gateway loop.
        }
        finally {
            running = false;
        }
        if (stopped) {
            return;
        }
        const intervalMs = resolveCheckIntervalMs(params.cfg);
        timer = setTimeout(() => {
            void tick();
        }, intervalMs);
    };
    void tick();
    return () => {
        stopped = true;
        if (timer) {
            clearTimeout(timer);
            timer = null;
        }
    };
}
