"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.installGatewayDaemonNonInteractive = installGatewayDaemonNonInteractive;
const service_js_1 = require("../../../daemon/service.js");
const systemd_js_1 = require("../../../daemon/systemd.js");
const daemon_install_helpers_js_1 = require("../../daemon-install-helpers.js");
const daemon_runtime_js_1 = require("../../daemon-runtime.js");
const gateway_install_token_js_1 = require("../../gateway-install-token.js");
const systemd_linger_js_1 = require("../../systemd-linger.js");
async function installGatewayDaemonNonInteractive(params) {
    const { opts, runtime, port } = params;
    if (!opts.installDaemon) {
        return { installed: false };
    }
    const daemonRuntimeRaw = opts.daemonRuntime ?? daemon_runtime_js_1.DEFAULT_GATEWAY_DAEMON_RUNTIME;
    const systemdAvailable = process.platform === "linux" ? await (0, systemd_js_1.isSystemdUserServiceAvailable)() : true;
    if (process.platform === "linux" && !systemdAvailable) {
        runtime.log("Systemd user services are unavailable; skipping service install. Use a direct shell run (`openclaw gateway run`) or rerun without --install-daemon on this session.");
        return { installed: false, skippedReason: "systemd-user-unavailable" };
    }
    if (!(0, daemon_runtime_js_1.isGatewayDaemonRuntime)(daemonRuntimeRaw)) {
        runtime.error("Invalid --daemon-runtime (use node or bun)");
        runtime.exit(1);
        return { installed: false };
    }
    const service = (0, service_js_1.resolveGatewayService)();
    const tokenResolution = await (0, gateway_install_token_js_1.resolveGatewayInstallToken)({
        config: params.nextConfig,
        env: process.env,
    });
    for (const warning of tokenResolution.warnings) {
        runtime.log(warning);
    }
    if (tokenResolution.unavailableReason) {
        runtime.error([
            "Gateway install blocked:",
            tokenResolution.unavailableReason,
            "Fix gateway auth config/token input and rerun setup.",
        ].join(" "));
        runtime.exit(1);
        return { installed: false };
    }
    const { programArguments, workingDirectory, environment } = await (0, daemon_install_helpers_js_1.buildGatewayInstallPlan)({
        env: process.env,
        port,
        runtime: daemonRuntimeRaw,
        warn: (message) => runtime.log(message),
        config: params.nextConfig,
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
        runtime.error(`Gateway service install failed: ${String(err)}`);
        runtime.log((0, daemon_install_helpers_js_1.gatewayInstallErrorHint)());
        return { installed: false };
    }
    await (0, systemd_linger_js_1.ensureSystemdUserLingerNonInteractive)({ runtime });
    return { installed: true };
}
