"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.findGatewayPidsOnPortSync = void 0;
exports.setPreRestartDeferralCheck = setPreRestartDeferralCheck;
exports.emitGatewayRestart = emitGatewayRestart;
exports.setGatewaySigusr1RestartPolicy = setGatewaySigusr1RestartPolicy;
exports.isGatewaySigusr1RestartExternallyAllowed = isGatewaySigusr1RestartExternallyAllowed;
exports.consumeGatewaySigusr1RestartAuthorization = consumeGatewaySigusr1RestartAuthorization;
exports.markGatewaySigusr1RestartHandled = markGatewaySigusr1RestartHandled;
exports.deferGatewayRestartUntilIdle = deferGatewayRestartUntilIdle;
exports.triggerOpenClawRestart = triggerOpenClawRestart;
exports.scheduleGatewaySigusr1Restart = scheduleGatewaySigusr1Restart;
const node_child_process_1 = require("node:child_process");
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const config_js_1 = require("../config/config.js");
const constants_js_1 = require("../daemon/constants.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const restart_stale_pids_js_1 = require("./restart-stale-pids.js");
Object.defineProperty(exports, "findGatewayPidsOnPortSync", { enumerable: true, get: function () { return restart_stale_pids_js_1.findGatewayPidsOnPortSync; } });
const windows_task_restart_js_1 = require("./windows-task-restart.js");
const SPAWN_TIMEOUT_MS = 2000;
const SIGUSR1_AUTH_GRACE_MS = 5000;
const DEFAULT_DEFERRAL_POLL_MS = 500;
// Default to 5 minutes to avoid aborting in-flight subagent LLM calls.
// Configurable via gateway.reload.deferralTimeoutMs.
const DEFAULT_DEFERRAL_MAX_WAIT_MS = 300000;
const RESTART_COOLDOWN_MS = 30000;
const restartLog = (0, subsystem_js_1.createSubsystemLogger)("restart");
let sigusr1AuthorizedCount = 0;
let sigusr1AuthorizedUntil = 0;
let sigusr1ExternalAllowed = false;
let preRestartCheck = null;
let restartCycleToken = 0;
let emittedRestartToken = 0;
let consumedRestartToken = 0;
let lastRestartEmittedAt = 0;
let pendingRestartTimer = null;
let pendingRestartDueAt = 0;
let pendingRestartReason;
const activeDeferralPolls = new Set();
function hasUnconsumedRestartSignal() {
    return emittedRestartToken > consumedRestartToken;
}
function clearPendingScheduledRestart() {
    if (pendingRestartTimer) {
        clearTimeout(pendingRestartTimer);
    }
    pendingRestartTimer = null;
    pendingRestartDueAt = 0;
    pendingRestartReason = undefined;
}
function clearActiveDeferralPolls() {
    for (const poll of activeDeferralPolls) {
        clearInterval(poll);
    }
    activeDeferralPolls.clear();
}
function summarizeChangedPaths(paths, maxPaths = 6) {
    if (!Array.isArray(paths) || paths.length === 0) {
        return null;
    }
    if (paths.length <= maxPaths) {
        return paths.join(",");
    }
    const head = paths.slice(0, maxPaths).join(",");
    return `${head},+${paths.length - maxPaths} more`;
}
function formatRestartAudit(audit) {
    const actor = typeof audit?.actor === "string" && audit.actor.trim() ? audit.actor.trim() : null;
    const deviceId = typeof audit?.deviceId === "string" && audit.deviceId.trim() ? audit.deviceId.trim() : null;
    const clientIp = typeof audit?.clientIp === "string" && audit.clientIp.trim() ? audit.clientIp.trim() : null;
    const changed = summarizeChangedPaths(audit?.changedPaths);
    const fields = [];
    if (actor) {
        fields.push(`actor=${actor}`);
    }
    if (deviceId) {
        fields.push(`device=${deviceId}`);
    }
    if (clientIp) {
        fields.push(`ip=${clientIp}`);
    }
    if (changed) {
        fields.push(`changedPaths=${changed}`);
    }
    return fields.length > 0 ? fields.join(" ") : "actor=<unknown>";
}
/**
 * Register a callback that scheduleGatewaySigusr1Restart checks before emitting SIGUSR1.
 * The callback should return the number of pending items (0 = safe to restart).
 */
function setPreRestartDeferralCheck(fn) {
    preRestartCheck = fn;
}
/**
 * Emit an authorized SIGUSR1 gateway restart, guarded against duplicate emissions.
 * Returns true if SIGUSR1 was emitted, false if a restart was already emitted.
 * Both scheduleGatewaySigusr1Restart and the config watcher should use this
 * to ensure only one restart fires.
 */
function emitGatewayRestart() {
    if (hasUnconsumedRestartSignal()) {
        clearActiveDeferralPolls();
        clearPendingScheduledRestart();
        return false;
    }
    clearActiveDeferralPolls();
    clearPendingScheduledRestart();
    const cycleToken = ++restartCycleToken;
    emittedRestartToken = cycleToken;
    authorizeGatewaySigusr1Restart();
    try {
        if (process.listenerCount("SIGUSR1") > 0) {
            process.emit("SIGUSR1");
        }
        else {
            process.kill(process.pid, "SIGUSR1");
        }
    }
    catch {
        // Roll back the cycle marker so future restart requests can still proceed.
        emittedRestartToken = consumedRestartToken;
        return false;
    }
    lastRestartEmittedAt = Date.now();
    return true;
}
function resetSigusr1AuthorizationIfExpired(now = Date.now()) {
    if (sigusr1AuthorizedCount <= 0) {
        return;
    }
    if (now <= sigusr1AuthorizedUntil) {
        return;
    }
    sigusr1AuthorizedCount = 0;
    sigusr1AuthorizedUntil = 0;
}
function setGatewaySigusr1RestartPolicy(opts) {
    sigusr1ExternalAllowed = opts?.allowExternal === true;
}
function isGatewaySigusr1RestartExternallyAllowed() {
    return sigusr1ExternalAllowed;
}
function authorizeGatewaySigusr1Restart(delayMs = 0) {
    const delay = Math.max(0, Math.floor(delayMs));
    const expiresAt = Date.now() + delay + SIGUSR1_AUTH_GRACE_MS;
    sigusr1AuthorizedCount += 1;
    if (expiresAt > sigusr1AuthorizedUntil) {
        sigusr1AuthorizedUntil = expiresAt;
    }
}
function consumeGatewaySigusr1RestartAuthorization() {
    resetSigusr1AuthorizationIfExpired();
    if (sigusr1AuthorizedCount <= 0) {
        return false;
    }
    sigusr1AuthorizedCount -= 1;
    if (sigusr1AuthorizedCount <= 0) {
        sigusr1AuthorizedUntil = 0;
    }
    return true;
}
/**
 * Mark the currently emitted SIGUSR1 restart cycle as consumed by the run loop.
 * This explicitly advances the cycle state instead of resetting emit guards inside
 * consumeGatewaySigusr1RestartAuthorization().
 */
function markGatewaySigusr1RestartHandled() {
    if (hasUnconsumedRestartSignal()) {
        consumedRestartToken = emittedRestartToken;
    }
}
/**
 * Poll pending work until it drains (or times out), then emit one restart signal.
 * Shared by both the direct RPC restart path and the config watcher path.
 */
function deferGatewayRestartUntilIdle(opts) {
    const pollMsRaw = opts.pollMs ?? DEFAULT_DEFERRAL_POLL_MS;
    const pollMs = Math.max(10, Math.floor(pollMsRaw));
    const maxWaitMsRaw = opts.maxWaitMs ?? DEFAULT_DEFERRAL_MAX_WAIT_MS;
    const maxWaitMs = Math.max(pollMs, Math.floor(maxWaitMsRaw));
    let pending;
    try {
        pending = opts.getPendingCount();
    }
    catch (err) {
        opts.hooks?.onCheckError?.(err);
        emitGatewayRestart();
        return;
    }
    if (pending <= 0) {
        opts.hooks?.onReady?.();
        emitGatewayRestart();
        return;
    }
    opts.hooks?.onDeferring?.(pending);
    const startedAt = Date.now();
    const poll = setInterval(() => {
        let current;
        try {
            current = opts.getPendingCount();
        }
        catch (err) {
            clearInterval(poll);
            activeDeferralPolls.delete(poll);
            opts.hooks?.onCheckError?.(err);
            emitGatewayRestart();
            return;
        }
        if (current <= 0) {
            clearInterval(poll);
            activeDeferralPolls.delete(poll);
            opts.hooks?.onReady?.();
            emitGatewayRestart();
            return;
        }
        const elapsedMs = Date.now() - startedAt;
        if (elapsedMs >= maxWaitMs) {
            clearInterval(poll);
            activeDeferralPolls.delete(poll);
            opts.hooks?.onTimeout?.(current, elapsedMs);
            emitGatewayRestart();
        }
    }, pollMs);
    activeDeferralPolls.add(poll);
}
function formatSpawnDetail(result) {
    const clean = (value) => {
        const text = typeof value === "string" ? value : value ? value.toString() : "";
        return text.replace(/\s+/g, " ").trim();
    };
    if (result.error) {
        if (result.error instanceof Error) {
            return result.error.message;
        }
        if (typeof result.error === "string") {
            return result.error;
        }
        try {
            return JSON.stringify(result.error);
        }
        catch {
            return "unknown error";
        }
    }
    const stderr = clean(result.stderr);
    if (stderr) {
        return stderr;
    }
    const stdout = clean(result.stdout);
    if (stdout) {
        return stdout;
    }
    if (typeof result.status === "number") {
        return `exit ${result.status}`;
    }
    return "unknown error";
}
function normalizeSystemdUnit(raw, profile) {
    const unit = raw?.trim();
    if (!unit) {
        return `${(0, constants_js_1.resolveGatewaySystemdServiceName)(profile)}.service`;
    }
    return unit.endsWith(".service") ? unit : `${unit}.service`;
}
function triggerOpenClawRestart() {
    if (process.env.VITEST || process.env.NODE_ENV === "test") {
        return { ok: true, method: "supervisor", detail: "test mode" };
    }
    (0, restart_stale_pids_js_1.cleanStaleGatewayProcessesSync)();
    const tried = [];
    if (process.platform === "linux") {
        const unit = normalizeSystemdUnit(process.env.OPENCLAW_SYSTEMD_UNIT, process.env.OPENCLAW_PROFILE);
        const userArgs = ["--user", "restart", unit];
        tried.push(`systemctl ${userArgs.join(" ")}`);
        const userRestart = (0, node_child_process_1.spawnSync)("systemctl", userArgs, {
            encoding: "utf8",
            timeout: SPAWN_TIMEOUT_MS,
        });
        if (!userRestart.error && userRestart.status === 0) {
            return { ok: true, method: "systemd", tried };
        }
        const systemArgs = ["restart", unit];
        tried.push(`systemctl ${systemArgs.join(" ")}`);
        const systemRestart = (0, node_child_process_1.spawnSync)("systemctl", systemArgs, {
            encoding: "utf8",
            timeout: SPAWN_TIMEOUT_MS,
        });
        if (!systemRestart.error && systemRestart.status === 0) {
            return { ok: true, method: "systemd", tried };
        }
        const detail = [
            `user: ${formatSpawnDetail(userRestart)}`,
            `system: ${formatSpawnDetail(systemRestart)}`,
        ].join("; ");
        return { ok: false, method: "systemd", detail, tried };
    }
    if (process.platform === "win32") {
        return (0, windows_task_restart_js_1.relaunchGatewayScheduledTask)(process.env);
    }
    if (process.platform !== "darwin") {
        return {
            ok: false,
            method: "supervisor",
            detail: "unsupported platform restart",
        };
    }
    const label = process.env.OPENCLAW_LAUNCHD_LABEL ||
        (0, constants_js_1.resolveGatewayLaunchAgentLabel)(process.env.OPENCLAW_PROFILE);
    const uid = typeof process.getuid === "function" ? process.getuid() : undefined;
    const domain = uid !== undefined ? `gui/${uid}` : "gui/501";
    const target = `${domain}/${label}`;
    const args = ["kickstart", "-k", target];
    tried.push(`launchctl ${args.join(" ")}`);
    const res = (0, node_child_process_1.spawnSync)("launchctl", args, {
        encoding: "utf8",
        timeout: SPAWN_TIMEOUT_MS,
    });
    if (!res.error && res.status === 0) {
        return { ok: true, method: "launchctl", tried };
    }
    // kickstart fails when the service was previously booted out (deregistered from launchd).
    // Fall back to bootstrap (re-register from plist) + kickstart.
    // Use env HOME to match how launchd.ts resolves the plist install path.
    const home = process.env.HOME?.trim() || node_os_1.default.homedir();
    const plistPath = node_path_1.default.join(home, "Library", "LaunchAgents", `${label}.plist`);
    const bootstrapArgs = ["bootstrap", domain, plistPath];
    tried.push(`launchctl ${bootstrapArgs.join(" ")}`);
    const boot = (0, node_child_process_1.spawnSync)("launchctl", bootstrapArgs, {
        encoding: "utf8",
        timeout: SPAWN_TIMEOUT_MS,
    });
    if (boot.error || (boot.status !== 0 && boot.status !== null)) {
        return {
            ok: false,
            method: "launchctl",
            detail: formatSpawnDetail(boot),
            tried,
        };
    }
    const retryArgs = ["kickstart", "-k", target];
    tried.push(`launchctl ${retryArgs.join(" ")}`);
    const retry = (0, node_child_process_1.spawnSync)("launchctl", retryArgs, {
        encoding: "utf8",
        timeout: SPAWN_TIMEOUT_MS,
    });
    if (!retry.error && retry.status === 0) {
        return { ok: true, method: "launchctl", tried };
    }
    return {
        ok: false,
        method: "launchctl",
        detail: formatSpawnDetail(retry),
        tried,
    };
}
function scheduleGatewaySigusr1Restart(opts) {
    const delayMsRaw = typeof opts?.delayMs === "number" && Number.isFinite(opts.delayMs)
        ? Math.floor(opts.delayMs)
        : 2000;
    const delayMs = Math.min(Math.max(delayMsRaw, 0), 60000);
    const reason = typeof opts?.reason === "string" && opts.reason.trim()
        ? opts.reason.trim().slice(0, 200)
        : undefined;
    const mode = process.listenerCount("SIGUSR1") > 0 ? "emit" : "signal";
    const nowMs = Date.now();
    const cooldownMsApplied = Math.max(0, lastRestartEmittedAt + RESTART_COOLDOWN_MS - nowMs);
    const requestedDueAt = nowMs + delayMs + cooldownMsApplied;
    if (hasUnconsumedRestartSignal()) {
        restartLog.warn(`restart request coalesced (already in-flight) reason=${reason ?? "unspecified"} ${formatRestartAudit(opts?.audit)}`);
        return {
            ok: true,
            pid: process.pid,
            signal: "SIGUSR1",
            delayMs: 0,
            reason,
            mode,
            coalesced: true,
            cooldownMsApplied,
        };
    }
    if (pendingRestartTimer) {
        const remainingMs = Math.max(0, pendingRestartDueAt - nowMs);
        const shouldPullEarlier = requestedDueAt < pendingRestartDueAt;
        if (shouldPullEarlier) {
            restartLog.warn(`restart request rescheduled earlier reason=${reason ?? "unspecified"} pendingReason=${pendingRestartReason ?? "unspecified"} oldDelayMs=${remainingMs} newDelayMs=${Math.max(0, requestedDueAt - nowMs)} ${formatRestartAudit(opts?.audit)}`);
            clearPendingScheduledRestart();
        }
        else {
            restartLog.warn(`restart request coalesced (already scheduled) reason=${reason ?? "unspecified"} pendingReason=${pendingRestartReason ?? "unspecified"} delayMs=${remainingMs} ${formatRestartAudit(opts?.audit)}`);
            return {
                ok: true,
                pid: process.pid,
                signal: "SIGUSR1",
                delayMs: remainingMs,
                reason,
                mode,
                coalesced: true,
                cooldownMsApplied,
            };
        }
    }
    pendingRestartDueAt = requestedDueAt;
    pendingRestartReason = reason;
    pendingRestartTimer = setTimeout(() => {
        pendingRestartTimer = null;
        pendingRestartDueAt = 0;
        pendingRestartReason = undefined;
        const pendingCheck = preRestartCheck;
        if (!pendingCheck) {
            emitGatewayRestart();
            return;
        }
        const cfg = (0, config_js_1.getRuntimeConfig)();
        deferGatewayRestartUntilIdle({
            getPendingCount: pendingCheck,
            maxWaitMs: cfg.gateway?.reload?.deferralTimeoutMs,
        });
    }, Math.max(0, requestedDueAt - nowMs));
    return {
        ok: true,
        pid: process.pid,
        signal: "SIGUSR1",
        delayMs: Math.max(0, requestedDueAt - nowMs),
        reason,
        mode,
        coalesced: false,
        cooldownMsApplied,
    };
}
exports.__testing = {
    resetSigusr1State() {
        sigusr1AuthorizedCount = 0;
        sigusr1AuthorizedUntil = 0;
        sigusr1ExternalAllowed = false;
        preRestartCheck = null;
        restartCycleToken = 0;
        emittedRestartToken = 0;
        consumedRestartToken = 0;
        lastRestartEmittedAt = 0;
        clearActiveDeferralPolls();
        clearPendingScheduledRestart();
    },
};
