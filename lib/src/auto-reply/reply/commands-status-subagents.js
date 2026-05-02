"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildSubagentsStatusLine = buildSubagentsStatusLine;
const subagents_utils_js_1 = require("./subagents-utils.js");
function buildSubagentsStatusLine(params) {
    const { runs, verboseEnabled, pendingDescendantsForRun } = params;
    if (runs.length === 0) {
        return undefined;
    }
    const active = runs.filter((entry) => !entry.endedAt || pendingDescendantsForRun(entry) > 0);
    const done = runs.length - active.length;
    if (verboseEnabled) {
        const labels = active
            .map((entry) => (0, subagents_utils_js_1.resolveSubagentLabel)(entry, ""))
            .filter(Boolean)
            .slice(0, 3);
        const labelText = labels.length ? ` (${labels.join(", ")})` : "";
        return `🤖 Subagents: ${active.length} active${labelText} · ${done} done`;
    }
    if (active.length > 0) {
        return `🤖 Subagents: ${active.length} active`;
    }
    return undefined;
}
