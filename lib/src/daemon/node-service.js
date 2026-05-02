"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveNodeService = resolveNodeService;
const constants_js_1 = require("./constants.js");
const service_js_1 = require("./service.js");
function withNodeServiceEnv(env) {
    return {
        ...env,
        OPENCLAW_LAUNCHD_LABEL: (0, constants_js_1.resolveNodeLaunchAgentLabel)(),
        OPENCLAW_SYSTEMD_UNIT: (0, constants_js_1.resolveNodeSystemdServiceName)(),
        OPENCLAW_WINDOWS_TASK_NAME: (0, constants_js_1.resolveNodeWindowsTaskName)(),
        OPENCLAW_TASK_SCRIPT_NAME: constants_js_1.NODE_WINDOWS_TASK_SCRIPT_NAME,
        OPENCLAW_LOG_PREFIX: "node",
        OPENCLAW_SERVICE_MARKER: constants_js_1.NODE_SERVICE_MARKER,
        OPENCLAW_SERVICE_KIND: constants_js_1.NODE_SERVICE_KIND,
    };
}
function withNodeInstallEnv(args) {
    return {
        ...args,
        env: withNodeServiceEnv(args.env),
        environment: {
            ...args.environment,
            OPENCLAW_LAUNCHD_LABEL: (0, constants_js_1.resolveNodeLaunchAgentLabel)(),
            OPENCLAW_SYSTEMD_UNIT: (0, constants_js_1.resolveNodeSystemdServiceName)(),
            OPENCLAW_WINDOWS_TASK_NAME: (0, constants_js_1.resolveNodeWindowsTaskName)(),
            OPENCLAW_TASK_SCRIPT_NAME: constants_js_1.NODE_WINDOWS_TASK_SCRIPT_NAME,
            OPENCLAW_LOG_PREFIX: "node",
            OPENCLAW_SERVICE_MARKER: constants_js_1.NODE_SERVICE_MARKER,
            OPENCLAW_SERVICE_KIND: constants_js_1.NODE_SERVICE_KIND,
        },
    };
}
function resolveNodeService() {
    const base = (0, service_js_1.resolveGatewayService)();
    return {
        ...base,
        stage: async (args) => {
            return base.stage(withNodeInstallEnv(args));
        },
        install: async (args) => {
            return base.install(withNodeInstallEnv(args));
        },
        uninstall: async (args) => {
            return base.uninstall({ ...args, env: withNodeServiceEnv(args.env) });
        },
        stop: async (args) => {
            return base.stop({ ...args, env: withNodeServiceEnv(args.env ?? {}) });
        },
        restart: async (args) => {
            return base.restart({ ...args, env: withNodeServiceEnv(args.env ?? {}) });
        },
        isLoaded: async (args) => {
            return base.isLoaded({ env: withNodeServiceEnv(args.env ?? {}) });
        },
        readCommand: (env) => base.readCommand(withNodeServiceEnv(env)),
        readRuntime: (env) => base.readRuntime(withNodeServiceEnv(env)),
    };
}
