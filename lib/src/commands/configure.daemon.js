"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeInstallDaemon = maybeInstallDaemon;
const progress_js_1 = require("../cli/progress.js");
const config_js_1 = require("../config/config.js");
const service_js_1 = require("../daemon/service.js");
const systemd_js_1 = require("../daemon/systemd.js");
const errors_js_1 = require("../infra/errors.js");
const note_js_1 = require("../terminal/note.js");
const configure_shared_js_1 = require("./configure.shared.js");
const daemon_install_helpers_js_1 = require("./daemon-install-helpers.js");
const daemon_runtime_js_1 = require("./daemon-runtime.js");
const gateway_install_token_js_1 = require("./gateway-install-token.js");
const onboard_helpers_js_1 = require("./onboard-helpers.js");
const systemd_linger_js_1 = require("./systemd-linger.js");
async function maybeInstallDaemon(params) {
    const service = (0, service_js_1.resolveGatewayService)();
    let loaded = false;
    try {
        loaded = await service.isLoaded({ env: process.env });
    }
    catch (error) {
        if (!(0, systemd_js_1.isNonFatalSystemdInstallProbeError)(error)) {
            throw error;
        }
        loaded = false;
    }
    let shouldCheckLinger = false;
    let shouldInstall = true;
    let daemonRuntime = params.daemonRuntime ?? daemon_runtime_js_1.DEFAULT_GATEWAY_DAEMON_RUNTIME;
    if (loaded) {
        const action = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.select)({
            message: "Gateway service already installed",
            options: [
                { value: "restart", label: "Restart" },
                { value: "reinstall", label: "Reinstall" },
                { value: "skip", label: "Skip" },
            ],
        }), params.runtime);
        if (action === "restart") {
            await (0, progress_js_1.withProgress)({ label: "Gateway service", indeterminate: true, delayMs: 0 }, async (progress) => {
                progress.setLabel("Restarting Gateway service…");
                const restartResult = await service.restart({
                    env: process.env,
                    stdout: process.stdout,
                });
                progress.setLabel((0, service_js_1.describeGatewayServiceRestart)("Gateway", restartResult).progressMessage);
            });
            shouldCheckLinger = true;
            shouldInstall = false;
        }
        if (action === "skip") {
            return;
        }
        if (action === "reinstall") {
            await (0, progress_js_1.withProgress)({ label: "Gateway service", indeterminate: true, delayMs: 0 }, async (progress) => {
                progress.setLabel("Uninstalling Gateway service…");
                await service.uninstall({ env: process.env, stdout: process.stdout });
                progress.setLabel("Gateway service uninstalled.");
            });
        }
    }
    if (shouldInstall) {
        let installError = null;
        if (!params.daemonRuntime) {
            if (daemon_runtime_js_1.GATEWAY_DAEMON_RUNTIME_OPTIONS.length === 1) {
                daemonRuntime = daemon_runtime_js_1.GATEWAY_DAEMON_RUNTIME_OPTIONS[0]?.value ?? daemon_runtime_js_1.DEFAULT_GATEWAY_DAEMON_RUNTIME;
            }
            else {
                daemonRuntime = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.select)({
                    message: "Gateway service runtime",
                    options: daemon_runtime_js_1.GATEWAY_DAEMON_RUNTIME_OPTIONS,
                    initialValue: daemon_runtime_js_1.DEFAULT_GATEWAY_DAEMON_RUNTIME,
                }), params.runtime);
            }
        }
        await (0, progress_js_1.withProgress)({ label: "Gateway service", indeterminate: true, delayMs: 0 }, async (progress) => {
            progress.setLabel("Preparing Gateway service…");
            const cfg = (0, config_js_1.loadConfig)();
            const tokenResolution = await (0, gateway_install_token_js_1.resolveGatewayInstallToken)({
                config: cfg,
                env: process.env,
            });
            for (const warning of tokenResolution.warnings) {
                (0, note_js_1.note)(warning, "Gateway");
            }
            if (tokenResolution.unavailableReason) {
                installError = [
                    "Gateway install blocked:",
                    tokenResolution.unavailableReason,
                    "Fix gateway auth config/token input and rerun configure.",
                ].join(" ");
                progress.setLabel("Gateway service install blocked.");
                return;
            }
            const { programArguments, workingDirectory, environment } = await (0, daemon_install_helpers_js_1.buildGatewayInstallPlan)({
                env: process.env,
                port: params.port,
                runtime: daemonRuntime,
                warn: (message, title) => (0, note_js_1.note)(message, title),
                config: cfg,
            });
            progress.setLabel("Installing Gateway service…");
            try {
                await service.install({
                    env: process.env,
                    stdout: process.stdout,
                    programArguments,
                    workingDirectory,
                    environment,
                });
                progress.setLabel("Gateway service installed.");
            }
            catch (err) {
                installError = (0, errors_js_1.formatErrorMessage)(err);
                progress.setLabel("Gateway service install failed.");
            }
        });
        if (installError) {
            (0, note_js_1.note)("Gateway service install failed: " + installError, "Gateway");
            (0, note_js_1.note)((0, daemon_install_helpers_js_1.gatewayInstallErrorHint)(), "Gateway");
            return;
        }
        shouldCheckLinger = true;
    }
    if (shouldCheckLinger) {
        await (0, systemd_linger_js_1.ensureSystemdUserLingerInteractive)({
            runtime: params.runtime,
            prompter: {
                confirm: async (p) => (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.confirm)(p), params.runtime),
                note: note_js_1.note,
            },
            reason: "Linux installs use a systemd user service. Without lingering, systemd stops the user session on logout/idle and kills the Gateway.",
            requireConfirm: true,
        });
    }
}
