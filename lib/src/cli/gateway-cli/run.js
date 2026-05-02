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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.addGatewayRunCommand = addGatewayRunCommand;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const secret_file_js_1 = require("../../acp/secret-file.js");
const config_js_1 = require("../../config/config.js");
const types_secrets_js_1 = require("../../config/types.secrets.js");
const auth_js_1 = require("../../gateway/auth.js");
const net_js_1 = require("../../gateway/net.js");
const ws_logging_js_1 = require("../../gateway/ws-logging.js");
const globals_js_1 = require("../../globals.js");
const control_ui_assets_js_1 = require("../../infra/control-ui-assets.js");
const errors_js_1 = require("../../infra/errors.js");
const gateway_lock_js_1 = require("../../infra/gateway-lock.js");
const ports_js_1 = require("../../infra/ports.js");
const restart_stale_pids_js_1 = require("../../infra/restart-stale-pids.js");
const supervisor_markers_js_1 = require("../../infra/supervisor-markers.js");
const console_js_1 = require("../../logging/console.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const command_format_js_1 = require("../command-format.js");
const command_options_js_1 = require("../command-options.js");
const ports_js_2 = require("../ports.js");
const progress_js_1 = require("../progress.js");
const dev_js_1 = require("./dev.js");
const run_loop_js_1 = require("./run-loop.js");
const shared_js_1 = require("./shared.js");
const gatewayLog = (0, subsystem_js_1.createSubsystemLogger)("gateway");
const GATEWAY_RUN_VALUE_KEYS = [
    "port",
    "bind",
    "token",
    "auth",
    "password",
    "passwordFile",
    "tailscale",
    "wsLog",
    "rawStreamPath",
];
const GATEWAY_RUN_BOOLEAN_KEYS = [
    "tailscaleResetOnExit",
    "allowUnconfigured",
    "dev",
    "reset",
    "force",
    "verbose",
    "cliBackendLogs",
    "claudeCliLogs",
    "compact",
    "rawStream",
];
const SUPERVISED_GATEWAY_LOCK_RETRY_MS = 5000;
/**
 * EX_CONFIG (78) from sysexits.h — used for configuration errors so systemd
 * (via RestartPreventExitStatus=78) stops restarting instead of entering a
 * restart storm that can render low-resource hosts unresponsive.
 */
const EXIT_CONFIG_ERROR = 78;
const GATEWAY_AUTH_MODES = [
    "none",
    "token",
    "password",
    "trusted-proxy",
];
const GATEWAY_TAILSCALE_MODES = ["off", "serve", "funnel"];
function warnInlinePasswordFlag() {
    runtime_js_1.defaultRuntime.error("Warning: --password can be exposed via process listings. Prefer --password-file or OPENCLAW_GATEWAY_PASSWORD.");
}
function resolveGatewayPasswordOption(opts) {
    const direct = (0, shared_js_1.toOptionString)(opts.password);
    const file = (0, shared_js_1.toOptionString)(opts.passwordFile);
    if (direct && file) {
        throw new Error("Use either --password or --password-file.");
    }
    if (file) {
        return (0, secret_file_js_1.readSecretFromFile)(file, "Gateway password");
    }
    return direct;
}
function parseEnumOption(raw, allowed) {
    if (!raw) {
        return null;
    }
    return allowed.includes(raw) ? raw : null;
}
function formatModeChoices(modes) {
    return modes.map((mode) => `"${mode}"`).join("|");
}
function formatModeErrorList(modes) {
    const quoted = modes.map((mode) => `"${mode}"`);
    if (quoted.length === 0) {
        return "";
    }
    if (quoted.length === 1) {
        return quoted[0];
    }
    if (quoted.length === 2) {
        return `${quoted[0]} or ${quoted[1]}`;
    }
    return `${quoted.slice(0, -1).join(", ")}, or ${quoted[quoted.length - 1]}`;
}
function maybeLogPendingControlUiBuild(cfg) {
    if (cfg.gateway?.controlUi?.enabled === false) {
        return;
    }
    if ((0, shared_js_1.toOptionString)(cfg.gateway?.controlUi?.root)) {
        return;
    }
    if ((0, control_ui_assets_js_1.resolveControlUiRootSync)({
        moduleUrl: import.meta.url,
        argv1: process.argv[1],
        cwd: process.cwd(),
    })) {
        return;
    }
    gatewayLog.info("Control UI assets are missing; first startup may spend a few seconds building them before the gateway binds. Prebuild with `pnpm ui:build` for a faster first boot.");
}
function getGatewayStartGuardErrors(params) {
    if (params.allowUnconfigured || params.mode === "local") {
        return [];
    }
    if (!params.configExists) {
        return [
            `Missing config. Run \`${(0, command_format_js_1.formatCliCommand)("openclaw setup")}\` or set gateway.mode=local (or pass --allow-unconfigured).`,
        ];
    }
    if (params.mode === undefined) {
        return [
            [
                "Gateway start blocked: existing config is missing gateway.mode.",
                "Treat this as suspicious or clobbered config.",
                `Re-run \`${(0, command_format_js_1.formatCliCommand)("openclaw onboard --mode local")}\` or \`${(0, command_format_js_1.formatCliCommand)("openclaw setup")}\`, set gateway.mode=local manually, or pass --allow-unconfigured.`,
            ].join(" "),
            `Config write audit: ${params.configAuditPath}`,
        ];
    }
    return [
        `Gateway start blocked: set gateway.mode=local (current: ${params.mode}) or pass --allow-unconfigured.`,
        `Config write audit: ${params.configAuditPath}`,
    ];
}
function resolveGatewayRunOptions(opts, command) {
    const resolved = { ...opts };
    for (const key of GATEWAY_RUN_VALUE_KEYS) {
        const inherited = (0, command_options_js_1.inheritOptionFromParent)(command, key);
        if (key === "wsLog") {
            // wsLog has a child default ("auto"), so prefer inherited parent CLI value when present.
            resolved[key] = inherited ?? resolved[key];
            continue;
        }
        resolved[key] = resolved[key] ?? inherited;
    }
    for (const key of GATEWAY_RUN_BOOLEAN_KEYS) {
        const inherited = (0, command_options_js_1.inheritOptionFromParent)(command, key);
        resolved[key] = Boolean(resolved[key] || inherited);
    }
    return resolved;
}
function isGatewayLockError(err) {
    return (err instanceof gateway_lock_js_1.GatewayLockError ||
        (!!err && typeof err === "object" && err.name === "GatewayLockError"));
}
function isHealthyGatewayLockError(err) {
    if (!isGatewayLockError(err) || typeof err.message !== "string") {
        return false;
    }
    return (err.message.includes("gateway already running") ||
        err.message.includes("another gateway instance is already listening"));
}
async function runGatewayCommand(opts) {
    const isDevProfile = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(process.env.OPENCLAW_PROFILE) === "dev";
    const devMode = Boolean(opts.dev) || isDevProfile;
    if (opts.reset && !devMode) {
        runtime_js_1.defaultRuntime.error("Use --reset with --dev.");
        runtime_js_1.defaultRuntime.exit(1);
        return;
    }
    (0, globals_js_1.setVerbose)(Boolean(opts.verbose));
    if (opts.cliBackendLogs || opts.claudeCliLogs) {
        (0, console_js_1.setConsoleSubsystemFilter)(["agent/cli-backend"]);
        process.env.OPENCLAW_CLI_BACKEND_LOG_OUTPUT = "1";
    }
    const wsLogRaw = (opts.compact ? "compact" : opts.wsLog);
    const wsLogStyle = wsLogRaw === "compact" ? "compact" : wsLogRaw === "full" ? "full" : "auto";
    if (wsLogRaw !== undefined &&
        wsLogRaw !== "auto" &&
        wsLogRaw !== "compact" &&
        wsLogRaw !== "full") {
        runtime_js_1.defaultRuntime.error('Invalid --ws-log (use "auto", "full", "compact")');
        runtime_js_1.defaultRuntime.exit(1);
    }
    (0, ws_logging_js_1.setGatewayWsLogStyle)(wsLogStyle);
    if (opts.rawStream) {
        process.env.OPENCLAW_RAW_STREAM = "1";
    }
    const rawStreamPath = (0, shared_js_1.toOptionString)(opts.rawStreamPath);
    if (rawStreamPath) {
        process.env.OPENCLAW_RAW_STREAM_PATH = rawStreamPath;
    }
    // The heaviest part of gateway startup is loading the server module tree
    // (channels, plugins, HTTP stack, etc.). Show a spinner so the user sees
    // progress instead of a silent 15-20 s pause (especially on Windows/NTFS).
    const { startGatewayServer } = await (0, progress_js_1.withProgress)({ label: "Loading gateway modules…", indeterminate: true }, async () => Promise.resolve().then(() => __importStar(require("../../gateway/server.js"))));
    (0, console_js_1.setConsoleTimestampPrefix)(true);
    if (devMode) {
        await (0, dev_js_1.ensureDevGatewayConfig)({ reset: Boolean(opts.reset) });
    }
    gatewayLog.info("loading configuration…");
    const cfg = (0, config_js_1.loadConfig)();
    maybeLogPendingControlUiBuild(cfg);
    const portOverride = (0, shared_js_1.parsePort)(opts.port);
    if (opts.port !== undefined && portOverride === null) {
        runtime_js_1.defaultRuntime.error("Invalid port");
        runtime_js_1.defaultRuntime.exit(1);
    }
    const port = portOverride ?? (0, config_js_1.resolveGatewayPort)(cfg);
    if (!Number.isFinite(port) || port <= 0) {
        runtime_js_1.defaultRuntime.error("Invalid port");
        runtime_js_1.defaultRuntime.exit(1);
    }
    // Only capture the *explicit* bind value here.  The container-aware
    // default is deferred until after Tailscale mode is known (see below)
    // so that Tailscale's loopback constraint is respected.
    const VALID_BIND_MODES = new Set(["loopback", "lan", "auto", "custom", "tailnet"]);
    const bindExplicitRawStr = (0, string_coerce_js_1.normalizeOptionalString)((0, shared_js_1.toOptionString)(opts.bind) ?? cfg.gateway?.bind);
    if (bindExplicitRawStr !== undefined && !VALID_BIND_MODES.has(bindExplicitRawStr)) {
        runtime_js_1.defaultRuntime.error('Invalid --bind (use "loopback", "lan", "tailnet", "auto", or "custom")');
        runtime_js_1.defaultRuntime.exit(1);
        return;
    }
    const bindExplicitRaw = bindExplicitRawStr;
    if (process.env.OPENCLAW_SERVICE_MARKER?.trim()) {
        const stale = (0, restart_stale_pids_js_1.cleanStaleGatewayProcessesSync)(port);
        if (stale.length > 0) {
            gatewayLog.info(`service-mode: cleared ${stale.length} stale gateway pid(s) before bind on port ${port}`);
        }
    }
    if (opts.force) {
        try {
            const { killed, waitedMs, escalatedToSigkill } = await (0, ports_js_2.forceFreePortAndWait)(port, {
                timeoutMs: 2000,
                intervalMs: 100,
                sigtermTimeoutMs: 700,
            });
            if (killed.length === 0) {
                gatewayLog.info(`force: no listeners on port ${port}`);
            }
            else {
                for (const proc of killed) {
                    gatewayLog.info(`force: killed pid ${proc.pid}${proc.command ? ` (${proc.command})` : ""} on port ${port}`);
                }
                if (escalatedToSigkill) {
                    gatewayLog.info(`force: escalated to SIGKILL while freeing port ${port}`);
                }
                if (waitedMs > 0) {
                    gatewayLog.info(`force: waited ${waitedMs}ms for port ${port} to free`);
                }
            }
            // After killing, verify the port is actually bindable (handles TIME_WAIT).
            const bindProbeHost = bindExplicitRaw === "loopback"
                ? "127.0.0.1"
                : bindExplicitRaw === "lan"
                    ? "0.0.0.0"
                    : bindExplicitRaw === "custom"
                        ? (0, shared_js_1.toOptionString)(cfg.gateway?.customBindHost)
                        : undefined;
            const bindWaitMs = await (0, ports_js_2.waitForPortBindable)(port, {
                timeoutMs: 3000,
                intervalMs: 150,
                host: bindProbeHost,
            });
            if (bindWaitMs > 0) {
                gatewayLog.info(`force: waited ${bindWaitMs}ms for port ${port} to become bindable`);
            }
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(`Force: ${String(err)}`);
            runtime_js_1.defaultRuntime.exit(1);
            return;
        }
    }
    if (opts.token) {
        const token = (0, shared_js_1.toOptionString)(opts.token);
        if (token) {
            process.env.OPENCLAW_GATEWAY_TOKEN = token;
        }
    }
    const authModeRaw = (0, shared_js_1.toOptionString)(opts.auth);
    const authMode = parseEnumOption(authModeRaw, GATEWAY_AUTH_MODES);
    if (authModeRaw && !authMode) {
        runtime_js_1.defaultRuntime.error(`Invalid --auth (use ${formatModeErrorList(GATEWAY_AUTH_MODES)})`);
        runtime_js_1.defaultRuntime.exit(1);
        return;
    }
    const tailscaleRaw = (0, shared_js_1.toOptionString)(opts.tailscale);
    const tailscaleMode = parseEnumOption(tailscaleRaw, GATEWAY_TAILSCALE_MODES);
    if (tailscaleRaw && !tailscaleMode) {
        runtime_js_1.defaultRuntime.error(`Invalid --tailscale (use ${formatModeErrorList(GATEWAY_TAILSCALE_MODES)})`);
        runtime_js_1.defaultRuntime.exit(1);
        return;
    }
    // Now that Tailscale mode is known, compute the effective bind mode.
    const effectiveTailscaleMode = tailscaleMode ?? cfg.gateway?.tailscale?.mode ?? "off";
    const bind = (bindExplicitRaw ?? (0, net_js_1.defaultGatewayBindMode)(effectiveTailscaleMode));
    let passwordRaw;
    try {
        passwordRaw = resolveGatewayPasswordOption(opts);
    }
    catch (err) {
        runtime_js_1.defaultRuntime.error((0, errors_js_1.formatErrorMessage)(err));
        runtime_js_1.defaultRuntime.exit(1);
        return;
    }
    if ((0, shared_js_1.toOptionString)(opts.password)) {
        warnInlinePasswordFlag();
    }
    const tokenRaw = (0, shared_js_1.toOptionString)(opts.token);
    gatewayLog.info("resolving authentication…");
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)().catch(() => null);
    const configExists = snapshot?.exists ?? node_fs_1.default.existsSync(config_js_1.CONFIG_PATH);
    const configAuditPath = node_path_1.default.join((0, config_js_1.resolveStateDir)(process.env), "logs", "config-audit.jsonl");
    const effectiveCfg = snapshot?.valid ? snapshot.config : cfg;
    const mode = effectiveCfg.gateway?.mode;
    const guardErrors = getGatewayStartGuardErrors({
        allowUnconfigured: opts.allowUnconfigured,
        configExists,
        configAuditPath,
        mode,
    });
    if (guardErrors.length > 0) {
        for (const error of guardErrors) {
            runtime_js_1.defaultRuntime.error(error);
        }
        runtime_js_1.defaultRuntime.exit(EXIT_CONFIG_ERROR);
        return;
    }
    const miskeys = (0, shared_js_1.extractGatewayMiskeys)(snapshot?.parsed);
    const authOverride = authMode || passwordRaw || tokenRaw || authModeRaw
        ? {
            ...(authMode ? { mode: authMode } : {}),
            ...(tokenRaw ? { token: tokenRaw } : {}),
            ...(passwordRaw ? { password: passwordRaw } : {}),
        }
        : undefined;
    const resolvedAuth = (0, auth_js_1.resolveGatewayAuth)({
        authConfig: cfg.gateway?.auth,
        authOverride,
        env: process.env,
        tailscaleMode: tailscaleMode ?? cfg.gateway?.tailscale?.mode ?? "off",
    });
    const resolvedAuthMode = resolvedAuth.mode;
    const tokenValue = resolvedAuth.token;
    const passwordValue = resolvedAuth.password;
    const hasToken = typeof tokenValue === "string" && tokenValue.trim().length > 0;
    const hasPassword = typeof passwordValue === "string" && passwordValue.trim().length > 0;
    const tokenConfigured = hasToken ||
        (0, types_secrets_js_1.hasConfiguredSecretInput)(authOverride?.token ?? cfg.gateway?.auth?.token, cfg.secrets?.defaults);
    const passwordConfigured = hasPassword ||
        (0, types_secrets_js_1.hasConfiguredSecretInput)(authOverride?.password ?? cfg.gateway?.auth?.password, cfg.secrets?.defaults);
    const hasSharedSecret = (resolvedAuthMode === "token" && tokenConfigured) ||
        (resolvedAuthMode === "password" && passwordConfigured);
    const canBootstrapToken = resolvedAuthMode === "token" && !tokenConfigured;
    const authHints = [];
    if (miskeys.hasGatewayToken) {
        authHints.push('Found "gateway.token" in config. Use "gateway.auth.token" instead.');
    }
    if (miskeys.hasRemoteToken) {
        authHints.push('"gateway.remote.token" is for remote CLI calls; it does not enable local gateway auth.');
    }
    if (resolvedAuthMode === "password" && !passwordConfigured) {
        runtime_js_1.defaultRuntime.error([
            "Gateway auth is set to password, but no password is configured.",
            "Set gateway.auth.password (or OPENCLAW_GATEWAY_PASSWORD), or pass --password.",
            ...authHints,
        ]
            .filter(Boolean)
            .join("\n"));
        runtime_js_1.defaultRuntime.exit(EXIT_CONFIG_ERROR);
        return;
    }
    if (resolvedAuthMode === "none") {
        gatewayLog.warn("Gateway auth mode=none explicitly configured; all gateway connections are unauthenticated.");
    }
    if (bind !== "loopback" &&
        !hasSharedSecret &&
        !canBootstrapToken &&
        resolvedAuthMode !== "trusted-proxy") {
        runtime_js_1.defaultRuntime.error([
            `Refusing to bind gateway to ${bind} without auth.`,
            ...((0, net_js_1.isContainerEnvironment)()
                ? [
                    "Container environment detected \u2014 the gateway defaults to bind=auto (0.0.0.0) for port-forwarding compatibility.",
                    "Set OPENCLAW_GATEWAY_TOKEN or OPENCLAW_GATEWAY_PASSWORD, or pass --token/--password to start with auth.",
                ]
                : [
                    "Set gateway.auth.token/password (or OPENCLAW_GATEWAY_TOKEN/OPENCLAW_GATEWAY_PASSWORD) or pass --token/--password.",
                ]),
            ...authHints,
        ]
            .filter(Boolean)
            .join("\n"));
        runtime_js_1.defaultRuntime.exit(EXIT_CONFIG_ERROR);
        return;
    }
    const tailscaleOverride = tailscaleMode || opts.tailscaleResetOnExit
        ? {
            ...(tailscaleMode ? { mode: tailscaleMode } : {}),
            ...(opts.tailscaleResetOnExit ? { resetOnExit: true } : {}),
        }
        : undefined;
    gatewayLog.info("starting...");
    const startLoop = async () => await (0, run_loop_js_1.runGatewayLoop)({
        runtime: runtime_js_1.defaultRuntime,
        lockPort: port,
        start: async ({ startupStartedAt } = {}) => await startGatewayServer(port, {
            bind,
            auth: authOverride,
            tailscale: tailscaleOverride,
            startupStartedAt,
        }),
    });
    try {
        const supervisor = (0, supervisor_markers_js_1.detectRespawnSupervisor)(process.env);
        while (true) {
            try {
                await startLoop();
                break;
            }
            catch (err) {
                const isGatewayAlreadyRunning = err instanceof gateway_lock_js_1.GatewayLockError &&
                    typeof err.message === "string" &&
                    err.message.includes("gateway already running");
                if (!supervisor || !isGatewayAlreadyRunning) {
                    throw err;
                }
                gatewayLog.warn(`gateway already running under ${supervisor}; waiting ${SUPERVISED_GATEWAY_LOCK_RETRY_MS}ms before retrying startup`);
                await new Promise((resolve) => setTimeout(resolve, SUPERVISED_GATEWAY_LOCK_RETRY_MS));
            }
        }
    }
    catch (err) {
        if (isGatewayLockError(err)) {
            const errMessage = (0, errors_js_1.formatErrorMessage)(err);
            runtime_js_1.defaultRuntime.error(`Gateway failed to start: ${errMessage}\nIf the gateway is supervised, stop it with: ${(0, command_format_js_1.formatCliCommand)("openclaw gateway stop")}`);
            try {
                const diagnostics = await (0, ports_js_1.inspectPortUsage)(port);
                if (diagnostics.status === "busy") {
                    for (const line of (0, ports_js_1.formatPortDiagnostics)(diagnostics)) {
                        runtime_js_1.defaultRuntime.error(line);
                    }
                }
            }
            catch {
                // ignore diagnostics failures
            }
            await (0, shared_js_1.maybeExplainGatewayServiceStop)();
            runtime_js_1.defaultRuntime.exit(isHealthyGatewayLockError(err) ? 0 : 1);
            return;
        }
        runtime_js_1.defaultRuntime.error(`Gateway failed to start: ${String(err)}`);
        runtime_js_1.defaultRuntime.exit(1);
    }
}
function addGatewayRunCommand(cmd) {
    return cmd
        .option("--port <port>", "Port for the gateway WebSocket")
        .option("--bind <mode>", 'Bind mode ("loopback"|"lan"|"tailnet"|"auto"|"custom"). Defaults to config gateway.bind (or loopback).')
        .option("--token <token>", "Shared token required in connect.params.auth.token (default: OPENCLAW_GATEWAY_TOKEN env if set)")
        .option("--auth <mode>", `Gateway auth mode (${formatModeChoices(GATEWAY_AUTH_MODES)})`)
        .option("--password <password>", "Password for auth mode=password")
        .option("--password-file <path>", "Read gateway password from file")
        .option("--tailscale <mode>", `Tailscale exposure mode (${formatModeChoices(GATEWAY_TAILSCALE_MODES)})`)
        .option("--tailscale-reset-on-exit", "Reset Tailscale serve/funnel configuration on shutdown", false)
        .option("--allow-unconfigured", "Allow gateway start without enforcing gateway.mode=local in config (does not repair config)", false)
        .option("--dev", "Create a dev config + workspace if missing (no BOOTSTRAP.md)", false)
        .option("--reset", "Reset dev config + credentials + sessions + workspace (requires --dev)", false)
        .option("--force", "Kill any existing listener on the target port before starting", false)
        .option("--verbose", "Verbose logging to stdout/stderr", false)
        .option("--cli-backend-logs", "Only show CLI backend logs in the console (includes stdout/stderr)", false)
        .option("--claude-cli-logs", "Deprecated alias for --cli-backend-logs", false)
        .option("--ws-log <style>", 'WebSocket log style ("auto"|"full"|"compact")', "auto")
        .option("--compact", 'Alias for "--ws-log compact"', false)
        .option("--raw-stream", "Log raw model stream events to jsonl", false)
        .option("--raw-stream-path <path>", "Raw stream jsonl path")
        .action(async (opts, command) => {
        await runGatewayCommand(resolveGatewayRunOptions(opts, command));
    });
}
