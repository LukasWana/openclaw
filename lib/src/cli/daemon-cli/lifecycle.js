"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runDaemonUninstall = runDaemonUninstall;
exports.runDaemonStart = runDaemonStart;
exports.runDaemonStop = runDaemonStop;
exports.runDaemonRestart = runDaemonRestart;
const commands_flags_js_1 = require("../../config/commands.flags.js");
const config_js_1 = require("../../config/config.js");
const service_js_1 = require("../../daemon/service.js");
const probe_js_1 = require("../../gateway/probe.js");
const gateway_processes_js_1 = require("../../infra/gateway-processes.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const theme_js_1 = require("../../terminal/theme.js");
const command_format_js_1 = require("../command-format.js");
const launchd_recovery_js_1 = require("./launchd-recovery.js");
const lifecycle_core_js_1 = require("./lifecycle-core.js");
const restart_health_js_1 = require("./restart-health.js");
const shared_js_1 = require("./shared.js");
const POST_RESTART_HEALTH_ATTEMPTS = restart_health_js_1.DEFAULT_RESTART_HEALTH_ATTEMPTS;
const POST_RESTART_HEALTH_DELAY_MS = restart_health_js_1.DEFAULT_RESTART_HEALTH_DELAY_MS;
function formatRestartFailure(params) {
    if (params.health.waitOutcome === "stopped-free") {
        const elapsedSeconds = Math.max(1, Math.round((params.health.elapsedMs ?? 0) / 1000));
        return {
            statusLine: `Gateway restart failed after ${elapsedSeconds}s: service stayed stopped and port ${params.port} stayed free.`,
            failMessage: `Gateway restart failed after ${elapsedSeconds}s: service stayed stopped and health checks never came up.`,
        };
    }
    return {
        statusLine: `Timed out after ${params.timeoutSeconds}s waiting for gateway port ${params.port} to become healthy.`,
        failMessage: `Gateway restart timed out after ${params.timeoutSeconds}s waiting for health checks.`,
    };
}
async function resolveGatewayLifecyclePort(service = (0, service_js_1.resolveGatewayService)()) {
    const command = await service.readCommand(process.env).catch(() => null);
    const serviceEnv = command?.environment ?? undefined;
    const mergedEnv = {
        ...process.env,
        ...(serviceEnv ?? undefined),
    };
    const portFromArgs = (0, shared_js_1.parsePortFromArgs)(command?.programArguments);
    return portFromArgs ?? (0, config_js_1.resolveGatewayPort)(await (0, config_js_1.readBestEffortConfig)(), mergedEnv);
}
function resolveGatewayPortFallback() {
    return (0, config_js_1.readBestEffortConfig)()
        .then((cfg) => (0, config_js_1.resolveGatewayPort)(cfg, process.env))
        .catch(() => (0, config_js_1.resolveGatewayPort)(undefined, process.env));
}
async function assertUnmanagedGatewayRestartEnabled(port) {
    const cfg = await (0, config_js_1.readBestEffortConfig)().catch(() => undefined);
    const tlsEnabled = !!cfg?.gateway?.tls?.enabled;
    const scheme = tlsEnabled ? "wss" : "ws";
    const probe = await (0, probe_js_1.probeGateway)({
        url: `${scheme}://127.0.0.1:${port}`,
        auth: {
            token: (0, string_coerce_js_1.normalizeOptionalString)(process.env.OPENCLAW_GATEWAY_TOKEN),
            password: (0, string_coerce_js_1.normalizeOptionalString)(process.env.OPENCLAW_GATEWAY_PASSWORD),
        },
        timeoutMs: 1000,
    }).catch(() => null);
    if (!probe?.ok) {
        return;
    }
    if (!(0, commands_flags_js_1.isRestartEnabled)(probe.configSnapshot)) {
        throw new Error("Gateway restart is disabled in the running gateway config (commands.restart=false); unmanaged SIGUSR1 restart would be ignored");
    }
}
function resolveVerifiedGatewayListenerPids(port) {
    return (0, gateway_processes_js_1.findVerifiedGatewayListenerPidsOnPortSync)(port).filter((pid) => Number.isFinite(pid) && pid > 0);
}
async function stopGatewayWithoutServiceManager(port) {
    const pids = resolveVerifiedGatewayListenerPids(port);
    if (pids.length === 0) {
        return null;
    }
    for (const pid of pids) {
        (0, gateway_processes_js_1.signalVerifiedGatewayPidSync)(pid, "SIGTERM");
    }
    return {
        result: "stopped",
        message: `Gateway stop signal sent to unmanaged process${pids.length === 1 ? "" : "es"} on port ${port}: ${(0, gateway_processes_js_1.formatGatewayPidList)(pids)}.`,
    };
}
async function restartGatewayWithoutServiceManager(port) {
    await assertUnmanagedGatewayRestartEnabled(port);
    const pids = resolveVerifiedGatewayListenerPids(port);
    if (pids.length === 0) {
        return null;
    }
    if (pids.length > 1) {
        throw new Error(`multiple gateway processes are listening on port ${port}: ${(0, gateway_processes_js_1.formatGatewayPidList)(pids)}; use "openclaw gateway status --deep" before retrying restart`);
    }
    (0, gateway_processes_js_1.signalVerifiedGatewayPidSync)(pids[0], "SIGUSR1");
    return {
        result: "restarted",
        message: `Gateway restart signal sent to unmanaged process on port ${port}: ${pids[0]}.`,
    };
}
async function runDaemonUninstall(opts = {}) {
    return await (0, lifecycle_core_js_1.runServiceUninstall)({
        serviceNoun: "Gateway",
        service: (0, service_js_1.resolveGatewayService)(),
        opts,
        stopBeforeUninstall: true,
        assertNotLoadedAfterUninstall: true,
    });
}
async function runDaemonStart(opts = {}) {
    return await (0, lifecycle_core_js_1.runServiceStart)({
        serviceNoun: "Gateway",
        service: (0, service_js_1.resolveGatewayService)(),
        renderStartHints: shared_js_1.renderGatewayServiceStartHints,
        onNotLoaded: process.platform === "darwin"
            ? async () => await (0, launchd_recovery_js_1.recoverInstalledLaunchAgent)({ result: "started" })
            : undefined,
        opts,
    });
}
async function runDaemonStop(opts = {}) {
    const service = (0, service_js_1.resolveGatewayService)();
    let gatewayPortPromise;
    return await (0, lifecycle_core_js_1.runServiceStop)({
        serviceNoun: "Gateway",
        service,
        opts,
        onNotLoaded: async () => {
            gatewayPortPromise ?? (gatewayPortPromise = resolveGatewayLifecyclePort(service).catch(() => resolveGatewayPortFallback()));
            return await stopGatewayWithoutServiceManager(await gatewayPortPromise);
        },
    });
}
/**
 * Restart the gateway service service.
 * @returns `true` if restart succeeded, `false` if the service was not loaded.
 * Throws/exits on check or restart failures.
 */
async function runDaemonRestart(opts = {}) {
    const json = Boolean(opts.json);
    const service = (0, service_js_1.resolveGatewayService)();
    let restartedWithoutServiceManager = false;
    const restartPort = await resolveGatewayLifecyclePort(service).catch(() => resolveGatewayPortFallback());
    const restartWaitMs = POST_RESTART_HEALTH_ATTEMPTS * POST_RESTART_HEALTH_DELAY_MS;
    const restartWaitSeconds = Math.round(restartWaitMs / 1000);
    return await (0, lifecycle_core_js_1.runServiceRestart)({
        serviceNoun: "Gateway",
        service,
        renderStartHints: shared_js_1.renderGatewayServiceStartHints,
        opts,
        checkTokenDrift: true,
        onNotLoaded: async () => {
            const handled = await restartGatewayWithoutServiceManager(restartPort);
            if (handled) {
                restartedWithoutServiceManager = true;
                return handled;
            }
            return await (0, launchd_recovery_js_1.recoverInstalledLaunchAgent)({ result: "restarted" });
        },
        postRestartCheck: async ({ warnings, fail, stdout }) => {
            if (restartedWithoutServiceManager) {
                const health = await (0, restart_health_js_1.waitForGatewayHealthyListener)({
                    port: restartPort,
                    attempts: POST_RESTART_HEALTH_ATTEMPTS,
                    delayMs: POST_RESTART_HEALTH_DELAY_MS,
                });
                if (health.healthy) {
                    return undefined;
                }
                const diagnostics = (0, restart_health_js_1.renderGatewayPortHealthDiagnostics)(health);
                const timeoutLine = `Timed out after ${restartWaitSeconds}s waiting for gateway port ${restartPort} to become healthy.`;
                if (!json) {
                    runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(timeoutLine));
                    for (const line of diagnostics) {
                        runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted(line));
                    }
                }
                else {
                    warnings.push(timeoutLine);
                    warnings.push(...diagnostics);
                }
                fail(`Gateway restart timed out after ${restartWaitSeconds}s waiting for health checks.`, [
                    (0, command_format_js_1.formatCliCommand)("openclaw gateway status --deep"),
                    (0, command_format_js_1.formatCliCommand)("openclaw doctor"),
                ]);
                throw new Error("unreachable after gateway restart health failure");
            }
            let health = await (0, restart_health_js_1.waitForGatewayHealthyRestart)({
                service,
                port: restartPort,
                attempts: POST_RESTART_HEALTH_ATTEMPTS,
                delayMs: POST_RESTART_HEALTH_DELAY_MS,
                includeUnknownListenersAsStale: process.platform === "win32",
            });
            if (!health.healthy && health.staleGatewayPids.length > 0) {
                const staleMsg = `Found stale gateway process(es): ${health.staleGatewayPids.join(", ")}.`;
                warnings.push(staleMsg);
                if (!json) {
                    runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(staleMsg));
                    runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted("Stopping stale process(es) and retrying restart..."));
                }
                await (0, restart_health_js_1.terminateStaleGatewayPids)(health.staleGatewayPids);
                const retryRestart = await service.restart({ env: process.env, stdout });
                if (retryRestart.outcome === "scheduled") {
                    return retryRestart;
                }
                health = await (0, restart_health_js_1.waitForGatewayHealthyRestart)({
                    service,
                    port: restartPort,
                    attempts: POST_RESTART_HEALTH_ATTEMPTS,
                    delayMs: POST_RESTART_HEALTH_DELAY_MS,
                    includeUnknownListenersAsStale: process.platform === "win32",
                });
            }
            if (health.healthy) {
                return undefined;
            }
            const diagnostics = (0, restart_health_js_1.renderRestartDiagnostics)(health);
            const failure = formatRestartFailure({
                health,
                port: restartPort,
                timeoutSeconds: restartWaitSeconds,
            });
            const runningNoPortLine = health.runtime.status === "running" && health.portUsage.status === "free"
                ? `Gateway process is running but port ${restartPort} is still free (startup hang/crash loop or very slow VM startup).`
                : null;
            if (!json) {
                runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(failure.statusLine));
                if (runningNoPortLine) {
                    runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(runningNoPortLine));
                }
                for (const line of diagnostics) {
                    runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted(line));
                }
            }
            else {
                warnings.push(failure.statusLine);
                if (runningNoPortLine) {
                    warnings.push(runningNoPortLine);
                }
                warnings.push(...diagnostics);
            }
            fail(failure.failMessage, [
                (0, command_format_js_1.formatCliCommand)("openclaw gateway status --deep"),
                (0, command_format_js_1.formatCliCommand)("openclaw doctor"),
            ]);
            throw new Error("unreachable after gateway restart failure");
        },
    });
}
