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
exports.buildContextReply = buildContextReply;
const bootstrap_budget_js_1 = require("../../agents/bootstrap-budget.js");
const bootstrap_js_1 = require("../../agents/pi-embedded-helpers/bootstrap.js");
const system_prompt_report_js_1 = require("../../agents/system-prompt-report.js");
const types_js_1 = require("../../config/sessions/types.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const cjk_chars_js_1 = require("../../utils/cjk-chars.js");
function formatInt(n) {
    return new Intl.NumberFormat("en-US").format(n);
}
function formatCharsAndTokens(chars) {
    return `${formatInt(chars)} chars (~${formatInt((0, cjk_chars_js_1.estimateTokensFromChars)(chars))} tok)`;
}
function parseContextArgs(commandBodyNormalized) {
    if (commandBodyNormalized === "/context") {
        return "";
    }
    if (commandBodyNormalized.startsWith("/context ")) {
        return commandBodyNormalized.slice(8).trim();
    }
    return "";
}
function formatListTop(entries, cap) {
    const sorted = [...entries].toSorted((a, b) => b.value - a.value);
    const top = sorted.slice(0, cap);
    const omitted = Math.max(0, sorted.length - top.length);
    const lines = top.map((e) => `- ${e.name}: ${formatCharsAndTokens(e.value)}`);
    return { lines, omitted };
}
async function resolveContextReport(params) {
    const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
    const existing = targetSessionEntry?.systemPromptReport;
    if (existing && existing.source === "run") {
        return existing;
    }
    const bootstrapMaxChars = (0, bootstrap_js_1.resolveBootstrapMaxChars)(params.cfg);
    const bootstrapTotalMaxChars = (0, bootstrap_js_1.resolveBootstrapTotalMaxChars)(params.cfg);
    const { resolveCommandsSystemPromptBundle } = await Promise.resolve().then(() => __importStar(require("./commands-system-prompt.js")));
    const { systemPrompt, tools, skillsPrompt, bootstrapFiles, injectedFiles, sandboxRuntime } = await resolveCommandsSystemPromptBundle(params);
    return (0, system_prompt_report_js_1.buildSystemPromptReport)({
        source: "estimate",
        generatedAt: Date.now(),
        sessionId: targetSessionEntry?.sessionId,
        sessionKey: params.sessionKey,
        provider: params.provider,
        model: params.model,
        workspaceDir: params.workspaceDir,
        bootstrapMaxChars,
        bootstrapTotalMaxChars,
        sandbox: { mode: sandboxRuntime.mode, sandboxed: sandboxRuntime.sandboxed },
        systemPrompt,
        bootstrapFiles,
        injectedFiles,
        skillsPrompt,
        tools,
    });
}
async function buildContextReply(params) {
    const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
    const args = parseContextArgs(params.command.commandBodyNormalized);
    const sub = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(args.split(/\s+/).find(Boolean));
    if (!sub || sub === "help") {
        return {
            text: [
                "🧠 /context",
                "",
                "What counts as context (high-level), plus a breakdown mode.",
                "",
                "Try:",
                "- /context list   (short breakdown)",
                "- /context detail (per-file + per-tool + per-skill + system prompt size)",
                "- /context json   (same, machine-readable)",
                "",
                "Inline shortcut = a command token inside a normal message (e.g. “hey /status”). It runs immediately (allowlisted senders only) and is stripped before the model sees the remaining text.",
            ].join("\n"),
        };
    }
    const report = await resolveContextReport(params);
    const cachedContextUsageTokens = (0, types_js_1.resolveFreshSessionTotalTokens)(targetSessionEntry);
    const session = {
        totalTokens: targetSessionEntry?.totalTokens ?? null,
        totalTokensFresh: targetSessionEntry?.totalTokensFresh ?? null,
        inputTokens: targetSessionEntry?.inputTokens ?? null,
        outputTokens: targetSessionEntry?.outputTokens ?? null,
        contextTokens: params.contextTokens ?? null,
    };
    if (sub === "json") {
        return { text: JSON.stringify({ report, session }, null, 2) };
    }
    if (sub !== "list" && sub !== "show" && sub !== "detail" && sub !== "deep") {
        return {
            text: [
                "Unknown /context mode.",
                "Use: /context, /context list, /context detail, or /context json",
            ].join("\n"),
        };
    }
    const fileLines = report.injectedWorkspaceFiles.map((f) => {
        const status = f.missing ? "MISSING" : f.truncated ? "TRUNCATED" : "OK";
        const raw = f.missing ? "0" : formatCharsAndTokens(f.rawChars);
        const injected = f.missing ? "0" : formatCharsAndTokens(f.injectedChars);
        return `- ${f.name}: ${status} | raw ${raw} | injected ${injected}`;
    });
    const sandboxLine = `Sandbox: mode=${report.sandbox?.mode ?? "unknown"} sandboxed=${report.sandbox?.sandboxed ?? false}`;
    const toolSchemaLine = `Tool schemas (JSON): ${formatCharsAndTokens(report.tools.schemaChars)} (counts toward context; not shown as text)`;
    const toolListLine = `Tool list (system prompt text): ${formatCharsAndTokens(report.tools.listChars)}`;
    const skillNameSet = new Set(report.skills.entries.map((s) => s.name));
    const skillNames = Array.from(skillNameSet);
    const toolNames = report.tools.entries.map((t) => t.name);
    const formatNameList = (names, cap) => names.length <= cap
        ? names.join(", ")
        : `${names.slice(0, cap).join(", ")}, … (+${names.length - cap} more)`;
    const skillsLine = `Skills list (system prompt text): ${formatCharsAndTokens(report.skills.promptChars)} (${skillNameSet.size} skills)`;
    const skillsNamesLine = skillNameSet.size
        ? `Skills: ${formatNameList(skillNames, 20)}`
        : "Skills: (none)";
    const toolsNamesLine = toolNames.length
        ? `Tools: ${formatNameList(toolNames, 30)}`
        : "Tools: (none)";
    const systemPromptLine = `System prompt (${report.source}): ${formatCharsAndTokens(report.systemPrompt.chars)} (Project Context ${formatCharsAndTokens(report.systemPrompt.projectContextChars)})`;
    const workspaceLabel = report.workspaceDir ?? params.workspaceDir;
    const bootstrapMaxChars = typeof report.bootstrapMaxChars === "number" &&
        Number.isFinite(report.bootstrapMaxChars) &&
        report.bootstrapMaxChars > 0
        ? report.bootstrapMaxChars
        : (0, bootstrap_js_1.resolveBootstrapMaxChars)(params.cfg);
    const bootstrapTotalMaxChars = typeof report.bootstrapTotalMaxChars === "number" &&
        Number.isFinite(report.bootstrapTotalMaxChars) &&
        report.bootstrapTotalMaxChars > 0
        ? report.bootstrapTotalMaxChars
        : (0, bootstrap_js_1.resolveBootstrapTotalMaxChars)(params.cfg);
    const bootstrapMaxLabel = `${formatInt(bootstrapMaxChars)} chars`;
    const bootstrapTotalLabel = `${formatInt(bootstrapTotalMaxChars)} chars`;
    const bootstrapAnalysis = (0, bootstrap_budget_js_1.analyzeBootstrapBudget)({
        files: report.injectedWorkspaceFiles,
        bootstrapMaxChars,
        bootstrapTotalMaxChars,
    });
    const truncatedBootstrapFiles = bootstrapAnalysis.truncatedFiles;
    const truncationCauseCounts = truncatedBootstrapFiles.reduce((acc, file) => {
        for (const cause of file.causes) {
            if (cause === "per-file-limit") {
                acc.perFile += 1;
            }
            else if (cause === "total-limit") {
                acc.total += 1;
            }
        }
        return acc;
    }, { perFile: 0, total: 0 });
    const truncationCauseParts = [
        truncationCauseCounts.perFile > 0
            ? `${truncationCauseCounts.perFile} file(s) exceeded max/file`
            : null,
        truncationCauseCounts.total > 0 ? `${truncationCauseCounts.total} file(s) hit max/total` : null,
    ].filter(Boolean);
    const bootstrapWarningLines = truncatedBootstrapFiles.length > 0
        ? [
            `⚠ Bootstrap context is over configured limits: ${truncatedBootstrapFiles.length} file(s) truncated (${formatInt(bootstrapAnalysis.totals.rawChars)} raw chars -> ${formatInt(bootstrapAnalysis.totals.injectedChars)} injected chars).`,
            ...(truncationCauseParts.length ? [`Causes: ${truncationCauseParts.join("; ")}.`] : []),
            "Tip: increase `agents.defaults.bootstrapMaxChars` and/or `agents.defaults.bootstrapTotalMaxChars` if this truncation is not intentional.",
        ]
        : [];
    const contextWindowLabel = session.contextTokens != null ? formatInt(session.contextTokens) : "?";
    const totalsLine = cachedContextUsageTokens != null
        ? `Session tokens (cached): ${formatInt(cachedContextUsageTokens)} total / ctx=${contextWindowLabel}`
        : `Session tokens (cached): unknown / ctx=${contextWindowLabel}`;
    const sharedContextLines = [
        `Workspace: ${workspaceLabel}`,
        `Bootstrap max/file: ${bootstrapMaxLabel}`,
        `Bootstrap max/total: ${bootstrapTotalLabel}`,
        sandboxLine,
        systemPromptLine,
        ...(bootstrapWarningLines.length ? ["", ...bootstrapWarningLines] : []),
        "",
        "Injected workspace files:",
        ...fileLines,
        "",
        skillsLine,
        skillsNamesLine,
    ];
    if (sub === "detail" || sub === "deep") {
        const perSkill = formatListTop(report.skills.entries.map((s) => ({ name: s.name, value: s.blockChars })), 30);
        const perToolSchema = formatListTop(report.tools.entries.map((t) => ({ name: t.name, value: t.schemaChars })), 30);
        const perToolSummary = formatListTop(report.tools.entries.map((t) => ({ name: t.name, value: t.summaryChars })), 30);
        const toolPropsLines = report.tools.entries
            .filter((t) => t.propertiesCount != null)
            .toSorted((a, b) => (b.propertiesCount ?? 0) - (a.propertiesCount ?? 0))
            .slice(0, 30)
            .map((t) => `- ${t.name}: ${t.propertiesCount} params`);
        // `systemPrompt.chars` already includes injected files, skills, and tool-list text.
        // Add only tool schemas here so the tracked estimate stays disjoint.
        const trackedPromptChars = report.systemPrompt.chars + report.tools.schemaChars;
        const trackedPromptLine = `Tracked prompt estimate: ${formatCharsAndTokens(trackedPromptChars)}`;
        const actualContextLine = cachedContextUsageTokens != null
            ? `Actual context usage (cached): ${formatInt(cachedContextUsageTokens)} tok`
            : "Actual context usage (cached): unavailable";
        const overheadTokens = cachedContextUsageTokens != null
            ? cachedContextUsageTokens - (0, cjk_chars_js_1.estimateTokensFromChars)(trackedPromptChars)
            : null;
        const overheadLine = overheadTokens == null
            ? null
            : overheadTokens > 0
                ? `Untracked provider/runtime overhead: ~${formatInt(overheadTokens)} tok`
                : "Untracked provider/runtime overhead: not observed in cached usage";
        return {
            text: [
                "🧠 Context breakdown (detailed)",
                ...sharedContextLines,
                ...(perSkill.lines.length ? ["Top skills (prompt entry size):", ...perSkill.lines] : []),
                ...(perSkill.omitted ? [`… (+${perSkill.omitted} more skills)`] : []),
                "",
                toolListLine,
                toolSchemaLine,
                toolsNamesLine,
                "Top tools (schema size):",
                ...perToolSchema.lines,
                ...(perToolSchema.omitted ? [`… (+${perToolSchema.omitted} more tools)`] : []),
                "",
                "Top tools (summary text size):",
                ...perToolSummary.lines,
                ...(perToolSummary.omitted ? [`… (+${perToolSummary.omitted} more tools)`] : []),
                ...(toolPropsLines.length ? ["", "Tools (param count):", ...toolPropsLines] : []),
                "",
                trackedPromptLine,
                actualContextLine,
                ...(overheadLine ? [overheadLine] : []),
                "",
                totalsLine,
                "",
                "Inline shortcut: a command token inside normal text (e.g. “hey /status”) that runs immediately (allowlisted senders only) and is stripped before the model sees the remaining message.",
            ]
                .filter(Boolean)
                .join("\n"),
        };
    }
    return {
        text: [
            "🧠 Context breakdown",
            ...sharedContextLines,
            toolListLine,
            toolSchemaLine,
            toolsNamesLine,
            "",
            totalsLine,
            "",
            "Inline shortcut: a command token inside normal text (e.g. “hey /status”) that runs immediately (allowlisted senders only) and is stripped before the model sees the remaining message.",
        ].join("\n"),
    };
}
