"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleBashCommand = void 0;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const bash_command_js_1 = require("./bash-command.js");
const command_gates_js_1 = require("./command-gates.js");
const handleBashCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const { command } = params;
    const bashSlashRequested = command.commandBodyNormalized === "/bash" || command.commandBodyNormalized.startsWith("/bash ");
    const bashBangRequested = command.commandBodyNormalized.startsWith("!");
    if (!bashSlashRequested && !(bashBangRequested && command.isAuthorizedSender)) {
        return null;
    }
    const unauthorized = (0, command_gates_js_1.rejectUnauthorizedCommand)(params, "/bash");
    if (unauthorized) {
        return unauthorized;
    }
    const agentId = params.sessionKey
        ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: params.sessionKey, config: params.cfg })
        : params.agentId;
    const reply = await (0, bash_command_js_1.handleBashChatCommand)({
        ctx: params.ctx,
        cfg: params.cfg,
        agentId,
        sessionKey: params.sessionKey,
        isGroup: params.isGroup,
        elevated: params.elevated,
    });
    return { shouldContinue: false, reply };
};
exports.handleBashCommand = handleBashCommand;
