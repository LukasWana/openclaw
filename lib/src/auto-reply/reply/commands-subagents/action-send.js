"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSubagentsSendAction = handleSubagentsSendAction;
const commands_subagents_control_runtime_js_1 = require("../commands-subagents-control.runtime.js");
const subagents_utils_js_1 = require("../subagents-utils.js");
const shared_js_1 = require("./shared.js");
async function handleSubagentsSendAction(ctx, steerRequested) {
    const { params, handledPrefix, runs, restTokens } = ctx;
    const target = restTokens[0];
    const message = restTokens.slice(1).join(" ").trim();
    if (!target || !message) {
        return (0, shared_js_1.stopWithText)(steerRequested
            ? handledPrefix === shared_js_1.COMMAND
                ? "Usage: /subagents steer <id|#> <message>"
                : `Usage: ${handledPrefix} <id|#> <message>`
            : "Usage: /subagents send <id|#> <message>");
    }
    const targetResolution = (0, shared_js_1.resolveSubagentEntryForToken)(runs, target);
    if ("reply" in targetResolution) {
        return targetResolution.reply;
    }
    const controller = (0, shared_js_1.resolveCommandSubagentController)(params, ctx.requesterKey);
    if (steerRequested) {
        const result = await (0, commands_subagents_control_runtime_js_1.steerControlledSubagentRun)({
            cfg: params.cfg,
            controller,
            entry: targetResolution.entry,
            message,
        });
        if (result.status === "accepted") {
            return (0, shared_js_1.stopWithText)(`steered ${(0, subagents_utils_js_1.formatRunLabel)(targetResolution.entry)} (run ${result.runId.slice(0, 8)}).`);
        }
        if (result.status === "done" && result.text) {
            return (0, shared_js_1.stopWithText)(result.text);
        }
        if (result.status === "error") {
            return (0, shared_js_1.stopWithText)(`send failed: ${result.error ?? "error"}`);
        }
        return (0, shared_js_1.stopWithText)(`⚠️ ${result.error ?? "send failed"}`);
    }
    const result = await (0, commands_subagents_control_runtime_js_1.sendControlledSubagentMessage)({
        cfg: params.cfg,
        controller,
        entry: targetResolution.entry,
        message,
    });
    if (result.status === "timeout") {
        return (0, shared_js_1.stopWithText)(`⏳ Subagent still running (run ${result.runId.slice(0, 8)}).`);
    }
    if (result.status === "error") {
        return (0, shared_js_1.stopWithText)(`⚠️ Subagent error: ${result.error} (run ${result.runId.slice(0, 8)}).`);
    }
    if (result.status === "forbidden") {
        return (0, shared_js_1.stopWithText)(`⚠️ ${result.error ?? "send failed"}`);
    }
    if (result.status === "done") {
        return (0, shared_js_1.stopWithText)(result.text);
    }
    return (0, shared_js_1.stopWithText)(result.replyText ??
        `✅ Sent to ${(0, subagents_utils_js_1.formatRunLabel)(targetResolution.entry)} (run ${result.runId.slice(0, 8)}).`);
}
