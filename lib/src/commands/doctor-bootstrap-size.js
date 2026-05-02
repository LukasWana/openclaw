"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.noteBootstrapFileSize = noteBootstrapFileSize;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const bootstrap_budget_js_1 = require("../agents/bootstrap-budget.js");
const bootstrap_files_js_1 = require("../agents/bootstrap-files.js");
const pi_embedded_helpers_js_1 = require("../agents/pi-embedded-helpers.js");
const note_js_1 = require("../terminal/note.js");
function formatInt(value) {
    return new Intl.NumberFormat("en-US").format(Math.max(0, Math.floor(value)));
}
function formatPercent(numerator, denominator) {
    if (!Number.isFinite(denominator) || denominator <= 0) {
        return "0%";
    }
    const pct = Math.min(100, Math.max(0, Math.round((numerator / denominator) * 100)));
    return `${pct}%`;
}
function formatCauses(causes) {
    if (causes.length === 0) {
        return "unknown";
    }
    return causes.map((cause) => (cause === "per-file-limit" ? "max/file" : "max/total")).join(", ");
}
async function noteBootstrapFileSize(cfg) {
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const bootstrapMaxChars = (0, pi_embedded_helpers_js_1.resolveBootstrapMaxChars)(cfg);
    const bootstrapTotalMaxChars = (0, pi_embedded_helpers_js_1.resolveBootstrapTotalMaxChars)(cfg);
    const { bootstrapFiles, contextFiles } = await (0, bootstrap_files_js_1.resolveBootstrapContextForRun)({
        workspaceDir,
        config: cfg,
    });
    const stats = (0, bootstrap_budget_js_1.buildBootstrapInjectionStats)({
        bootstrapFiles,
        injectedFiles: contextFiles,
    });
    const analysis = (0, bootstrap_budget_js_1.analyzeBootstrapBudget)({
        files: stats,
        bootstrapMaxChars,
        bootstrapTotalMaxChars,
    });
    if (!analysis.hasTruncation && analysis.nearLimitFiles.length === 0 && !analysis.totalNearLimit) {
        return analysis;
    }
    const lines = [];
    if (analysis.hasTruncation) {
        lines.push("Workspace bootstrap files exceed limits and will be truncated:");
        for (const file of analysis.truncatedFiles) {
            const truncatedChars = Math.max(0, file.rawChars - file.injectedChars);
            lines.push(`- ${file.name}: ${formatInt(file.rawChars)} raw / ${formatInt(file.injectedChars)} injected (${formatPercent(truncatedChars, file.rawChars)} truncated; ${formatCauses(file.causes)})`);
        }
    }
    else {
        lines.push("Workspace bootstrap files are near configured limits:");
    }
    const nonTruncatedNearLimit = analysis.nearLimitFiles.filter((file) => !file.truncated);
    if (nonTruncatedNearLimit.length > 0) {
        for (const file of nonTruncatedNearLimit) {
            lines.push(`- ${file.name}: ${formatInt(file.rawChars)} chars (${formatPercent(file.rawChars, bootstrapMaxChars)} of max/file ${formatInt(bootstrapMaxChars)})`);
        }
    }
    lines.push(`Total bootstrap injected chars: ${formatInt(analysis.totals.injectedChars)} (${formatPercent(analysis.totals.injectedChars, bootstrapTotalMaxChars)} of max/total ${formatInt(bootstrapTotalMaxChars)}).`);
    lines.push(`Total bootstrap raw chars (before truncation): ${formatInt(analysis.totals.rawChars)}.`);
    const needsPerFileTip = analysis.truncatedFiles.some((file) => file.causes.includes("per-file-limit")) ||
        analysis.nearLimitFiles.length > 0;
    const needsTotalTip = analysis.truncatedFiles.some((file) => file.causes.includes("total-limit")) ||
        analysis.totalNearLimit;
    if (needsPerFileTip || needsTotalTip) {
        lines.push("");
    }
    if (needsPerFileTip) {
        lines.push("- Tip: tune `agents.defaults.bootstrapMaxChars` for per-file limits.");
    }
    if (needsTotalTip) {
        lines.push("- Tip: tune `agents.defaults.bootstrapTotalMaxChars` for total-budget limits.");
    }
    (0, note_js_1.note)(lines.join("\n"), "Bootstrap file size");
    return analysis;
}
