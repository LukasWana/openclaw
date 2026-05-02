"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.printDaemonStatus = printDaemonStatus;
const issue_format_js_1 = require("../../config/issue-format.js");
const constants_js_1 = require("../../daemon/constants.js");
const inspect_js_1 = require("../../daemon/inspect.js");
const launchd_js_1 = require("../../daemon/launchd.js");
const systemd_hints_js_1 = require("../../daemon/systemd-hints.js");
const systemd_unavailable_js_1 = require("../../daemon/systemd-unavailable.js");
const control_ui_links_js_1 = require("../../gateway/control-ui-links.js");
const wsl_js_1 = require("../../infra/wsl.js");
const runtime_js_1 = require("../../runtime.js");
const theme_js_1 = require("../../terminal/theme.js");
const utils_js_1 = require("../../utils.js");
const command_format_js_1 = require("../command-format.js");
const shared_js_1 = require("./shared.js");
const status_gather_js_1 = require("./status.gather.js");
function sanitizeDaemonStatusForJson(status) {
    const command = status.service.command;
    if (!command?.environment) {
        return status;
    }
    const safeEnv = (0, shared_js_1.filterDaemonEnv)(command.environment);
    const nextCommand = {
        ...command,
        environment: Object.keys(safeEnv).length > 0 ? safeEnv : undefined,
    };
    return {
        ...status,
        service: {
            ...status.service,
            command: nextCommand,
        },
    };
}
function printDaemonStatus(status, opts) {
    if (opts.json) {
        const sanitized = sanitizeDaemonStatusForJson(status);
        runtime_js_1.defaultRuntime.writeJson(sanitized);
        return;
    }
    const { rich, label, accent, infoText, okText, warnText, errorText } = (0, shared_js_1.createCliStatusTextStyles)();
    const spacer = () => runtime_js_1.defaultRuntime.log("");
    const { service, rpc, extraServices } = status;
    const serviceStatus = service.loaded
        ? okText(service.loadedText)
        : warnText(service.notLoadedText);
    runtime_js_1.defaultRuntime.log(`${label("Service:")} ${accent(service.label)} (${serviceStatus})`);
    if (status.logFile) {
        runtime_js_1.defaultRuntime.log(`${label("File logs:")} ${infoText((0, utils_js_1.shortenHomePath)(status.logFile))}`);
    }
    if (service.command?.programArguments?.length) {
        runtime_js_1.defaultRuntime.log(`${label("Command:")} ${infoText(service.command.programArguments.join(" "))}`);
    }
    if (service.command?.sourcePath) {
        runtime_js_1.defaultRuntime.log(`${label("Service file:")} ${infoText((0, utils_js_1.shortenHomePath)(service.command.sourcePath))}`);
    }
    if (service.command?.workingDirectory) {
        runtime_js_1.defaultRuntime.log(`${label("Working dir:")} ${infoText((0, utils_js_1.shortenHomePath)(service.command.workingDirectory))}`);
    }
    const daemonEnvLines = (0, shared_js_1.safeDaemonEnv)(service.command?.environment);
    if (daemonEnvLines.length > 0) {
        runtime_js_1.defaultRuntime.log(`${label("Service env:")} ${daemonEnvLines.join(" ")}`);
    }
    spacer();
    if (service.configAudit?.issues.length) {
        runtime_js_1.defaultRuntime.error(warnText("Service config looks out of date or non-standard."));
        for (const issue of service.configAudit.issues) {
            const detail = issue.detail ? ` (${issue.detail})` : "";
            runtime_js_1.defaultRuntime.error(`${warnText("Service config issue:")} ${issue.message}${detail}`);
        }
        runtime_js_1.defaultRuntime.error(warnText(`Recommendation: run "${(0, command_format_js_1.formatCliCommand)("openclaw doctor")}" (or "${(0, command_format_js_1.formatCliCommand)("openclaw doctor --repair")}").`));
    }
    if (status.config) {
        const cliCfg = `${(0, utils_js_1.shortenHomePath)(status.config.cli.path)}${status.config.cli.exists ? "" : " (missing)"}${status.config.cli.valid ? "" : " (invalid)"}`;
        runtime_js_1.defaultRuntime.log(`${label("Config (cli):")} ${infoText(cliCfg)}`);
        if (!status.config.cli.valid && status.config.cli.issues?.length) {
            for (const issue of status.config.cli.issues.slice(0, 5)) {
                runtime_js_1.defaultRuntime.error(`${errorText("Config issue:")} ${(0, issue_format_js_1.formatConfigIssueLine)(issue, "", { normalizeRoot: true })}`);
            }
        }
        if (status.config.daemon) {
            const daemonCfg = `${(0, utils_js_1.shortenHomePath)(status.config.daemon.path)}${status.config.daemon.exists ? "" : " (missing)"}${status.config.daemon.valid ? "" : " (invalid)"}`;
            runtime_js_1.defaultRuntime.log(`${label("Config (service):")} ${infoText(daemonCfg)}`);
            if (!status.config.daemon.valid && status.config.daemon.issues?.length) {
                for (const issue of status.config.daemon.issues.slice(0, 5)) {
                    runtime_js_1.defaultRuntime.error(`${errorText("Service config issue:")} ${(0, issue_format_js_1.formatConfigIssueLine)(issue, "", { normalizeRoot: true })}`);
                }
            }
        }
        if (status.config.mismatch) {
            runtime_js_1.defaultRuntime.error(errorText("Root cause: CLI and service are using different config paths (likely a profile/state-dir mismatch)."));
            runtime_js_1.defaultRuntime.error(errorText(`Fix: rerun \`${(0, command_format_js_1.formatCliCommand)("openclaw gateway install --force")}\` from the same --profile / OPENCLAW_STATE_DIR you expect.`));
        }
        spacer();
    }
    if (status.gateway) {
        const bindHost = status.gateway.bindHost ?? "n/a";
        runtime_js_1.defaultRuntime.log(`${label("Gateway:")} bind=${infoText(status.gateway.bindMode)} (${infoText(bindHost)}), port=${infoText(String(status.gateway.port))} (${infoText(status.gateway.portSource)})`);
        runtime_js_1.defaultRuntime.log(`${label("Probe target:")} ${infoText(status.gateway.probeUrl)}`);
        const controlUiEnabled = status.config?.daemon?.controlUi?.enabled ?? true;
        if (!controlUiEnabled) {
            runtime_js_1.defaultRuntime.log(`${label("Dashboard:")} ${warnText("disabled")}`);
        }
        else {
            const links = (0, control_ui_links_js_1.resolveControlUiLinks)({
                port: status.gateway.port,
                bind: status.gateway.bindMode,
                customBindHost: status.gateway.customBindHost,
                basePath: status.config?.daemon?.controlUi?.basePath,
            });
            runtime_js_1.defaultRuntime.log(`${label("Dashboard:")} ${infoText(links.httpUrl)}`);
        }
        if (status.gateway.probeNote) {
            runtime_js_1.defaultRuntime.log(`${label("Probe note:")} ${infoText(status.gateway.probeNote)}`);
        }
        spacer();
    }
    const runtimeLine = (0, shared_js_1.formatRuntimeStatus)(service.runtime);
    if (runtimeLine) {
        const runtimeColor = (0, shared_js_1.resolveRuntimeStatusColor)(service.runtime?.status);
        runtime_js_1.defaultRuntime.log(`${label("Runtime:")} ${(0, theme_js_1.colorize)(rich, runtimeColor, runtimeLine)}`);
    }
    if (rpc && !rpc.ok && service.loaded && service.runtime?.status === "running") {
        runtime_js_1.defaultRuntime.log(warnText("Warm-up: launch agents can take a few seconds. Try again shortly."));
    }
    if (rpc) {
        if (rpc.ok) {
            runtime_js_1.defaultRuntime.log(`${label("RPC probe:")} ${okText("ok")}`);
        }
        else {
            runtime_js_1.defaultRuntime.error(`${label("RPC probe:")} ${errorText("failed")}`);
            if (rpc.authWarning) {
                runtime_js_1.defaultRuntime.error(`${label("RPC auth:")} ${warnText(rpc.authWarning)}`);
            }
            if (rpc.url) {
                runtime_js_1.defaultRuntime.error(`${label("RPC target:")} ${rpc.url}`);
            }
            const lines = (rpc.error ?? "unknown").split(/\r?\n/).filter(Boolean);
            for (const line of lines.slice(0, 12)) {
                runtime_js_1.defaultRuntime.error(`  ${errorText(line)}`);
            }
        }
        spacer();
    }
    if (status.health &&
        status.health.staleGatewayPids.length > 0 &&
        service.runtime?.status === "running" &&
        typeof service.runtime.pid === "number") {
        runtime_js_1.defaultRuntime.error(errorText(`Gateway runtime PID does not own the listening port. Other gateway process(es) are listening: ${status.health.staleGatewayPids.join(", ")}`));
        runtime_js_1.defaultRuntime.error(errorText(`Fix: run ${(0, command_format_js_1.formatCliCommand)("openclaw gateway restart")} and re-check with ${(0, command_format_js_1.formatCliCommand)("openclaw gateway status --deep")}.`));
        spacer();
    }
    const systemdUnavailable = process.platform === "linux" && (0, systemd_hints_js_1.isSystemdUnavailableDetail)(service.runtime?.detail);
    if (systemdUnavailable) {
        const container = Boolean((0, shared_js_1.resolveDaemonContainerContext)(service.command?.environment ?? process.env));
        runtime_js_1.defaultRuntime.error(errorText("systemd user services unavailable."));
        for (const hint of (0, systemd_hints_js_1.renderSystemdUnavailableHints)({
            wsl: (0, wsl_js_1.isWSLEnv)(),
            kind: (0, systemd_unavailable_js_1.classifySystemdUnavailableDetail)(service.runtime?.detail),
            container,
        })) {
            runtime_js_1.defaultRuntime.error(errorText(hint));
        }
        spacer();
    }
    if (service.runtime?.missingUnit) {
        runtime_js_1.defaultRuntime.error(errorText("Service unit not found."));
        for (const hint of (0, shared_js_1.renderRuntimeHints)(service.runtime, process.env, status.logFile)) {
            runtime_js_1.defaultRuntime.error(errorText(hint));
        }
    }
    else if (service.loaded && service.runtime?.status === "stopped") {
        runtime_js_1.defaultRuntime.error(errorText("Service is loaded but not running (likely exited immediately)."));
        for (const hint of (0, shared_js_1.renderRuntimeHints)(service.runtime, service.command?.environment ?? process.env, status.logFile)) {
            runtime_js_1.defaultRuntime.error(errorText(hint));
        }
        spacer();
    }
    if (service.runtime?.cachedLabel) {
        const env = service.command?.environment ?? process.env;
        const labelValue = (0, constants_js_1.resolveGatewayLaunchAgentLabel)(env.OPENCLAW_PROFILE);
        runtime_js_1.defaultRuntime.error(errorText(`LaunchAgent label cached but plist missing. Clear with: launchctl bootout gui/$UID/${labelValue}`));
        runtime_js_1.defaultRuntime.error(errorText(`Then reinstall: ${(0, command_format_js_1.formatCliCommand)("openclaw gateway install")}`));
        spacer();
    }
    for (const line of (0, status_gather_js_1.renderPortDiagnosticsForCli)(status, rpc?.ok)) {
        runtime_js_1.defaultRuntime.error(errorText(line));
    }
    if (status.port) {
        const addrs = (0, status_gather_js_1.resolvePortListeningAddresses)(status);
        if (addrs.length > 0) {
            runtime_js_1.defaultRuntime.log(`${label("Listening:")} ${infoText(addrs.join(", "))}`);
        }
    }
    if (status.portCli && status.portCli.port !== status.port?.port) {
        runtime_js_1.defaultRuntime.log(`${label("Note:")} CLI config resolves gateway port=${status.portCli.port} (${status.portCli.status}).`);
    }
    if (service.loaded &&
        service.runtime?.status === "running" &&
        status.port &&
        status.port.status !== "busy") {
        runtime_js_1.defaultRuntime.error(errorText(`Gateway port ${status.port.port} is not listening (service appears running).`));
        if (status.lastError) {
            runtime_js_1.defaultRuntime.error(`${errorText("Last gateway error:")} ${status.lastError}`);
        }
        if (process.platform === "linux") {
            const env = service.command?.environment ?? process.env;
            const unit = (0, constants_js_1.resolveGatewaySystemdServiceName)(env.OPENCLAW_PROFILE);
            runtime_js_1.defaultRuntime.error(errorText(`Logs: journalctl --user -u ${unit}.service -n 200 --no-pager`));
        }
        else if (process.platform === "darwin") {
            const logs = (0, launchd_js_1.resolveGatewayLogPaths)(service.command?.environment ?? process.env);
            runtime_js_1.defaultRuntime.error(`${errorText("Logs:")} ${(0, utils_js_1.shortenHomePath)(logs.stdoutPath)}`);
            runtime_js_1.defaultRuntime.error(`${errorText("Errors:")} ${(0, utils_js_1.shortenHomePath)(logs.stderrPath)}`);
        }
        spacer();
    }
    if (extraServices.length > 0) {
        runtime_js_1.defaultRuntime.error(errorText("Other gateway-like services detected (best effort):"));
        for (const svc of extraServices) {
            runtime_js_1.defaultRuntime.error(`- ${errorText(svc.label)} (${svc.scope}, ${svc.detail})`);
        }
        for (const hint of (0, inspect_js_1.renderGatewayServiceCleanupHints)()) {
            runtime_js_1.defaultRuntime.error(`${errorText("Cleanup hint:")} ${hint}`);
        }
        spacer();
    }
    if (extraServices.length > 0) {
        runtime_js_1.defaultRuntime.error(errorText("Recommendation: run a single gateway per machine for most setups. One gateway supports multiple agents (see docs: /gateway#multiple-gateways-same-host)."));
        runtime_js_1.defaultRuntime.error(errorText("If you need multiple gateways (e.g., a rescue bot on the same host), isolate ports + config/state (see docs: /gateway#multiple-gateways-same-host)."));
        spacer();
    }
    runtime_js_1.defaultRuntime.log(`${label("Troubles:")} run ${(0, command_format_js_1.formatCliCommand)("openclaw status")}`);
    runtime_js_1.defaultRuntime.log(`${label("Troubleshooting:")} https://docs.openclaw.ai/troubleshooting`);
}
