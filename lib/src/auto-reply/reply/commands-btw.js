"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleBtwCommand = void 0;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const btw_js_1 = require("../../agents/btw.js");
const btw_command_js_1 = require("./btw-command.js");
const command_gates_js_1 = require("./command-gates.js");
const BTW_USAGE = "Usage: /btw <side question>";
const handleBtwCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const question = (0, btw_command_js_1.extractBtwQuestion)(params.command.commandBodyNormalized);
    if (question === null) {
        return null;
    }
    const unauthorized = (0, command_gates_js_1.rejectUnauthorizedCommand)(params, "/btw");
    if (unauthorized) {
        return unauthorized;
    }
    if (!question) {
        return {
            shouldContinue: false,
            reply: { text: BTW_USAGE },
        };
    }
    const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
    if (!targetSessionEntry?.sessionId) {
        return {
            shouldContinue: false,
            reply: { text: "⚠️ /btw requires an active session with existing context." },
        };
    }
    const sessionAgentId = params.sessionKey
        ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: params.sessionKey, config: params.cfg })
        : params.agentId;
    const agentDir = (sessionAgentId ? (0, agent_scope_js_1.resolveAgentDir)(params.cfg, sessionAgentId) : undefined) ?? params.agentDir;
    if (!agentDir) {
        return {
            shouldContinue: false,
            reply: {
                text: "⚠️ /btw is unavailable because the active agent directory could not be resolved.",
            },
        };
    }
    try {
        await params.typing?.startTypingLoop();
        const reply = await (0, btw_js_1.runBtwSideQuestion)({
            cfg: params.cfg,
            agentDir,
            provider: params.provider,
            model: params.model,
            question,
            sessionEntry: targetSessionEntry,
            sessionStore: params.sessionStore,
            sessionKey: params.sessionKey,
            storePath: params.storePath,
            // BTW is intentionally a quick side question, so do not inherit slower
            // session-level think/reasoning settings from the main run.
            resolvedThinkLevel: "off",
            resolvedReasoningLevel: "off",
            blockReplyChunking: params.blockReplyChunking,
            resolvedBlockStreamingBreak: params.resolvedBlockStreamingBreak,
            opts: params.opts,
            isNewSession: false,
        });
        return {
            shouldContinue: false,
            reply: reply ? { ...reply, btw: { question } } : reply,
        };
    }
    catch (error) {
        const message = error instanceof Error ? error.message.trim() : "";
        return {
            shouldContinue: false,
            reply: {
                text: `⚠️ /btw failed${message ? `: ${message}` : "."}`,
                btw: { question },
                isError: true,
            },
        };
    }
};
exports.handleBtwCommand = handleBtwCommand;
