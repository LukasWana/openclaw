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
exports.handleAcpCommand = void 0;
const globals_js_1 = require("../../globals.js");
const command_gates_js_1 = require("./command-gates.js");
const shared_js_1 = require("./commands-acp/shared.js");
let lifecycleHandlersPromise;
let runtimeOptionHandlersPromise;
let diagnosticHandlersPromise;
async function loadAcpActionHandler(action) {
    if (action === "spawn" || action === "cancel" || action === "steer" || action === "close") {
        lifecycleHandlersPromise ?? (lifecycleHandlersPromise = Promise.resolve().then(() => __importStar(require("./commands-acp/lifecycle.js"))));
        const handlers = await lifecycleHandlersPromise;
        return {
            spawn: handlers.handleAcpSpawnAction,
            cancel: handlers.handleAcpCancelAction,
            steer: handlers.handleAcpSteerAction,
            close: handlers.handleAcpCloseAction,
        }[action];
    }
    if (action === "status" ||
        action === "set-mode" ||
        action === "set" ||
        action === "cwd" ||
        action === "permissions" ||
        action === "timeout" ||
        action === "model" ||
        action === "reset-options") {
        runtimeOptionHandlersPromise ?? (runtimeOptionHandlersPromise = Promise.resolve().then(() => __importStar(require("./commands-acp/runtime-options.js"))));
        const handlers = await runtimeOptionHandlersPromise;
        return {
            status: handlers.handleAcpStatusAction,
            "set-mode": handlers.handleAcpSetModeAction,
            set: handlers.handleAcpSetAction,
            cwd: handlers.handleAcpCwdAction,
            permissions: handlers.handleAcpPermissionsAction,
            timeout: handlers.handleAcpTimeoutAction,
            model: handlers.handleAcpModelAction,
            "reset-options": handlers.handleAcpResetOptionsAction,
        }[action];
    }
    diagnosticHandlersPromise ?? (diagnosticHandlersPromise = Promise.resolve().then(() => __importStar(require("./commands-acp/diagnostics.js"))));
    const handlers = await diagnosticHandlersPromise;
    const diagnosticHandlers = {
        doctor: handlers.handleAcpDoctorAction,
        install: async (params, tokens) => handlers.handleAcpInstallAction(params, tokens),
        sessions: async (params, tokens) => handlers.handleAcpSessionsAction(params, tokens),
    };
    return diagnosticHandlers[action];
}
const ACP_MUTATING_ACTIONS = new Set([
    "spawn",
    "cancel",
    "steer",
    "close",
    "status",
    "set-mode",
    "set",
    "cwd",
    "permissions",
    "timeout",
    "model",
    "reset-options",
]);
const handleAcpCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const normalized = params.command.commandBodyNormalized;
    if (!normalized.startsWith(shared_js_1.COMMAND)) {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /acp from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    const rest = normalized.slice(shared_js_1.COMMAND.length).trim();
    const tokens = rest.split(/\s+/).filter(Boolean);
    const action = (0, shared_js_1.resolveAcpAction)(tokens);
    if (action === "help") {
        return (0, shared_js_1.stopWithText)((0, shared_js_1.resolveAcpHelpText)());
    }
    if (ACP_MUTATING_ACTIONS.has(action)) {
        const scopeBlock = (0, command_gates_js_1.requireGatewayClientScopeForInternalChannel)(params, {
            label: "/acp",
            allowedScopes: ["operator.admin"],
            missingText: "This /acp action requires operator.admin on the internal channel.",
        });
        if (scopeBlock) {
            return scopeBlock;
        }
    }
    const handler = await loadAcpActionHandler(action);
    return await handler(params, tokens);
};
exports.handleAcpCommand = handleAcpCommand;
