"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSubagentsListAction = handleSubagentsListAction;
const subagent_list_js_1 = require("../../../agents/subagent-list.js");
const shared_js_1 = require("./shared.js");
function handleSubagentsListAction(ctx) {
    const { params, runs } = ctx;
    const list = (0, subagent_list_js_1.buildSubagentList)({
        cfg: params.cfg,
        runs,
        recentMinutes: shared_js_1.RECENT_WINDOW_MINUTES,
        taskMaxChars: 110,
    });
    const lines = ["active subagents:", "-----"];
    if (list.active.length === 0) {
        lines.push("(none)");
    }
    else {
        lines.push(list.active.map((entry) => entry.line).join("\n"));
    }
    lines.push("", `recent subagents (last ${shared_js_1.RECENT_WINDOW_MINUTES}m):`, "-----");
    if (list.recent.length === 0) {
        lines.push("(none)");
    }
    else {
        lines.push(list.recent.map((entry) => entry.line).join("\n"));
    }
    return (0, shared_js_1.stopWithText)(lines.join("\n"));
}
