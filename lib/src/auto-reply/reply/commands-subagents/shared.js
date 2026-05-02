"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STEER_ABORT_SETTLE_TIMEOUT_MS = exports.RECENT_WINDOW_MINUTES = exports.ACTIONS = exports.COMMAND_AGENTS = exports.COMMAND_UNFOCUS = exports.COMMAND_FOCUS = exports.COMMAND_TELL = exports.COMMAND_STEER = exports.COMMAND_KILL = exports.COMMAND = exports.resolveChannelAccountId = exports.resolveCommandSurfaceChannel = exports.stripToolMessages = exports.extractAssistantText = void 0;
exports.resolveDisplayStatus = resolveDisplayStatus;
exports.formatSubagentListLine = formatSubagentListLine;
exports.formatTimestampWithAge = formatTimestampWithAge;
exports.stopWithText = stopWithText;
exports.stopWithUnknownTargetError = stopWithUnknownTargetError;
exports.resolveSubagentTarget = resolveSubagentTarget;
exports.resolveSubagentEntryForToken = resolveSubagentEntryForToken;
exports.resolveRequesterSessionKey = resolveRequesterSessionKey;
exports.resolveCommandSubagentController = resolveCommandSubagentController;
exports.resolveHandledPrefix = resolveHandledPrefix;
exports.resolveSubagentsAction = resolveSubagentsAction;
exports.resolveFocusTargetSession = resolveFocusTargetSession;
exports.buildSubagentsHelp = buildSubagentsHelp;
exports.formatLogLines = formatLogLines;
exports.loadSubagentSessionEntry = loadSubagentSessionEntry;
const model_selection_display_js_1 = require("../../../agents/model-selection-display.js");
const subagent_capabilities_js_1 = require("../../../agents/subagent-capabilities.js");
const subagent_registry_memory_js_1 = require("../../../agents/subagent-registry-memory.js");
const subagent_registry_queries_js_1 = require("../../../agents/subagent-registry-queries.js");
const subagent_registry_state_js_1 = require("../../../agents/subagent-registry-state.js");
const sessions_helpers_js_1 = require("../../../agents/tools/sessions-helpers.js");
Object.defineProperty(exports, "extractAssistantText", { enumerable: true, get: function () { return sessions_helpers_js_1.extractAssistantText; } });
Object.defineProperty(exports, "stripToolMessages", { enumerable: true, get: function () { return sessions_helpers_js_1.stripToolMessages; } });
const call_js_1 = require("../../../gateway/call.js");
const format_relative_ts_1 = require("../../../infra/format-time/format-relative.ts");
const session_key_js_1 = require("../../../routing/session-key.js");
const session_key_js_2 = require("../../../routing/session-key.js");
const session_id_js_1 = require("../../../sessions/session-id.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const subagents_format_js_1 = require("../../../shared/subagents-format.js");
const channel_context_js_1 = require("../channel-context.js");
Object.defineProperty(exports, "resolveCommandSurfaceChannel", { enumerable: true, get: function () { return channel_context_js_1.resolveCommandSurfaceChannel; } });
Object.defineProperty(exports, "resolveChannelAccountId", { enumerable: true, get: function () { return channel_context_js_1.resolveChannelAccountId; } });
const commands_subagents_text_js_1 = require("../commands-subagents-text.js");
const subagents_utils_js_1 = require("../subagents-utils.js");
exports.COMMAND = "/subagents";
exports.COMMAND_KILL = "/kill";
exports.COMMAND_STEER = "/steer";
exports.COMMAND_TELL = "/tell";
exports.COMMAND_FOCUS = "/focus";
exports.COMMAND_UNFOCUS = "/unfocus";
exports.COMMAND_AGENTS = "/agents";
exports.ACTIONS = new Set([
    "list",
    "kill",
    "log",
    "send",
    "steer",
    "info",
    "spawn",
    "focus",
    "unfocus",
    "agents",
    "help",
]);
exports.RECENT_WINDOW_MINUTES = 30;
const SUBAGENT_TASK_PREVIEW_MAX = 110;
exports.STEER_ABORT_SETTLE_TIMEOUT_MS = 5000;
function compactLine(value) {
    return value.replace(/\s+/g, " ").trim();
}
function formatTaskPreview(value) {
    return (0, subagents_format_js_1.truncateLine)(compactLine(value), SUBAGENT_TASK_PREVIEW_MAX);
}
function resolveDisplayStatus(entry, options) {
    const pendingDescendants = Math.max(0, options?.pendingDescendants ?? 0);
    if (pendingDescendants > 0) {
        const childLabel = pendingDescendants === 1 ? "child" : "children";
        return `active (waiting on ${pendingDescendants} ${childLabel})`;
    }
    const status = (0, subagents_utils_js_1.formatRunStatus)(entry);
    return status === "error" ? "failed" : status;
}
function formatSubagentListLine(params) {
    const usageText = (0, subagents_format_js_1.formatTokenUsageDisplay)(params.sessionEntry);
    const label = (0, subagents_format_js_1.truncateLine)((0, subagents_utils_js_1.formatRunLabel)(params.entry, { maxLength: 48 }), 48);
    const task = formatTaskPreview(params.entry.task);
    const runtime = (0, subagents_format_js_1.formatDurationCompact)(params.runtimeMs) ?? "n/a";
    const status = resolveDisplayStatus(params.entry, {
        pendingDescendants: params.pendingDescendants,
    });
    return `${params.index}. ${label} (${(0, model_selection_display_js_1.resolveModelDisplayName)({
        runtimeProvider: typeof params.sessionEntry?.modelProvider === "string"
            ? params.sessionEntry.modelProvider
            : null,
        runtimeModel: typeof params.sessionEntry?.model === "string" ? params.sessionEntry.model : null,
        overrideProvider: typeof params.sessionEntry?.providerOverride === "string"
            ? params.sessionEntry.providerOverride
            : null,
        overrideModel: typeof params.sessionEntry?.modelOverride === "string"
            ? params.sessionEntry.modelOverride
            : null,
        fallbackModel: params.entry.model,
    })}, ${runtime}${usageText ? `, ${usageText}` : ""}) ${status}${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(task) !== (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(label)
        ? ` - ${task}`
        : ""}`;
}
function formatTimestamp(valueMs) {
    if (!valueMs || !Number.isFinite(valueMs) || valueMs <= 0) {
        return "n/a";
    }
    return new Date(valueMs).toISOString();
}
function formatTimestampWithAge(valueMs) {
    if (!valueMs || !Number.isFinite(valueMs) || valueMs <= 0) {
        return "n/a";
    }
    return `${formatTimestamp(valueMs)} (${(0, format_relative_ts_1.formatTimeAgo)(Date.now() - valueMs, { fallback: "n/a" })})`;
}
function stopWithText(text) {
    return { shouldContinue: false, reply: { text } };
}
function stopWithUnknownTargetError(error) {
    return stopWithText(`⚠️ ${error ?? "Unknown subagent."}`);
}
function resolveSubagentTarget(runs, token) {
    return (0, subagents_utils_js_1.resolveSubagentTargetFromRuns)({
        runs,
        token,
        recentWindowMinutes: exports.RECENT_WINDOW_MINUTES,
        label: (entry) => (0, subagents_utils_js_1.formatRunLabel)(entry),
        isActive: (entry) => !entry.endedAt ||
            Math.max(0, (0, subagent_registry_queries_js_1.countPendingDescendantRunsFromRuns)((0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns), entry.childSessionKey)) > 0,
        errors: {
            missingTarget: "Missing subagent id.",
            invalidIndex: (value) => `Invalid subagent index: ${value}`,
            unknownSession: (value) => `Unknown subagent session: ${value}`,
            ambiguousLabel: (value) => `Ambiguous subagent label: ${value}`,
            ambiguousLabelPrefix: (value) => `Ambiguous subagent label prefix: ${value}`,
            ambiguousRunIdPrefix: (value) => `Ambiguous run id prefix: ${value}`,
            unknownTarget: (value) => `Unknown subagent id: ${value}`,
        },
    });
}
function resolveSubagentEntryForToken(runs, token) {
    const resolved = resolveSubagentTarget(runs, token);
    if (!resolved.entry) {
        return { reply: stopWithUnknownTargetError(resolved.error) };
    }
    return { entry: resolved.entry };
}
function resolveRequesterSessionKey(params, opts) {
    const commandTarget = (0, string_coerce_js_1.normalizeOptionalString)(params.ctx.CommandTargetSessionKey);
    const commandSession = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey);
    const shouldPreferCommandTarget = opts?.preferCommandTarget ?? params.ctx.CommandSource === "native";
    const raw = shouldPreferCommandTarget
        ? commandTarget || commandSession
        : commandSession || commandTarget;
    if (!raw) {
        return undefined;
    }
    const { mainKey, alias } = (0, sessions_helpers_js_1.resolveMainSessionAlias)(params.cfg);
    return (0, sessions_helpers_js_1.resolveInternalSessionKey)({ key: raw, alias, mainKey });
}
function resolveCommandSubagentController(params, requesterKey) {
    if (!(0, session_key_js_2.isSubagentSessionKey)(requesterKey)) {
        return {
            controllerSessionKey: requesterKey,
            callerSessionKey: requesterKey,
            callerIsSubagent: false,
            controlScope: "children",
        };
    }
    const capabilities = (0, subagent_capabilities_js_1.resolveStoredSubagentCapabilities)(requesterKey, {
        cfg: params.cfg,
    });
    return {
        controllerSessionKey: requesterKey,
        callerSessionKey: requesterKey,
        callerIsSubagent: true,
        controlScope: capabilities.controlScope,
    };
}
function resolveHandledPrefix(normalized) {
    return normalized.startsWith(exports.COMMAND)
        ? exports.COMMAND
        : normalized.startsWith(exports.COMMAND_KILL)
            ? exports.COMMAND_KILL
            : normalized.startsWith(exports.COMMAND_STEER)
                ? exports.COMMAND_STEER
                : normalized.startsWith(exports.COMMAND_TELL)
                    ? exports.COMMAND_TELL
                    : normalized.startsWith(exports.COMMAND_FOCUS)
                        ? exports.COMMAND_FOCUS
                        : normalized.startsWith(exports.COMMAND_UNFOCUS)
                            ? exports.COMMAND_UNFOCUS
                            : normalized.startsWith(exports.COMMAND_AGENTS)
                                ? exports.COMMAND_AGENTS
                                : null;
}
function resolveSubagentsAction(params) {
    if (params.handledPrefix === exports.COMMAND) {
        const [actionRaw] = params.restTokens;
        const action = ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(actionRaw) || "list");
        if (!exports.ACTIONS.has(action)) {
            return null;
        }
        params.restTokens.splice(0, 1);
        return action;
    }
    if (params.handledPrefix === exports.COMMAND_KILL) {
        return "kill";
    }
    if (params.handledPrefix === exports.COMMAND_FOCUS) {
        return "focus";
    }
    if (params.handledPrefix === exports.COMMAND_UNFOCUS) {
        return "unfocus";
    }
    if (params.handledPrefix === exports.COMMAND_AGENTS) {
        return "agents";
    }
    return "steer";
}
async function resolveFocusTargetSession(params) {
    const subagentMatch = resolveSubagentTarget(params.runs, params.token);
    if (subagentMatch.entry) {
        const key = subagentMatch.entry.childSessionKey;
        const parsed = (0, session_key_js_1.parseAgentSessionKey)(key);
        return {
            targetKind: "subagent",
            targetSessionKey: key,
            agentId: parsed?.agentId ?? "main",
            label: (0, subagents_utils_js_1.formatRunLabel)(subagentMatch.entry),
        };
    }
    const token = params.token.trim();
    if (!token) {
        return null;
    }
    const attempts = [];
    attempts.push({ key: token });
    if ((0, session_id_js_1.looksLikeSessionId)(token)) {
        attempts.push({ sessionId: token });
    }
    attempts.push({ label: token });
    for (const attempt of attempts) {
        try {
            const resolved = await (0, call_js_1.callGateway)({
                method: "sessions.resolve",
                params: attempt,
            });
            const key = (0, string_coerce_js_1.normalizeOptionalString)(resolved?.key) ?? "";
            if (!key) {
                continue;
            }
            const parsed = (0, session_key_js_1.parseAgentSessionKey)(key);
            return {
                targetKind: key.includes(":subagent:") ? "subagent" : "acp",
                targetSessionKey: key,
                agentId: parsed?.agentId ?? "main",
                label: token,
            };
        }
        catch {
            // Try the next resolution strategy.
        }
    }
    return null;
}
function buildSubagentsHelp() {
    return [
        "Subagents",
        "Usage:",
        "- /subagents list",
        "- /subagents kill <id|#|all>",
        "- /subagents log <id|#> [limit] [tools]",
        "- /subagents info <id|#>",
        "- /subagents send <id|#> <message>",
        "- /subagents steer <id|#> <message>",
        "- /subagents spawn <agentId> <task> [--model <model>] [--thinking <level>]",
        "- /focus <subagent-label|session-key|session-id|session-label>",
        "- /unfocus",
        "- /agents",
        "- /session idle <duration|off>",
        "- /session max-age <duration|off>",
        "- /kill <id|#|all>",
        "- /steer <id|#> <message>",
        "- /tell <id|#> <message>",
        "",
        "Ids: use the list index (#), runId/session prefix, label, or full session key.",
    ].join("\n");
}
function formatLogLines(messages) {
    const lines = [];
    for (const msg of messages) {
        const extracted = (0, commands_subagents_text_js_1.extractMessageText)(msg);
        if (!extracted) {
            continue;
        }
        const label = extracted.role === "assistant" ? "Assistant" : "User";
        lines.push(`${label}: ${extracted.text}`);
    }
    return lines;
}
function loadSubagentSessionEntry(params, childKey, loaders, storeCache) {
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(childKey);
    const storePath = loaders.resolveStorePath(params.cfg.session?.store, {
        agentId: parsed?.agentId,
    });
    let store = storeCache?.get(storePath);
    if (!store) {
        store = loaders.loadSessionStore(storePath);
        storeCache?.set(storePath, store);
    }
    return { storePath, store, entry: store[childKey] };
}
