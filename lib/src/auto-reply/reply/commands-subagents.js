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
exports.handleSubagentsCommand = exports.extractMessageText = void 0;
const globals_js_1 = require("../../globals.js");
const commands_subagents_dispatch_js_1 = require("./commands-subagents-dispatch.js");
var commands_subagents_text_js_1 = require("./commands-subagents-text.js");
Object.defineProperty(exports, "extractMessageText", { enumerable: true, get: function () { return commands_subagents_text_js_1.extractMessageText; } });
let actionAgentsPromise = null;
let actionFocusPromise = null;
let actionHelpPromise = null;
let actionInfoPromise = null;
let actionKillPromise = null;
let actionListPromise = null;
let actionLogPromise = null;
let actionSendPromise = null;
let actionSpawnPromise = null;
let actionUnfocusPromise = null;
let controlRuntimePromise = null;
function loadAgentsAction() {
    actionAgentsPromise ?? (actionAgentsPromise = Promise.resolve().then(() => __importStar(require("./commands-subagents/action-agents.js"))));
    return actionAgentsPromise;
}
function loadFocusAction() {
    actionFocusPromise ?? (actionFocusPromise = Promise.resolve().then(() => __importStar(require("./commands-subagents/action-focus.js"))));
    return actionFocusPromise;
}
function loadHelpAction() {
    actionHelpPromise ?? (actionHelpPromise = Promise.resolve().then(() => __importStar(require("./commands-subagents/action-help.js"))));
    return actionHelpPromise;
}
function loadInfoAction() {
    actionInfoPromise ?? (actionInfoPromise = Promise.resolve().then(() => __importStar(require("./commands-subagents/action-info.js"))));
    return actionInfoPromise;
}
function loadKillAction() {
    actionKillPromise ?? (actionKillPromise = Promise.resolve().then(() => __importStar(require("./commands-subagents/action-kill.js"))));
    return actionKillPromise;
}
function loadListAction() {
    actionListPromise ?? (actionListPromise = Promise.resolve().then(() => __importStar(require("./commands-subagents/action-list.js"))));
    return actionListPromise;
}
function loadLogAction() {
    actionLogPromise ?? (actionLogPromise = Promise.resolve().then(() => __importStar(require("./commands-subagents/action-log.js"))));
    return actionLogPromise;
}
function loadSendAction() {
    actionSendPromise ?? (actionSendPromise = Promise.resolve().then(() => __importStar(require("./commands-subagents/action-send.js"))));
    return actionSendPromise;
}
function loadSpawnAction() {
    actionSpawnPromise ?? (actionSpawnPromise = Promise.resolve().then(() => __importStar(require("./commands-subagents/action-spawn.js"))));
    return actionSpawnPromise;
}
function loadUnfocusAction() {
    actionUnfocusPromise ?? (actionUnfocusPromise = Promise.resolve().then(() => __importStar(require("./commands-subagents/action-unfocus.js"))));
    return actionUnfocusPromise;
}
function loadControlRuntime() {
    controlRuntimePromise ?? (controlRuntimePromise = Promise.resolve().then(() => __importStar(require("./commands-subagents-control.runtime.js"))));
    return controlRuntimePromise;
}
const handleSubagentsCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const normalized = params.command.commandBodyNormalized;
    const handledPrefix = (0, commands_subagents_dispatch_js_1.resolveHandledPrefix)(normalized);
    if (!handledPrefix) {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring ${handledPrefix} from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    const rest = normalized.slice(handledPrefix.length).trim();
    const restTokens = rest.split(/\s+/).filter(Boolean);
    const action = (0, commands_subagents_dispatch_js_1.resolveSubagentsAction)({ handledPrefix, restTokens });
    if (!action) {
        return (await loadHelpAction()).handleSubagentsHelpAction();
    }
    const requesterKey = action === "spawn"
        ? (0, commands_subagents_dispatch_js_1.resolveRequesterSessionKey)(params, {
            preferCommandTarget: true,
        })
        : (0, commands_subagents_dispatch_js_1.resolveRequesterSessionKey)(params);
    if (!requesterKey) {
        return (0, commands_subagents_dispatch_js_1.stopWithText)("⚠️ Missing session key.");
    }
    const ctx = {
        params,
        handledPrefix,
        requesterKey,
        runs: (await loadControlRuntime()).listControlledSubagentRuns(requesterKey),
        restTokens,
    };
    switch (action) {
        case "help":
            return (await loadHelpAction()).handleSubagentsHelpAction();
        case "agents":
            return (await loadAgentsAction()).handleSubagentsAgentsAction(ctx);
        case "focus":
            return await (await loadFocusAction()).handleSubagentsFocusAction(ctx);
        case "unfocus":
            return await (await loadUnfocusAction()).handleSubagentsUnfocusAction(ctx);
        case "list":
            return (await loadListAction()).handleSubagentsListAction(ctx);
        case "kill":
            return await (await loadKillAction()).handleSubagentsKillAction(ctx);
        case "info":
            return (await loadInfoAction()).handleSubagentsInfoAction(ctx);
        case "log":
            return await (await loadLogAction()).handleSubagentsLogAction(ctx);
        case "send":
            return await (await loadSendAction()).handleSubagentsSendAction(ctx, false);
        case "steer":
            return await (await loadSendAction()).handleSubagentsSendAction(ctx, true);
        case "spawn":
            return await (await loadSpawnAction()).handleSubagentsSpawnAction(ctx);
        default:
            return (await loadHelpAction()).handleSubagentsHelpAction();
    }
};
exports.handleSubagentsCommand = handleSubagentsCommand;
