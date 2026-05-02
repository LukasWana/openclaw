"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runNodeDaemonInstall = runNodeDaemonInstall;
exports.runNodeDaemonUninstall = runNodeDaemonUninstall;
exports.runNodeDaemonStart = runNodeDaemonStart;
exports.runNodeDaemonRestart = runNodeDaemonRestart;
exports.runNodeDaemonStop = runNodeDaemonStop;
exports.runNodeDaemonStatus = runNodeDaemonStatus;
const node_daemon_install_helpers_js_1 = require("../../commands/node-daemon-install-helpers.js");
const node_daemon_runtime_js_1 = require("../../commands/node-daemon-runtime.js");
const constants_js_1 = require("../../daemon/constants.js");
const node_service_js_1 = require("../../daemon/node-service.js");
const runtime_hints_js_1 = require("../../daemon/runtime-hints.js");
const config_js_1 = require("../../node-host/config.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const theme_js_1 = require("../../terminal/theme.js");
const command_format_js_1 = require("../command-format.js");
const lifecycle_core_js_1 = require("../daemon-cli/lifecycle-core.js");
const response_js_1 = require("../daemon-cli/response.js");
const shared_js_1 = require("../daemon-cli/shared.js");
function renderNodeServiceStartHints() {
    return (0, runtime_hints_js_1.buildPlatformServiceStartHints)({
        installCommand: (0, command_format_js_1.formatCliCommand)("openclaw node install"),
        startCommand: (0, command_format_js_1.formatCliCommand)("openclaw node start"),
        launchAgentPlistPath: `~/Library/LaunchAgents/${(0, constants_js_1.resolveNodeLaunchAgentLabel)()}.plist`,
        systemdServiceName: (0, constants_js_1.resolveNodeSystemdServiceName)(),
        windowsTaskName: (0, constants_js_1.resolveNodeWindowsTaskName)(),
    });
}
function buildNodeRuntimeHints(env = process.env) {
    return (0, runtime_hints_js_1.buildPlatformRuntimeLogHints)({
        env,
        systemdServiceName: (0, constants_js_1.resolveNodeSystemdServiceName)(),
        windowsTaskName: (0, constants_js_1.resolveNodeWindowsTaskName)(),
    });
}
function resolveNodeDefaults(opts, config) {
    const host = (0, string_coerce_js_1.normalizeOptionalString)(opts.host) || config?.gateway?.host || "127.0.0.1";
    const portOverride = (0, shared_js_1.parsePort)(opts.port);
    if (opts.port !== undefined && portOverride === null) {
        return { host, port: null };
    }
    const port = portOverride ?? config?.gateway?.port ?? 18789;
    return { host, port };
}
async function runNodeDaemonInstall(opts) {
    const { json, stdout, warnings, emit, fail } = (0, shared_js_1.createDaemonInstallActionContext)(opts.json);
    if ((0, shared_js_1.failIfNixDaemonInstallMode)(fail)) {
        return;
    }
    const config = await (0, config_js_1.loadNodeHostConfig)();
    const { host, port } = resolveNodeDefaults(opts, config);
    if (!Number.isFinite(port ?? NaN) || (port ?? 0) <= 0) {
        fail("Invalid port");
        return;
    }
    const runtimeRaw = opts.runtime ? opts.runtime : node_daemon_runtime_js_1.DEFAULT_NODE_DAEMON_RUNTIME;
    if (!(0, node_daemon_runtime_js_1.isNodeDaemonRuntime)(runtimeRaw)) {
        fail('Invalid --runtime (use "node" or "bun")');
        return;
    }
    const service = (0, node_service_js_1.resolveNodeService)();
    let loaded = false;
    try {
        loaded = await service.isLoaded({ env: process.env });
    }
    catch (err) {
        fail(`Node service check failed: ${String(err)}`);
        return;
    }
    if (loaded && !opts.force) {
        emit({
            ok: true,
            result: "already-installed",
            message: `Node service already ${service.loadedText}.`,
            service: (0, response_js_1.buildDaemonServiceSnapshot)(service, loaded),
            warnings: warnings.length ? warnings : undefined,
        });
        if (!json) {
            runtime_js_1.defaultRuntime.log(`Node service already ${service.loadedText}.`);
            runtime_js_1.defaultRuntime.log(`Reinstall with: ${(0, command_format_js_1.formatCliCommand)("openclaw node install --force")}`);
        }
        return;
    }
    const tlsFingerprint = (0, string_coerce_js_1.normalizeOptionalString)(opts.tlsFingerprint) || config?.gateway?.tlsFingerprint;
    const tls = Boolean(opts.tls) || Boolean(tlsFingerprint) || Boolean(config?.gateway?.tls);
    const { programArguments, workingDirectory, environment, description } = await (0, node_daemon_install_helpers_js_1.buildNodeInstallPlan)({
        env: process.env,
        host,
        port: port ?? 18789,
        tls,
        tlsFingerprint: tlsFingerprint || undefined,
        nodeId: opts.nodeId,
        displayName: opts.displayName,
        runtime: runtimeRaw,
        warn: (message) => {
            if (json) {
                warnings.push(message);
            }
            else {
                runtime_js_1.defaultRuntime.log(message);
            }
        },
    });
    await (0, response_js_1.installDaemonServiceAndEmit)({
        serviceNoun: "Node",
        service,
        warnings,
        emit,
        fail,
        install: async () => {
            await service.install({
                env: process.env,
                stdout,
                programArguments,
                workingDirectory,
                environment,
                description,
            });
        },
    });
}
async function runNodeDaemonUninstall(opts = {}) {
    return await (0, lifecycle_core_js_1.runServiceUninstall)({
        serviceNoun: "Node",
        service: (0, node_service_js_1.resolveNodeService)(),
        opts,
        stopBeforeUninstall: false,
        assertNotLoadedAfterUninstall: false,
    });
}
async function runNodeDaemonStart(opts = {}) {
    return await (0, lifecycle_core_js_1.runServiceStart)({
        serviceNoun: "Node",
        service: (0, node_service_js_1.resolveNodeService)(),
        renderStartHints: renderNodeServiceStartHints,
        opts,
    });
}
async function runNodeDaemonRestart(opts = {}) {
    await (0, lifecycle_core_js_1.runServiceRestart)({
        serviceNoun: "Node",
        service: (0, node_service_js_1.resolveNodeService)(),
        renderStartHints: renderNodeServiceStartHints,
        opts,
    });
}
async function runNodeDaemonStop(opts = {}) {
    return await (0, lifecycle_core_js_1.runServiceStop)({
        serviceNoun: "Node",
        service: (0, node_service_js_1.resolveNodeService)(),
        opts,
    });
}
async function runNodeDaemonStatus(opts = {}) {
    const json = Boolean(opts.json);
    const service = (0, node_service_js_1.resolveNodeService)();
    const [loaded, command, runtime] = await Promise.all([
        service.isLoaded({ env: process.env }).catch(() => false),
        service.readCommand(process.env).catch(() => null),
        service
            .readRuntime(process.env)
            .catch((err) => ({ status: "unknown", detail: String(err) })),
    ]);
    const payload = {
        service: {
            ...(0, response_js_1.buildDaemonServiceSnapshot)(service, loaded),
            command,
            runtime,
        },
    };
    if (json) {
        runtime_js_1.defaultRuntime.writeJson(payload);
        return;
    }
    const { rich, label, accent, infoText, okText, warnText, errorText } = (0, shared_js_1.createCliStatusTextStyles)();
    const serviceStatus = loaded ? okText(service.loadedText) : warnText(service.notLoadedText);
    runtime_js_1.defaultRuntime.log(`${label("Service:")} ${accent(service.label)} (${serviceStatus})`);
    if (command?.programArguments?.length) {
        runtime_js_1.defaultRuntime.log(`${label("Command:")} ${infoText(command.programArguments.join(" "))}`);
    }
    if (command?.sourcePath) {
        runtime_js_1.defaultRuntime.log(`${label("Service file:")} ${infoText(command.sourcePath)}`);
    }
    if (command?.workingDirectory) {
        runtime_js_1.defaultRuntime.log(`${label("Working dir:")} ${infoText(command.workingDirectory)}`);
    }
    const runtimeLine = (0, shared_js_1.formatRuntimeStatus)(runtime);
    if (runtimeLine) {
        const runtimeColor = (0, shared_js_1.resolveRuntimeStatusColor)(runtime?.status);
        runtime_js_1.defaultRuntime.log(`${label("Runtime:")} ${(0, theme_js_1.colorize)(rich, runtimeColor, runtimeLine)}`);
    }
    if (!loaded) {
        runtime_js_1.defaultRuntime.log("");
        for (const hint of renderNodeServiceStartHints()) {
            runtime_js_1.defaultRuntime.log(`${warnText("Start with:")} ${infoText(hint)}`);
        }
        return;
    }
    const baseEnv = {
        ...process.env,
        ...(command?.environment ?? undefined),
    };
    const hintEnv = {
        ...baseEnv,
        OPENCLAW_LOG_PREFIX: baseEnv.OPENCLAW_LOG_PREFIX ?? "node",
    };
    if (runtime?.missingUnit) {
        runtime_js_1.defaultRuntime.error(errorText("Service unit not found."));
        for (const hint of buildNodeRuntimeHints(hintEnv)) {
            runtime_js_1.defaultRuntime.error(errorText(hint));
        }
        return;
    }
    if (runtime?.status === "stopped") {
        runtime_js_1.defaultRuntime.error(errorText("Service is loaded but not running."));
        for (const hint of buildNodeRuntimeHints(hintEnv)) {
            runtime_js_1.defaultRuntime.error(errorText(hint));
        }
    }
}
