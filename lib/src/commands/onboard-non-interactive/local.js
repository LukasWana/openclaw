"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveInstallDaemonGatewayHealthTiming = resolveInstallDaemonGatewayHealthTiming;
exports.resolveGatewayHealthProbeToken = resolveGatewayHealthProbeToken;
exports.runNonInteractiveLocalSetup = runNonInteractiveLocalSetup;
const command_format_js_1 = require("../../cli/command-format.js");
const config_js_1 = require("../../config/config.js");
const logging_js_1 = require("../../config/logging.js");
const auth_token_resolution_js_1 = require("../../gateway/auth-token-resolution.js");
const daemon_runtime_js_1 = require("../daemon-runtime.js");
const onboard_config_js_1 = require("../onboard-config.js");
const onboard_helpers_js_1 = require("../onboard-helpers.js");
const gateway_config_js_1 = require("./local/gateway-config.js");
const output_js_1 = require("./local/output.js");
const skills_config_js_1 = require("./local/skills-config.js");
const workspace_js_1 = require("./local/workspace.js");
const INSTALL_DAEMON_HEALTH_DEADLINE_MS = 45000;
const ATTACH_EXISTING_GATEWAY_HEALTH_DEADLINE_MS = 15000;
const INSTALL_DAEMON_HEALTH_PROBE_TIMEOUT_MS = 10000;
const WINDOWS_INSTALL_DAEMON_HEALTH_DEADLINE_MS = 90000;
const WINDOWS_INSTALL_DAEMON_HEALTH_PROBE_TIMEOUT_MS = 15000;
const INSTALL_DAEMON_HEALTH_COMMAND_TIMEOUT_MS = 10000;
const WINDOWS_INSTALL_DAEMON_HEALTH_COMMAND_TIMEOUT_MS = 90000;
function resolveInstallDaemonGatewayHealthTiming(platform = process.platform) {
    if (platform === "win32") {
        return {
            deadlineMs: WINDOWS_INSTALL_DAEMON_HEALTH_DEADLINE_MS,
            probeTimeoutMs: WINDOWS_INSTALL_DAEMON_HEALTH_PROBE_TIMEOUT_MS,
            healthCommandTimeoutMs: WINDOWS_INSTALL_DAEMON_HEALTH_COMMAND_TIMEOUT_MS,
        };
    }
    return {
        deadlineMs: INSTALL_DAEMON_HEALTH_DEADLINE_MS,
        probeTimeoutMs: INSTALL_DAEMON_HEALTH_PROBE_TIMEOUT_MS,
        healthCommandTimeoutMs: INSTALL_DAEMON_HEALTH_COMMAND_TIMEOUT_MS,
    };
}
async function collectGatewayHealthFailureDiagnostics() {
    const diagnostics = {};
    try {
        const { resolveGatewayService } = await Promise.resolve().then(() => __importStar(require("../../daemon/service.js")));
        const service = resolveGatewayService();
        const env = process.env;
        const [loaded, runtime] = await Promise.all([
            service.isLoaded({ env }).catch(() => false),
            service.readRuntime(env).catch(() => undefined),
        ]);
        diagnostics.service = {
            label: service.label,
            loaded,
            loadedText: service.loadedText,
            runtimeStatus: runtime?.status,
            state: runtime?.state,
            pid: runtime?.pid,
            lastExitStatus: runtime?.lastExitStatus,
            lastExitReason: runtime?.lastExitReason,
        };
    }
    catch (err) {
        diagnostics.inspectError = `service diagnostics failed: ${String(err)}`;
    }
    try {
        const { readLastGatewayErrorLine } = await Promise.resolve().then(() => __importStar(require("../../daemon/diagnostics.js")));
        diagnostics.lastGatewayError = (await readLastGatewayErrorLine(process.env)) ?? undefined;
    }
    catch (err) {
        diagnostics.inspectError = diagnostics.inspectError
            ? `${diagnostics.inspectError}; log diagnostics failed: ${String(err)}`
            : `log diagnostics failed: ${String(err)}`;
    }
    return diagnostics.service || diagnostics.lastGatewayError || diagnostics.inspectError
        ? diagnostics
        : undefined;
}
async function resolveGatewayHealthProbeToken(nextConfig) {
    const resolved = await (0, auth_token_resolution_js_1.resolveGatewayAuthToken)({
        cfg: nextConfig,
        env: process.env,
        envFallback: "no-secret-ref",
        unresolvedReasonStyle: "detailed",
    });
    const probeAuth = {};
    if (resolved.token) {
        probeAuth.token = resolved.token;
    }
    if (resolved.unresolvedRefReason) {
        probeAuth.unresolvedRefReason = resolved.unresolvedRefReason;
    }
    return probeAuth;
}
function formatGatewayHealthFailureDetail(params) {
    const detail = [params.probeDetail, params.unresolvedRefReason].filter(Boolean).join("\n");
    return detail || undefined;
}
async function runNonInteractiveLocalSetup(params) {
    const { opts, runtime, baseConfig, baseHash } = params;
    const mode = "local";
    const workspaceDir = (0, workspace_js_1.resolveNonInteractiveWorkspaceDir)({
        opts,
        baseConfig,
        defaultWorkspaceDir: onboard_helpers_js_1.DEFAULT_WORKSPACE,
    });
    let nextConfig = (0, onboard_config_js_1.applyLocalSetupWorkspaceConfig)(baseConfig, workspaceDir);
    const inferredAuthChoice = opts.authChoice
        ? undefined
        : (await Promise.resolve().then(() => __importStar(require("./local/auth-choice-inference.js")))).inferAuthChoiceFromFlags(opts, {
            config: nextConfig,
            workspaceDir,
            env: process.env,
        });
    if (!opts.authChoice && inferredAuthChoice && inferredAuthChoice.matches.length > 1) {
        runtime.error([
            "Multiple API key flags were provided for non-interactive setup.",
            "Use a single provider flag or pass --auth-choice explicitly.",
            `Flags: ${inferredAuthChoice.matches.map((match) => match.label).join(", ")}`,
        ].join("\n"));
        runtime.exit(1);
        return;
    }
    const authChoice = opts.authChoice ?? inferredAuthChoice?.choice ?? "skip";
    if (authChoice !== "skip") {
        const { applyNonInteractiveAuthChoice } = await Promise.resolve().then(() => __importStar(require("./local/auth-choice.js")));
        const nextConfigAfterAuth = await applyNonInteractiveAuthChoice({
            nextConfig,
            authChoice,
            opts,
            runtime,
            baseConfig,
        });
        if (!nextConfigAfterAuth) {
            return;
        }
        nextConfig = nextConfigAfterAuth;
    }
    const gatewayBasePort = (0, config_js_1.resolveGatewayPort)(baseConfig);
    const gatewayResult = (0, gateway_config_js_1.applyNonInteractiveGatewayConfig)({
        nextConfig,
        opts,
        runtime,
        defaultPort: gatewayBasePort,
    });
    if (!gatewayResult) {
        return;
    }
    nextConfig = gatewayResult.nextConfig;
    nextConfig = (0, skills_config_js_1.applyNonInteractiveSkillsConfig)({ nextConfig, opts, runtime });
    nextConfig = (0, onboard_helpers_js_1.applyWizardMetadata)(nextConfig, { command: "onboard", mode });
    await (0, config_js_1.replaceConfigFile)({
        nextConfig,
        ...(baseHash !== undefined ? { baseHash } : {}),
    });
    (0, logging_js_1.logConfigUpdated)(runtime);
    await (0, onboard_helpers_js_1.ensureWorkspaceAndSessions)(workspaceDir, runtime, {
        skipBootstrap: Boolean(nextConfig.agents?.defaults?.skipBootstrap),
    });
    const daemonRuntimeRaw = opts.daemonRuntime ?? daemon_runtime_js_1.DEFAULT_GATEWAY_DAEMON_RUNTIME;
    let daemonInstallStatus;
    if (opts.installDaemon) {
        const { installGatewayDaemonNonInteractive } = await Promise.resolve().then(() => __importStar(require("./local/daemon-install.js")));
        const daemonInstall = await installGatewayDaemonNonInteractive({
            nextConfig,
            opts,
            runtime,
            port: gatewayResult.port,
        });
        daemonInstallStatus = daemonInstall.installed
            ? {
                requested: true,
                installed: true,
            }
            : {
                requested: true,
                installed: false,
                skippedReason: daemonInstall.skippedReason,
            };
        if (!daemonInstall.installed && !opts.skipHealth) {
            (0, output_js_1.logNonInteractiveOnboardingFailure)({
                opts,
                runtime,
                mode,
                phase: "daemon-install",
                message: daemonInstall.skippedReason === "systemd-user-unavailable"
                    ? "Gateway service install is unavailable because systemd user services are not reachable in this Linux session."
                    : "Gateway service install did not complete successfully.",
                installDaemon: true,
                daemonInstall: {
                    requested: true,
                    installed: false,
                    skippedReason: daemonInstall.skippedReason,
                },
                daemonRuntime: daemonRuntimeRaw,
                hints: daemonInstall.skippedReason === "systemd-user-unavailable"
                    ? [
                        "Fix: rerun without `--install-daemon` for one-shot setup, or enable a working user-systemd session and retry.",
                        "If your auth profile uses env-backed refs, keep those env vars set in the shell that runs `openclaw gateway run` or `openclaw agent --local`.",
                    ]
                    : [`Run \`${(0, command_format_js_1.formatCliCommand)("openclaw gateway status --deep")}\` for more detail.`],
            });
            runtime.exit(1);
            return;
        }
    }
    if (!opts.skipHealth) {
        const { healthCommand } = await Promise.resolve().then(() => __importStar(require("../health.js")));
        const links = (0, onboard_helpers_js_1.resolveControlUiLinks)({
            bind: gatewayResult.bind,
            port: gatewayResult.port,
            customBindHost: nextConfig.gateway?.customBindHost,
            basePath: undefined,
        });
        const installDaemonGatewayHealthTiming = resolveInstallDaemonGatewayHealthTiming();
        const probeAuth = await resolveGatewayHealthProbeToken(nextConfig);
        const probe = await (0, onboard_helpers_js_1.waitForGatewayReachable)({
            url: links.wsUrl,
            token: probeAuth.token,
            deadlineMs: opts.installDaemon
                ? installDaemonGatewayHealthTiming.deadlineMs
                : ATTACH_EXISTING_GATEWAY_HEALTH_DEADLINE_MS,
            probeTimeoutMs: opts.installDaemon
                ? installDaemonGatewayHealthTiming.probeTimeoutMs
                : undefined,
        });
        if (!probe.ok) {
            const detail = formatGatewayHealthFailureDetail({
                probeDetail: probe.detail,
                unresolvedRefReason: probeAuth.unresolvedRefReason,
            });
            const diagnostics = opts.installDaemon
                ? await collectGatewayHealthFailureDiagnostics()
                : undefined;
            (0, output_js_1.logNonInteractiveOnboardingFailure)({
                opts,
                runtime,
                mode,
                phase: "gateway-health",
                message: `Gateway did not become reachable at ${links.wsUrl}.`,
                detail,
                gateway: {
                    wsUrl: links.wsUrl,
                    httpUrl: links.httpUrl,
                },
                installDaemon: Boolean(opts.installDaemon),
                daemonInstall: daemonInstallStatus,
                daemonRuntime: opts.installDaemon ? daemonRuntimeRaw : undefined,
                diagnostics,
                hints: !opts.installDaemon
                    ? [
                        "Non-interactive local setup only waits for an already-running gateway unless you pass --install-daemon.",
                        `Fix: start \`${(0, command_format_js_1.formatCliCommand)("openclaw gateway run")}\`, re-run with \`--install-daemon\`, or use \`--skip-health\`.`,
                        process.platform === "win32"
                            ? "Native Windows managed gateway install tries Scheduled Tasks first and falls back to a per-user Startup-folder login item when task creation is denied."
                            : undefined,
                    ].filter((value) => Boolean(value))
                    : [`Run \`${(0, command_format_js_1.formatCliCommand)("openclaw gateway status --deep")}\` for more detail.`],
            });
            runtime.exit(1);
            return;
        }
        await healthCommand({
            json: false,
            timeoutMs: opts.installDaemon
                ? installDaemonGatewayHealthTiming.healthCommandTimeoutMs
                : 10000,
        }, runtime);
    }
    (0, output_js_1.logNonInteractiveOnboardingJson)({
        opts,
        runtime,
        mode,
        workspaceDir,
        authChoice,
        gateway: {
            port: gatewayResult.port,
            bind: gatewayResult.bind,
            authMode: gatewayResult.authMode,
            tailscaleMode: gatewayResult.tailscaleMode,
        },
        installDaemon: Boolean(opts.installDaemon),
        daemonInstall: daemonInstallStatus,
        daemonRuntime: opts.installDaemon ? daemonRuntimeRaw : undefined,
        skipSkills: Boolean(opts.skipSkills),
        skipHealth: Boolean(opts.skipHealth),
    });
    if (!opts.json) {
        runtime.log(`Tip: run \`${(0, command_format_js_1.formatCliCommand)("openclaw configure --section web")}\` to store your Brave API key for web_search. Docs: https://docs.openclaw.ai/tools/web`);
    }
}
