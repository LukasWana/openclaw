"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_RESTART_HEALTH_ATTEMPTS = exports.DEFAULT_RESTART_HEALTH_DELAY_MS = exports.DEFAULT_RESTART_HEALTH_TIMEOUT_MS = void 0;
exports.inspectGatewayRestart = inspectGatewayRestart;
exports.waitForGatewayHealthyRestart = waitForGatewayHealthyRestart;
exports.waitForGatewayHealthyListener = waitForGatewayHealthyListener;
exports.renderRestartDiagnostics = renderRestartDiagnostics;
exports.renderGatewayPortHealthDiagnostics = renderGatewayPortHealthDiagnostics;
exports.terminateStaleGatewayPids = terminateStaleGatewayPids;
const probe_js_1 = require("../../gateway/probe.js");
const ports_js_1 = require("../../infra/ports.js");
const kill_tree_js_1 = require("../../process/kill-tree.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
exports.DEFAULT_RESTART_HEALTH_TIMEOUT_MS = 60000;
exports.DEFAULT_RESTART_HEALTH_DELAY_MS = 500;
exports.DEFAULT_RESTART_HEALTH_ATTEMPTS = Math.ceil(exports.DEFAULT_RESTART_HEALTH_TIMEOUT_MS / exports.DEFAULT_RESTART_HEALTH_DELAY_MS);
const STOPPED_FREE_EARLY_EXIT_GRACE_MS = 10000;
const WINDOWS_STOPPED_FREE_EARLY_EXIT_GRACE_MS = 25000;
function hasListenerAttributionGap(portUsage) {
    if (portUsage.status !== "busy" || portUsage.listeners.length > 0) {
        return false;
    }
    if (portUsage.errors?.length) {
        return true;
    }
    return portUsage.hints.some((hint) => hint.includes("process details are unavailable"));
}
function listenerOwnedByRuntimePid(params) {
    return params.listener.pid === params.runtimePid || params.listener.ppid === params.runtimePid;
}
function looksLikeAuthClose(code, reason) {
    if (code !== 1008) {
        return false;
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(reason);
    return (normalized.includes("auth") ||
        normalized.includes("token") ||
        normalized.includes("password") ||
        normalized.includes("scope") ||
        normalized.includes("role"));
}
async function confirmGatewayReachable(port) {
    const token = (0, string_coerce_js_1.normalizeOptionalString)(process.env.OPENCLAW_GATEWAY_TOKEN);
    const password = (0, string_coerce_js_1.normalizeOptionalString)(process.env.OPENCLAW_GATEWAY_PASSWORD);
    const probe = await (0, probe_js_1.probeGateway)({
        url: `ws://127.0.0.1:${port}`,
        auth: token || password ? { token, password } : undefined,
        timeoutMs: 3000,
        includeDetails: false,
    });
    return probe.ok || looksLikeAuthClose(probe.close?.code, probe.close?.reason);
}
async function inspectGatewayPortHealth(port) {
    let portUsage;
    try {
        portUsage = await (0, ports_js_1.inspectPortUsage)(port);
    }
    catch (err) {
        portUsage = {
            port,
            status: "unknown",
            listeners: [],
            hints: [],
            errors: [String(err)],
        };
    }
    let healthy = false;
    if (portUsage.status === "busy") {
        try {
            healthy = await confirmGatewayReachable(port);
        }
        catch {
            // best-effort probe
        }
    }
    return { portUsage, healthy };
}
async function inspectGatewayRestart(params) {
    const env = params.env ?? process.env;
    let runtime = { status: "unknown" };
    try {
        runtime = await params.service.readRuntime(env);
    }
    catch (err) {
        runtime = { status: "unknown", detail: String(err) };
    }
    let portUsage;
    try {
        portUsage = await (0, ports_js_1.inspectPortUsage)(params.port);
    }
    catch (err) {
        portUsage = {
            port: params.port,
            status: "unknown",
            listeners: [],
            hints: [],
            errors: [String(err)],
        };
    }
    if (portUsage.status === "busy" && runtime.status !== "running") {
        try {
            const reachable = await confirmGatewayReachable(params.port);
            if (reachable) {
                return {
                    runtime,
                    portUsage,
                    healthy: true,
                    staleGatewayPids: [],
                };
            }
        }
        catch {
            // Probe is best-effort; keep the ownership-based diagnostics.
        }
    }
    const gatewayListeners = portUsage.status === "busy"
        ? portUsage.listeners.filter((listener) => (0, ports_js_1.classifyPortListener)(listener, params.port) === "gateway")
        : [];
    const fallbackListenerPids = params.includeUnknownListenersAsStale &&
        process.platform === "win32" &&
        runtime.status !== "running" &&
        portUsage.status === "busy"
        ? portUsage.listeners
            .filter((listener) => (0, ports_js_1.classifyPortListener)(listener, params.port) === "unknown")
            .map((listener) => listener.pid)
            .filter((pid) => Number.isFinite(pid))
        : [];
    const running = runtime.status === "running";
    const runtimePid = runtime.pid;
    const listenerAttributionGap = hasListenerAttributionGap(portUsage);
    const ownsPort = runtimePid != null
        ? portUsage.listeners.some((listener) => listenerOwnedByRuntimePid({ listener, runtimePid })) || listenerAttributionGap
        : gatewayListeners.length > 0 || listenerAttributionGap;
    let healthy = running && ownsPort;
    if (!healthy && running && portUsage.status === "busy") {
        try {
            healthy = await confirmGatewayReachable(params.port);
        }
        catch {
            // best-effort probe
        }
    }
    const staleGatewayPids = Array.from(new Set([
        ...gatewayListeners
            .filter((listener) => Number.isFinite(listener.pid))
            .filter((listener) => {
            if (!running) {
                return true;
            }
            if (runtimePid == null) {
                return false;
            }
            return !listenerOwnedByRuntimePid({ listener, runtimePid });
        })
            .map((listener) => listener.pid),
        ...fallbackListenerPids.filter((pid) => runtime.pid == null || pid !== runtime.pid || !running),
    ]));
    return {
        runtime,
        portUsage,
        healthy,
        staleGatewayPids,
    };
}
function shouldEarlyExitStoppedFree(snapshot, attempt, minAttempt) {
    return (attempt >= minAttempt &&
        snapshot.runtime.status === "stopped" &&
        snapshot.portUsage.status === "free");
}
function stoppedFreeEarlyExitGraceMs() {
    return process.platform === "win32"
        ? WINDOWS_STOPPED_FREE_EARLY_EXIT_GRACE_MS
        : STOPPED_FREE_EARLY_EXIT_GRACE_MS;
}
function withWaitContext(snapshot, waitOutcome, elapsedMs) {
    return { ...snapshot, waitOutcome, elapsedMs };
}
async function waitForGatewayHealthyRestart(params) {
    const attempts = params.attempts ?? exports.DEFAULT_RESTART_HEALTH_ATTEMPTS;
    const delayMs = params.delayMs ?? exports.DEFAULT_RESTART_HEALTH_DELAY_MS;
    let snapshot = await inspectGatewayRestart({
        service: params.service,
        port: params.port,
        env: params.env,
        includeUnknownListenersAsStale: params.includeUnknownListenersAsStale,
    });
    let consecutiveStoppedFreeCount = 0;
    const STOPPED_FREE_THRESHOLD = 6;
    const minAttemptForEarlyExit = Math.min(Math.ceil(stoppedFreeEarlyExitGraceMs() / delayMs), Math.floor(attempts / 2));
    for (let attempt = 0; attempt < attempts; attempt += 1) {
        if (snapshot.healthy) {
            return withWaitContext(snapshot, "healthy", attempt * delayMs);
        }
        if (snapshot.staleGatewayPids.length > 0 && snapshot.runtime.status !== "running") {
            return withWaitContext(snapshot, "stale-pids", attempt * delayMs);
        }
        if (shouldEarlyExitStoppedFree(snapshot, attempt, minAttemptForEarlyExit)) {
            consecutiveStoppedFreeCount += 1;
            if (consecutiveStoppedFreeCount >= STOPPED_FREE_THRESHOLD) {
                return withWaitContext(snapshot, "stopped-free", attempt * delayMs);
            }
        }
        else if (snapshot.runtime.status !== "stopped" || snapshot.portUsage.status !== "free") {
            consecutiveStoppedFreeCount = 0;
        }
        await (0, utils_js_1.sleep)(delayMs);
        snapshot = await inspectGatewayRestart({
            service: params.service,
            port: params.port,
            env: params.env,
            includeUnknownListenersAsStale: params.includeUnknownListenersAsStale,
        });
    }
    return withWaitContext(snapshot, "timeout", attempts * delayMs);
}
async function waitForGatewayHealthyListener(params) {
    const attempts = params.attempts ?? exports.DEFAULT_RESTART_HEALTH_ATTEMPTS;
    const delayMs = params.delayMs ?? exports.DEFAULT_RESTART_HEALTH_DELAY_MS;
    let snapshot = await inspectGatewayPortHealth(params.port);
    for (let attempt = 0; attempt < attempts; attempt += 1) {
        if (snapshot.healthy) {
            return snapshot;
        }
        await (0, utils_js_1.sleep)(delayMs);
        snapshot = await inspectGatewayPortHealth(params.port);
    }
    return snapshot;
}
function renderPortUsageDiagnostics(snapshot) {
    const lines = [];
    if (snapshot.portUsage.status === "busy") {
        lines.push(...(0, ports_js_1.formatPortDiagnostics)(snapshot.portUsage));
    }
    else {
        lines.push(`Gateway port ${snapshot.portUsage.port} status: ${snapshot.portUsage.status}.`);
    }
    if (snapshot.portUsage.errors?.length) {
        lines.push(`Port diagnostics errors: ${snapshot.portUsage.errors.join("; ")}`);
    }
    return lines;
}
function renderRestartDiagnostics(snapshot) {
    const lines = [];
    const runtimeSummary = [
        snapshot.runtime.status ? `status=${snapshot.runtime.status}` : null,
        snapshot.runtime.state ? `state=${snapshot.runtime.state}` : null,
        snapshot.runtime.pid != null ? `pid=${snapshot.runtime.pid}` : null,
        snapshot.runtime.lastExitStatus != null ? `lastExit=${snapshot.runtime.lastExitStatus}` : null,
    ]
        .filter(Boolean)
        .join(", ");
    if (runtimeSummary) {
        lines.push(`Service runtime: ${runtimeSummary}`);
    }
    lines.push(...renderPortUsageDiagnostics(snapshot));
    return lines;
}
function renderGatewayPortHealthDiagnostics(snapshot) {
    return renderPortUsageDiagnostics(snapshot);
}
async function terminateStaleGatewayPids(pids) {
    const targets = Array.from(new Set(pids.filter((pid) => Number.isFinite(pid) && pid > 0)));
    for (const pid of targets) {
        (0, kill_tree_js_1.killProcessTree)(pid, { graceMs: 300 });
    }
    if (targets.length > 0) {
        await (0, utils_js_1.sleep)(500);
    }
    return targets;
}
