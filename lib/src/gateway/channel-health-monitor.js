"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startChannelHealthMonitor = startChannelHealthMonitor;
const index_js_1 = require("../channels/plugins/index.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const channel_health_policy_js_1 = require("./channel-health-policy.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("gateway/health-monitor");
const DEFAULT_CHECK_INTERVAL_MS = 5 * 60000;
const DEFAULT_MONITOR_STARTUP_GRACE_MS = 60000;
const DEFAULT_COOLDOWN_CYCLES = 2;
const DEFAULT_MAX_RESTARTS_PER_HOUR = 10;
const ONE_HOUR_MS = 60 * 60000;
function resolveTimingPolicy(deps) {
    return {
        monitorStartupGraceMs: deps.timing?.monitorStartupGraceMs ?? deps.startupGraceMs ?? DEFAULT_MONITOR_STARTUP_GRACE_MS,
        channelConnectGraceMs: deps.timing?.channelConnectGraceMs ??
            deps.channelStartupGraceMs ??
            channel_health_policy_js_1.DEFAULT_CHANNEL_CONNECT_GRACE_MS,
        staleEventThresholdMs: deps.timing?.staleEventThresholdMs ??
            deps.staleEventThresholdMs ??
            channel_health_policy_js_1.DEFAULT_CHANNEL_STALE_EVENT_THRESHOLD_MS,
    };
}
function startChannelHealthMonitor(deps) {
    const { channelManager, checkIntervalMs = DEFAULT_CHECK_INTERVAL_MS, cooldownCycles = DEFAULT_COOLDOWN_CYCLES, maxRestartsPerHour = DEFAULT_MAX_RESTARTS_PER_HOUR, abortSignal, } = deps;
    const timing = resolveTimingPolicy(deps);
    const cooldownMs = cooldownCycles * checkIntervalMs;
    const restartRecords = new Map();
    const startedAt = Date.now();
    let stopped = false;
    let checkInFlight = false;
    let timer = null;
    const rKey = (channelId, accountId) => `${channelId}:${accountId}`;
    function pruneOldRestarts(record, now) {
        record.restartsThisHour = record.restartsThisHour.filter((r) => now - r.at < ONE_HOUR_MS);
    }
    async function runCheck() {
        if (stopped || checkInFlight) {
            return;
        }
        checkInFlight = true;
        try {
            const now = Date.now();
            if (now - startedAt < timing.monitorStartupGraceMs) {
                return;
            }
            const snapshot = channelManager.getRuntimeSnapshot();
            for (const [channelId, accounts] of Object.entries(snapshot.channelAccounts)) {
                if (!accounts) {
                    continue;
                }
                for (const [accountId, status] of Object.entries(accounts)) {
                    if (!status) {
                        continue;
                    }
                    if (!channelManager.isHealthMonitorEnabled(channelId, accountId)) {
                        continue;
                    }
                    if (channelManager.isManuallyStopped(channelId, accountId)) {
                        continue;
                    }
                    const healthPolicy = {
                        channelId,
                        now,
                        staleEventThresholdMs: timing.staleEventThresholdMs,
                        channelConnectGraceMs: timing.channelConnectGraceMs,
                        skipStaleSocketCheck: (0, index_js_1.getChannelPlugin)(channelId)?.status?.skipStaleSocketHealthCheck,
                    };
                    const health = (0, channel_health_policy_js_1.evaluateChannelHealth)(status, healthPolicy);
                    if (health.healthy) {
                        continue;
                    }
                    const key = rKey(channelId, accountId);
                    const record = restartRecords.get(key) ?? {
                        lastRestartAt: 0,
                        restartsThisHour: [],
                    };
                    if (now - record.lastRestartAt <= cooldownMs) {
                        continue;
                    }
                    pruneOldRestarts(record, now);
                    if (record.restartsThisHour.length >= maxRestartsPerHour) {
                        log.warn?.(`[${channelId}:${accountId}] health-monitor: hit ${maxRestartsPerHour} restarts/hour limit, skipping`);
                        continue;
                    }
                    const reason = (0, channel_health_policy_js_1.resolveChannelRestartReason)(status, health);
                    log.info?.(`[${channelId}:${accountId}] health-monitor: restarting (reason: ${reason})`);
                    try {
                        if (status.running) {
                            await channelManager.stopChannel(channelId, accountId);
                        }
                        channelManager.resetRestartAttempts(channelId, accountId);
                        await channelManager.startChannel(channelId, accountId);
                        record.lastRestartAt = now;
                        record.restartsThisHour.push({ at: now });
                        restartRecords.set(key, record);
                    }
                    catch (err) {
                        log.error?.(`[${channelId}:${accountId}] health-monitor: restart failed: ${String(err)}`);
                    }
                }
            }
        }
        finally {
            checkInFlight = false;
        }
    }
    function stop() {
        stopped = true;
        if (timer) {
            clearInterval(timer);
            timer = null;
        }
    }
    if (abortSignal?.aborted) {
        stopped = true;
    }
    else {
        abortSignal?.addEventListener("abort", stop, { once: true });
        timer = setInterval(() => void runCheck(), checkIntervalMs);
        if (typeof timer === "object" && "unref" in timer) {
            timer.unref();
        }
        log.info?.(`started (interval: ${Math.round(checkIntervalMs / 1000)}s, startup-grace: ${Math.round(timing.monitorStartupGraceMs / 1000)}s, channel-connect-grace: ${Math.round(timing.channelConnectGraceMs / 1000)}s)`);
    }
    return { stop };
}
