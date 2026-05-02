"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeRepairGatewayDaemon = maybeRepairGatewayDaemon;
const command_format_js_1 = require("../cli/command-format.js");
const config_js_1 = require("../config/config.js");
const constants_js_1 = require("../daemon/constants.js");
const diagnostics_js_1 = require("../daemon/diagnostics.js");
const launchd_js_1 = require("../daemon/launchd.js");
const service_js_1 = require("../daemon/service.js");
const systemd_hints_js_1 = require("../daemon/systemd-hints.js");
const systemd_js_1 = require("../daemon/systemd.js");
const ports_js_1 = require("../infra/ports.js");
const wsl_js_1 = require("../infra/wsl.js");
const note_js_1 = require("../terminal/note.js");
const utils_js_1 = require("../utils.js");
const daemon_install_helpers_js_1 = require("./daemon-install-helpers.js");
const daemon_runtime_js_1 = require("./daemon-runtime.js");
const doctor_format_js_1 = require("./doctor-format.js");
const gateway_install_token_js_1 = require("./gateway-install-token.js");
const health_format_js_1 = require("./health-format.js");
const health_js_1 = require("./health.js");
async function maybeRepairLaunchAgentBootstrap(params) {
    if (process.platform !== "darwin") {
        return false;
    }
    const listed = await (0, launchd_js_1.isLaunchAgentListed)({ env: params.env });
    if (!listed) {
        return false;
    }
    const loaded = await (0, launchd_js_1.isLaunchAgentLoaded)({ env: params.env });
    if (loaded) {
        return false;
    }
    const plistExists = await (0, launchd_js_1.launchAgentPlistExists)(params.env);
    if (!plistExists) {
        return false;
    }
    (0, note_js_1.note)("LaunchAgent is listed but not loaded in launchd.", `${params.title} LaunchAgent`);
    const shouldFix = await params.prompter.confirmRuntimeRepair({
        message: `Repair ${params.title} LaunchAgent bootstrap now?`,
        initialValue: true,
    });
    if (!shouldFix) {
        return false;
    }
    params.runtime.log(`Bootstrapping ${params.title} LaunchAgent...`);
    const repair = await (0, launchd_js_1.repairLaunchAgentBootstrap)({ env: params.env });
    if (!repair.ok) {
        params.runtime.error(`${params.title} LaunchAgent bootstrap failed: ${repair.detail ?? "unknown error"}`);
        return false;
    }
    const verified = await (0, launchd_js_1.isLaunchAgentLoaded)({ env: params.env });
    if (!verified) {
        params.runtime.error(`${params.title} LaunchAgent still not loaded after repair.`);
        return false;
    }
    (0, note_js_1.note)(`${params.title} LaunchAgent repaired.`, `${params.title} LaunchAgent`);
    return true;
}
async function maybeRepairGatewayDaemon(params) {
    if (params.healthOk) {
        return;
    }
    const service = (0, service_js_1.resolveGatewayService)();
    // systemd can throw in containers/WSL; treat as "not loaded" and fall back to hints.
    let loaded = false;
    try {
        loaded = await service.isLoaded({ env: process.env });
    }
    catch {
        loaded = false;
    }
    let serviceRuntime;
    if (loaded) {
        serviceRuntime = await service.readRuntime(process.env).catch(() => undefined);
    }
    if (process.platform === "darwin" && params.cfg.gateway?.mode !== "remote") {
        const gatewayRepaired = await maybeRepairLaunchAgentBootstrap({
            env: process.env,
            title: "Gateway",
            runtime: params.runtime,
            prompter: params.prompter,
        });
        await maybeRepairLaunchAgentBootstrap({
            env: {
                ...process.env,
                OPENCLAW_LAUNCHD_LABEL: (0, constants_js_1.resolveNodeLaunchAgentLabel)(),
            },
            title: "Node",
            runtime: params.runtime,
            prompter: params.prompter,
        });
        if (gatewayRepaired) {
            loaded = await service.isLoaded({ env: process.env });
            if (loaded) {
                serviceRuntime = await service.readRuntime(process.env).catch(() => undefined);
            }
        }
    }
    if (params.cfg.gateway?.mode !== "remote") {
        const port = (0, config_js_1.resolveGatewayPort)(params.cfg, process.env);
        const diagnostics = await (0, ports_js_1.inspectPortUsage)(port);
        if (diagnostics.status === "busy") {
            (0, note_js_1.note)((0, ports_js_1.formatPortDiagnostics)(diagnostics).join("\n"), "Gateway port");
        }
        else if (loaded && serviceRuntime?.status === "running") {
            const lastError = await (0, diagnostics_js_1.readLastGatewayErrorLine)(process.env);
            if (lastError) {
                (0, note_js_1.note)(`Last gateway error: ${lastError}`, "Gateway");
            }
        }
    }
    if (!loaded) {
        if (process.platform === "linux") {
            const systemdAvailable = await (0, systemd_js_1.isSystemdUserServiceAvailable)().catch(() => false);
            if (!systemdAvailable) {
                const wsl = await (0, wsl_js_1.isWSL)();
                (0, note_js_1.note)((0, systemd_hints_js_1.renderSystemdUnavailableHints)({ wsl, kind: "generic_unavailable" }).join("\n"), "Gateway");
                return;
            }
        }
        (0, note_js_1.note)("Gateway service not installed.", "Gateway");
        if (params.cfg.gateway?.mode !== "remote") {
            const install = await params.prompter.confirmRuntimeRepair({
                message: "Install gateway service now?",
                initialValue: true,
            });
            if (install) {
                const daemonRuntime = await params.prompter.select({
                    message: "Gateway service runtime",
                    options: daemon_runtime_js_1.GATEWAY_DAEMON_RUNTIME_OPTIONS,
                    initialValue: daemon_runtime_js_1.DEFAULT_GATEWAY_DAEMON_RUNTIME,
                }, daemon_runtime_js_1.DEFAULT_GATEWAY_DAEMON_RUNTIME);
                const tokenResolution = await (0, gateway_install_token_js_1.resolveGatewayInstallToken)({
                    config: params.cfg,
                    env: process.env,
                });
                for (const warning of tokenResolution.warnings) {
                    (0, note_js_1.note)(warning, "Gateway");
                }
                if (tokenResolution.unavailableReason) {
                    (0, note_js_1.note)([
                        "Gateway service install aborted.",
                        tokenResolution.unavailableReason,
                        "Fix gateway auth config/token input and rerun doctor.",
                    ].join("\n"), "Gateway");
                    return;
                }
                const port = (0, config_js_1.resolveGatewayPort)(params.cfg, process.env);
                const { programArguments, workingDirectory, environment } = await (0, daemon_install_helpers_js_1.buildGatewayInstallPlan)({
                    env: process.env,
                    port,
                    runtime: daemonRuntime,
                    warn: (message, title) => (0, note_js_1.note)(message, title),
                    config: params.cfg,
                });
                try {
                    await service.install({
                        env: process.env,
                        stdout: process.stdout,
                        programArguments,
                        workingDirectory,
                        environment,
                    });
                }
                catch (err) {
                    (0, note_js_1.note)(`Gateway service install failed: ${String(err)}`, "Gateway");
                    (0, note_js_1.note)((0, daemon_install_helpers_js_1.gatewayInstallErrorHint)(), "Gateway");
                }
            }
        }
        return;
    }
    const summary = (0, doctor_format_js_1.formatGatewayRuntimeSummary)(serviceRuntime);
    const hints = (0, doctor_format_js_1.buildGatewayRuntimeHints)(serviceRuntime, {
        platform: process.platform,
        env: process.env,
    });
    if (summary || hints.length > 0) {
        const lines = [];
        if (summary) {
            lines.push(`Runtime: ${summary}`);
        }
        lines.push(...hints);
        (0, note_js_1.note)(lines.join("\n"), "Gateway");
    }
    if (serviceRuntime?.status !== "running") {
        const start = await params.prompter.confirmRuntimeRepair({
            message: "Start gateway service now?",
            initialValue: true,
        });
        if (start) {
            const restartResult = await service.restart({
                env: process.env,
                stdout: process.stdout,
            });
            const restartStatus = (0, service_js_1.describeGatewayServiceRestart)("Gateway", restartResult);
            if (!restartStatus.scheduled) {
                await (0, utils_js_1.sleep)(1500);
            }
            else {
                (0, note_js_1.note)(restartStatus.message, "Gateway");
            }
        }
    }
    if (process.platform === "darwin") {
        const label = (0, constants_js_1.resolveGatewayLaunchAgentLabel)(process.env.OPENCLAW_PROFILE);
        (0, note_js_1.note)(`LaunchAgent loaded; stopping requires "${(0, command_format_js_1.formatCliCommand)("openclaw gateway stop")}" or launchctl bootout gui/$UID/${label}.`, "Gateway");
    }
    if (serviceRuntime?.status === "running") {
        const restart = await params.prompter.confirmRuntimeRepair({
            message: "Restart gateway service now?",
            initialValue: true,
        });
        if (restart) {
            const restartResult = await service.restart({
                env: process.env,
                stdout: process.stdout,
            });
            const restartStatus = (0, service_js_1.describeGatewayServiceRestart)("Gateway", restartResult);
            if (restartStatus.scheduled) {
                (0, note_js_1.note)(restartStatus.message, "Gateway");
                return;
            }
            await (0, utils_js_1.sleep)(1500);
            try {
                await (0, health_js_1.healthCommand)({ json: false, timeoutMs: 10000 }, params.runtime);
            }
            catch (err) {
                const message = String(err);
                if (message.includes("gateway closed")) {
                    (0, note_js_1.note)("Gateway not running.", "Gateway");
                    (0, note_js_1.note)(params.gatewayDetailsMessage, "Gateway connection");
                }
                else {
                    params.runtime.error((0, health_format_js_1.formatHealthCheckFailure)(err));
                }
            }
        }
    }
}
