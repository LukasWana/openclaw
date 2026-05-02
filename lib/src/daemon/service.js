"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readGatewayServiceState = readGatewayServiceState;
exports.startGatewayService = startGatewayService;
exports.describeGatewayServiceRestart = describeGatewayServiceRestart;
exports.resolveGatewayService = resolveGatewayService;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const launchd_js_1 = require("./launchd.js");
const schtasks_js_1 = require("./schtasks.js");
const systemd_js_1 = require("./systemd.js");
function ignoreServiceWriteResult(write) {
    return async (args) => {
        await write(args);
    };
}
function mergeGatewayServiceEnv(baseEnv, command) {
    if (!command?.environment) {
        return baseEnv;
    }
    return {
        ...baseEnv,
        ...command.environment,
    };
}
async function readGatewayServiceState(service, args = {}) {
    const baseEnv = args.env ?? process.env;
    const command = await service.readCommand(baseEnv).catch(() => null);
    const env = mergeGatewayServiceEnv(baseEnv, command);
    const [loaded, runtime] = await Promise.all([
        service.isLoaded({ env }).catch(() => false),
        service.readRuntime(env).catch(() => undefined),
    ]);
    return {
        installed: command !== null,
        loaded,
        running: runtime?.status === "running",
        env,
        command,
        runtime,
    };
}
async function startGatewayService(service, args) {
    const state = await readGatewayServiceState(service, { env: args.env });
    if (!state.loaded && !state.installed) {
        return {
            outcome: "missing-install",
            state,
        };
    }
    try {
        const restartResult = await service.restart({ ...args, env: state.env });
        const nextState = await readGatewayServiceState(service, { env: state.env });
        return {
            outcome: restartResult.outcome === "scheduled" ? "scheduled" : "started",
            state: nextState,
        };
    }
    catch (err) {
        const nextState = await readGatewayServiceState(service, { env: state.env });
        if (!nextState.installed) {
            return {
                outcome: "missing-install",
                state: nextState,
            };
        }
        throw err;
    }
}
function describeGatewayServiceRestart(serviceNoun, result) {
    if (result.outcome === "scheduled") {
        return {
            scheduled: true,
            daemonActionResult: "scheduled",
            message: `restart scheduled, ${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(serviceNoun)} will restart momentarily`,
            progressMessage: `${serviceNoun} service restart scheduled.`,
        };
    }
    return {
        scheduled: false,
        daemonActionResult: "restarted",
        message: `${serviceNoun} service restarted.`,
        progressMessage: `${serviceNoun} service restarted.`,
    };
}
const GATEWAY_SERVICE_REGISTRY = {
    darwin: {
        label: "LaunchAgent",
        loadedText: "loaded",
        notLoadedText: "not loaded",
        stage: ignoreServiceWriteResult(launchd_js_1.stageLaunchAgent),
        install: ignoreServiceWriteResult(launchd_js_1.installLaunchAgent),
        uninstall: launchd_js_1.uninstallLaunchAgent,
        stop: launchd_js_1.stopLaunchAgent,
        restart: launchd_js_1.restartLaunchAgent,
        isLoaded: launchd_js_1.isLaunchAgentLoaded,
        readCommand: launchd_js_1.readLaunchAgentProgramArguments,
        readRuntime: launchd_js_1.readLaunchAgentRuntime,
    },
    linux: {
        label: "systemd",
        loadedText: "enabled",
        notLoadedText: "disabled",
        stage: ignoreServiceWriteResult(systemd_js_1.stageSystemdService),
        install: ignoreServiceWriteResult(systemd_js_1.installSystemdService),
        uninstall: systemd_js_1.uninstallSystemdService,
        stop: systemd_js_1.stopSystemdService,
        restart: systemd_js_1.restartSystemdService,
        isLoaded: systemd_js_1.isSystemdServiceEnabled,
        readCommand: systemd_js_1.readSystemdServiceExecStart,
        readRuntime: systemd_js_1.readSystemdServiceRuntime,
    },
    win32: {
        label: "Scheduled Task",
        loadedText: "registered",
        notLoadedText: "missing",
        stage: ignoreServiceWriteResult(schtasks_js_1.stageScheduledTask),
        install: ignoreServiceWriteResult(schtasks_js_1.installScheduledTask),
        uninstall: schtasks_js_1.uninstallScheduledTask,
        stop: schtasks_js_1.stopScheduledTask,
        restart: schtasks_js_1.restartScheduledTask,
        isLoaded: schtasks_js_1.isScheduledTaskInstalled,
        readCommand: schtasks_js_1.readScheduledTaskCommand,
        readRuntime: schtasks_js_1.readScheduledTaskRuntime,
    },
};
function isSupportedGatewayServicePlatform(platform) {
    return Object.hasOwn(GATEWAY_SERVICE_REGISTRY, platform);
}
function resolveGatewayService() {
    if (isSupportedGatewayServicePlatform(process.platform)) {
        return GATEWAY_SERVICE_REGISTRY[process.platform];
    }
    throw new Error(`Gateway service install not supported on ${process.platform}`);
}
