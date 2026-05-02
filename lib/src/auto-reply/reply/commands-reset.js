"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeHandleResetCommand = maybeHandleResetCommand;
const binding_targets_js_1 = require("../../channels/plugins/binding-targets.js");
const globals_js_1 = require("../../globals.js");
const session_key_js_1 = require("../../routing/session-key.js");
const targets_js_1 = require("./commands-acp/targets.js");
const commands_reset_hooks_js_1 = require("./commands-reset-hooks.js");
function applyAcpResetTailContext(ctx, resetTail) {
    const mutableCtx = ctx;
    mutableCtx.Body = resetTail;
    mutableCtx.RawBody = resetTail;
    mutableCtx.CommandBody = resetTail;
    mutableCtx.BodyForCommands = resetTail;
    mutableCtx.BodyForAgent = resetTail;
    mutableCtx.BodyStripped = resetTail;
    mutableCtx.AcpDispatchTailAfterReset = true;
}
async function maybeHandleResetCommand(params) {
    const resetMatch = params.command.commandBodyNormalized.match(/^\/(new|reset)(?:\s|$)/);
    if (!resetMatch) {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /reset from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    const commandAction = resetMatch[1] === "reset" ? "reset" : "new";
    const resetTail = params.command.commandBodyNormalized.slice(resetMatch[0].length).trimStart();
    const boundAcpSessionKey = (0, targets_js_1.resolveBoundAcpThreadSessionKey)(params);
    const boundAcpKey = boundAcpSessionKey && (0, session_key_js_1.isAcpSessionKey)(boundAcpSessionKey)
        ? boundAcpSessionKey.trim()
        : undefined;
    if (boundAcpKey) {
        const resetResult = await (0, binding_targets_js_1.resetConfiguredBindingTargetInPlace)({
            cfg: params.cfg,
            sessionKey: boundAcpKey,
            reason: commandAction,
            commandSource: `${params.command.surface}:${params.ctx.CommandSource ?? "text"}`,
        });
        if (!resetResult.ok) {
            (0, globals_js_1.logVerbose)(`acp reset failed for ${boundAcpKey}: ${resetResult.error ?? "unknown error"}`);
        }
        if (resetResult.ok) {
            params.command.resetHookTriggered = true;
            if (resetTail) {
                applyAcpResetTailContext(params.ctx, resetTail);
                if (params.rootCtx && params.rootCtx !== params.ctx) {
                    applyAcpResetTailContext(params.rootCtx, resetTail);
                }
                return { shouldContinue: false };
            }
            return {
                shouldContinue: false,
                reply: { text: "✅ ACP session reset in place." },
            };
        }
        return {
            shouldContinue: false,
            reply: { text: "⚠️ ACP session reset failed. Check /acp status and try again." },
        };
    }
    const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
    await (0, commands_reset_hooks_js_1.emitResetCommandHooks)({
        action: commandAction,
        ctx: params.ctx,
        cfg: params.cfg,
        command: params.command,
        sessionKey: params.sessionKey,
        sessionEntry: targetSessionEntry,
        previousSessionEntry: params.previousSessionEntry,
        workspaceDir: params.workspaceDir,
    });
    return null;
}
