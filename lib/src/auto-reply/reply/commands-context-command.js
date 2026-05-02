"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleContextCommand = void 0;
const globals_js_1 = require("../../globals.js");
const commands_context_report_js_1 = require("./commands-context-report.js");
const handleContextCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const normalized = params.command.commandBodyNormalized;
    if (normalized !== "/context" && !normalized.startsWith("/context ")) {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /context from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    return { shouldContinue: false, reply: await (0, commands_context_report_js_1.buildContextReply)(params) };
};
exports.handleContextCommand = handleContextCommand;
