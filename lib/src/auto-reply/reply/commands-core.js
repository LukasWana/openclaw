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
exports.emitResetCommandHooks = void 0;
exports.handleCommands = handleCommands;
const commands_registry_js_1 = require("../commands-registry.js");
const commands_reset_js_1 = require("./commands-reset.js");
var commands_reset_hooks_js_1 = require("./commands-reset-hooks.js");
Object.defineProperty(exports, "emitResetCommandHooks", { enumerable: true, get: function () { return commands_reset_hooks_js_1.emitResetCommandHooks; } });
let commandHandlersRuntimePromise = null;
function loadCommandHandlersRuntime() {
    commandHandlersRuntimePromise ?? (commandHandlersRuntimePromise = Promise.resolve().then(() => __importStar(require("./commands-handlers.runtime.js"))));
    return commandHandlersRuntimePromise;
}
let HANDLERS = null;
async function handleCommands(params) {
    if (HANDLERS === null) {
        HANDLERS = (await loadCommandHandlersRuntime()).loadCommandHandlers();
    }
    const resetResult = await (0, commands_reset_js_1.maybeHandleResetCommand)(params);
    if (resetResult) {
        return resetResult;
    }
    const allowTextCommands = (0, commands_registry_js_1.shouldHandleTextCommands)({
        cfg: params.cfg,
        surface: params.command.surface,
        commandSource: params.ctx.CommandSource,
    });
    for (const handler of HANDLERS) {
        const result = await handler(params, allowTextCommands);
        if (result) {
            return result;
        }
    }
    // sendPolicy "deny" is now handled downstream in dispatch-from-config.ts
    // by suppressing outbound delivery while still allowing the agent to process
    // the inbound message (context, memory, tool calls). See #53328.
    return { shouldContinue: true };
}
