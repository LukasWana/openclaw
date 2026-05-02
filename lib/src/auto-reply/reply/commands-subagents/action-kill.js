"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSubagentsKillAction = handleSubagentsKillAction;
const commands_subagents_control_runtime_js_1 = require("../commands-subagents-control.runtime.js");
const shared_js_1 = require("./shared.js");
async function handleSubagentsKillAction(ctx) {
    const { params, handledPrefix, requesterKey, runs, restTokens } = ctx;
    const target = restTokens[0];
    if (!target) {
        return (0, shared_js_1.stopWithText)(handledPrefix === shared_js_1.COMMAND ? "Usage: /subagents kill <id|#|all>" : "Usage: /kill <id|#|all>");
    }
    if (target === "all" || target === "*") {
        const controller = (0, shared_js_1.resolveCommandSubagentController)(params, requesterKey);
        const result = await (0, commands_subagents_control_runtime_js_1.killAllControlledSubagentRuns)({
            cfg: params.cfg,
            controller,
            runs,
        });
        if (result.status === "forbidden") {
            return (0, shared_js_1.stopWithText)(`⚠️ ${result.error}`);
        }
        if (result.killed > 0) {
            return { shouldContinue: false };
        }
        return { shouldContinue: false };
    }
    const targetResolution = (0, shared_js_1.resolveSubagentEntryForToken)(runs, target);
    if ("reply" in targetResolution) {
        return targetResolution.reply;
    }
    const controller = (0, shared_js_1.resolveCommandSubagentController)(params, requesterKey);
    const result = await (0, commands_subagents_control_runtime_js_1.killControlledSubagentRun)({
        cfg: params.cfg,
        controller,
        entry: targetResolution.entry,
    });
    if (result.status === "forbidden") {
        return (0, shared_js_1.stopWithText)(`⚠️ ${result.error}`);
    }
    if (result.status === "done") {
        return (0, shared_js_1.stopWithText)(result.text);
    }
    return { shouldContinue: false };
}
