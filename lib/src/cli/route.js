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
exports.tryRouteCli = tryRouteCli;
const env_js_1 = require("../infra/env.js");
const runtime_js_1 = require("../runtime.js");
const argv_invocation_js_1 = require("./argv-invocation.js");
const argv_js_1 = require("./argv.js");
const command_execution_startup_js_1 = require("./command-execution-startup.js");
const routes_js_1 = require("./program/routes.js");
async function prepareRoutedCommand(params) {
    const { startupPolicy } = (0, command_execution_startup_js_1.resolveCliExecutionStartupContext)({
        argv: params.argv,
        jsonOutputMode: (0, argv_js_1.hasFlag)(params.argv, "--json"),
        env: process.env,
        routeMode: true,
    });
    const { VERSION } = await Promise.resolve().then(() => __importStar(require("../version.js")));
    await (0, command_execution_startup_js_1.applyCliExecutionStartupPresentation)({
        argv: params.argv,
        routeLogsToStderrOnSuppress: false,
        startupPolicy,
        showBanner: process.stdout.isTTY && !startupPolicy.suppressDoctorStdout,
        version: VERSION,
    });
    const shouldLoadPlugins = typeof params.loadPlugins === "function" ? params.loadPlugins(params.argv) : params.loadPlugins;
    await (0, command_execution_startup_js_1.ensureCliExecutionBootstrap)({
        runtime: runtime_js_1.defaultRuntime,
        commandPath: params.commandPath,
        startupPolicy,
        loadPlugins: shouldLoadPlugins ?? startupPolicy.loadPlugins,
    });
}
async function tryRouteCli(argv) {
    if ((0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_DISABLE_ROUTE_FIRST)) {
        return false;
    }
    const invocation = (0, argv_invocation_js_1.resolveCliArgvInvocation)(argv);
    if (invocation.hasHelpOrVersion) {
        return false;
    }
    if (!invocation.commandPath[0]) {
        return false;
    }
    const route = (0, routes_js_1.findRoutedCommand)(invocation.commandPath);
    if (!route) {
        return false;
    }
    await prepareRoutedCommand({
        argv,
        commandPath: invocation.commandPath,
        loadPlugins: route.loadPlugins,
    });
    return route.run(argv);
}
