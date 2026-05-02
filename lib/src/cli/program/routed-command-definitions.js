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
exports.routedCommandDefinitions = void 0;
const runtime_js_1 = require("../../runtime.js");
const route_args_js_1 = require("./route-args.js");
function defineRoutedCommand(definition) {
    return definition;
}
exports.routedCommandDefinitions = {
    health: defineRoutedCommand({
        parseArgs: route_args_js_1.parseHealthRouteArgs,
        runParsedArgs: async (args) => {
            const { healthCommand } = await Promise.resolve().then(() => __importStar(require("../../commands/health.js")));
            await healthCommand(args, runtime_js_1.defaultRuntime);
        },
    }),
    status: defineRoutedCommand({
        parseArgs: route_args_js_1.parseStatusRouteArgs,
        runParsedArgs: async (args) => {
            if (args.json) {
                const { statusJsonCommand } = await Promise.resolve().then(() => __importStar(require("../../commands/status-json.js")));
                await statusJsonCommand({
                    deep: args.deep,
                    all: args.all,
                    usage: args.usage,
                    timeoutMs: args.timeoutMs,
                }, runtime_js_1.defaultRuntime);
                return;
            }
            const { statusCommand } = await Promise.resolve().then(() => __importStar(require("../../commands/status.js")));
            await statusCommand(args, runtime_js_1.defaultRuntime);
        },
    }),
    "gateway-status": defineRoutedCommand({
        parseArgs: route_args_js_1.parseGatewayStatusRouteArgs,
        runParsedArgs: async (args) => {
            const { runDaemonStatus } = await Promise.resolve().then(() => __importStar(require("../daemon-cli/status.js")));
            await runDaemonStatus(args);
        },
    }),
    sessions: defineRoutedCommand({
        parseArgs: route_args_js_1.parseSessionsRouteArgs,
        runParsedArgs: async (args) => {
            const { sessionsCommand } = await Promise.resolve().then(() => __importStar(require("../../commands/sessions.js")));
            await sessionsCommand(args, runtime_js_1.defaultRuntime);
        },
    }),
    "agents-list": defineRoutedCommand({
        parseArgs: route_args_js_1.parseAgentsListRouteArgs,
        runParsedArgs: async (args) => {
            const { agentsListCommand } = await Promise.resolve().then(() => __importStar(require("../../commands/agents.js")));
            await agentsListCommand(args, runtime_js_1.defaultRuntime);
        },
    }),
    "config-get": defineRoutedCommand({
        parseArgs: route_args_js_1.parseConfigGetRouteArgs,
        runParsedArgs: async (args) => {
            const { runConfigGet } = await Promise.resolve().then(() => __importStar(require("../config-cli.js")));
            await runConfigGet(args);
        },
    }),
    "config-unset": defineRoutedCommand({
        parseArgs: route_args_js_1.parseConfigUnsetRouteArgs,
        runParsedArgs: async (args) => {
            const { runConfigUnset } = await Promise.resolve().then(() => __importStar(require("../config-cli.js")));
            await runConfigUnset(args);
        },
    }),
    "models-list": defineRoutedCommand({
        parseArgs: route_args_js_1.parseModelsListRouteArgs,
        runParsedArgs: async (args) => {
            const { modelsListCommand } = await Promise.resolve().then(() => __importStar(require("../../commands/models.js")));
            await modelsListCommand(args, runtime_js_1.defaultRuntime);
        },
    }),
    "models-status": defineRoutedCommand({
        parseArgs: route_args_js_1.parseModelsStatusRouteArgs,
        runParsedArgs: async (args) => {
            const { modelsStatusCommand } = await Promise.resolve().then(() => __importStar(require("../../commands/models.js")));
            await modelsStatusCommand(args, runtime_js_1.defaultRuntime);
        },
    }),
};
