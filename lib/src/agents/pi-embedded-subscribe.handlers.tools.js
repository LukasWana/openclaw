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
exports.handleToolExecutionStart = handleToolExecutionStart;
exports.handleToolExecutionUpdate = handleToolExecutionUpdate;
exports.handleToolExecutionEnd = handleToolExecutionEnd;
const agent_events_js_1 = require("../infra/agent-events.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const exec_approval_result_js_1 = require("./exec-approval-result.js");
const pi_embedded_helpers_js_1 = require("./pi-embedded-helpers.js");
const pi_embedded_messaging_js_1 = require("./pi-embedded-messaging.js");
const replay_state_js_1 = require("./pi-embedded-runner/replay-state.js");
const pi_embedded_subscribe_promise_js_1 = require("./pi-embedded-subscribe.promise.js");
const pi_embedded_subscribe_tools_js_1 = require("./pi-embedded-subscribe.tools.js");
const pi_embedded_utils_js_1 = require("./pi-embedded-utils.js");
const tool_mutation_js_1 = require("./tool-mutation.js");
const tool_policy_js_1 = require("./tool-policy.js");
let execApprovalReplyModulePromise;
let hookRunnerGlobalModulePromise;
let mediaParseModulePromise;
let beforeToolCallModulePromise;
function loadExecApprovalReply() {
    execApprovalReplyModulePromise ?? (execApprovalReplyModulePromise = Promise.resolve().then(() => __importStar(require("../infra/exec-approval-reply.js"))));
    return execApprovalReplyModulePromise;
}
function loadHookRunnerGlobal() {
    hookRunnerGlobalModulePromise ?? (hookRunnerGlobalModulePromise = Promise.resolve().then(() => __importStar(require("../plugins/hook-runner-global.js"))));
    return hookRunnerGlobalModulePromise;
}
function loadMediaParse() {
    mediaParseModulePromise ?? (mediaParseModulePromise = Promise.resolve().then(() => __importStar(require("../media/parse.js"))));
    return mediaParseModulePromise;
}
function loadBeforeToolCall() {
    beforeToolCallModulePromise ?? (beforeToolCallModulePromise = Promise.resolve().then(() => __importStar(require("./pi-tools.before-tool-call.js"))));
    return beforeToolCallModulePromise;
}
/** Track tool execution start data for after_tool_call hook. */
const toolStartData = new Map();
function buildToolStartKey(runId, toolCallId) {
    return `${runId}:${toolCallId}`;
}
function isCronAddAction(args) {
    if (!args || typeof args !== "object") {
        return false;
    }
    const action = args.action;
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(action) === "add";
}
function buildToolCallSummary(toolName, args, meta) {
    const mutation = (0, tool_mutation_js_1.buildToolMutationState)(toolName, args, meta);
    return {
        meta,
        mutatingAction: mutation.mutatingAction,
        actionFingerprint: mutation.actionFingerprint,
    };
}
function buildToolItemId(toolCallId) {
    return `tool:${toolCallId}`;
}
function buildToolItemTitle(toolName, meta) {
    return meta ? `${toolName} ${meta}` : toolName;
}
function isExecToolName(toolName) {
    return toolName === "exec" || toolName === "bash";
}
function isPatchToolName(toolName) {
    return toolName === "apply_patch";
}
function buildCommandItemId(toolCallId) {
    return `command:${toolCallId}`;
}
function buildPatchItemId(toolCallId) {
    return `patch:${toolCallId}`;
}
function buildCommandItemTitle(toolName, meta) {
    return meta ? `command ${meta}` : `${toolName} command`;
}
function buildPatchItemTitle(meta) {
    return meta ? `patch ${meta}` : "apply patch";
}
function emitTrackedItemEvent(ctx, itemData) {
    if (itemData.phase === "start") {
        ctx.state.itemActiveIds.add(itemData.itemId);
        ctx.state.itemStartedCount += 1;
    }
    else if (itemData.phase === "end") {
        ctx.state.itemActiveIds.delete(itemData.itemId);
        ctx.state.itemCompletedCount += 1;
    }
    (0, agent_events_js_1.emitAgentItemEvent)({
        runId: ctx.params.runId,
        ...(ctx.params.sessionKey ? { sessionKey: ctx.params.sessionKey } : {}),
        data: itemData,
    });
    void ctx.params.onAgentEvent?.({
        stream: "item",
        data: itemData,
    });
}
function readToolResultDetailsRecord(result) {
    if (!result || typeof result !== "object") {
        return undefined;
    }
    const details = result.details;
    return details && typeof details === "object" && !Array.isArray(details)
        ? details
        : undefined;
}
function readExecToolDetails(result) {
    const details = readToolResultDetailsRecord(result);
    if (!details || typeof details.status !== "string") {
        return null;
    }
    return details;
}
function readApplyPatchSummary(result) {
    const details = readToolResultDetailsRecord(result);
    const summary = details?.summary && typeof details.summary === "object" && !Array.isArray(details.summary)
        ? details.summary
        : null;
    if (!summary) {
        return null;
    }
    const added = Array.isArray(summary.added)
        ? summary.added.filter((entry) => typeof entry === "string")
        : [];
    const modified = Array.isArray(summary.modified)
        ? summary.modified.filter((entry) => typeof entry === "string")
        : [];
    const deleted = Array.isArray(summary.deleted)
        ? summary.deleted.filter((entry) => typeof entry === "string")
        : [];
    return { added, modified, deleted };
}
function buildPatchSummaryText(summary) {
    const parts = [];
    if (summary.added.length > 0) {
        parts.push(`${summary.added.length} added`);
    }
    if (summary.modified.length > 0) {
        parts.push(`${summary.modified.length} modified`);
    }
    if (summary.deleted.length > 0) {
        parts.push(`${summary.deleted.length} deleted`);
    }
    return parts.length > 0 ? parts.join(", ") : "no file changes recorded";
}
function extendExecMeta(toolName, args, meta) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(toolName);
    if (normalized !== "exec" && normalized !== "bash") {
        return meta;
    }
    if (!args || typeof args !== "object") {
        return meta;
    }
    const record = args;
    const flags = [];
    if (record.pty === true) {
        flags.push("pty");
    }
    if (record.elevated === true) {
        flags.push("elevated");
    }
    if (flags.length === 0) {
        return meta;
    }
    const suffix = flags.join(" · ");
    return meta ? `${meta} · ${suffix}` : suffix;
}
function pushUniqueMediaUrl(urls, seen, value) {
    if (typeof value !== "string") {
        return;
    }
    const normalized = value.trim();
    if (!normalized || seen.has(normalized)) {
        return;
    }
    seen.add(normalized);
    urls.push(normalized);
}
function collectMessagingMediaUrlsFromRecord(record) {
    const urls = [];
    const seen = new Set();
    pushUniqueMediaUrl(urls, seen, record.media);
    pushUniqueMediaUrl(urls, seen, record.mediaUrl);
    pushUniqueMediaUrl(urls, seen, record.path);
    pushUniqueMediaUrl(urls, seen, record.filePath);
    const mediaUrls = record.mediaUrls;
    if (Array.isArray(mediaUrls)) {
        for (const mediaUrl of mediaUrls) {
            pushUniqueMediaUrl(urls, seen, mediaUrl);
        }
    }
    return urls;
}
function collectMessagingMediaUrlsFromToolResult(result) {
    const urls = [];
    const seen = new Set();
    const appendFromRecord = (value) => {
        if (!value || typeof value !== "object") {
            return;
        }
        const extracted = collectMessagingMediaUrlsFromRecord(value);
        for (const url of extracted) {
            if (seen.has(url)) {
                continue;
            }
            seen.add(url);
            urls.push(url);
        }
    };
    appendFromRecord(result);
    if (result && typeof result === "object") {
        appendFromRecord(result.details);
    }
    const outputText = (0, pi_embedded_subscribe_tools_js_1.extractToolResultText)(result);
    if (outputText) {
        try {
            appendFromRecord(JSON.parse(outputText));
        }
        catch {
            // Ignore non-JSON tool output.
        }
    }
    return urls;
}
function queuePendingToolMedia(ctx, mediaReply) {
    const seen = new Set(ctx.state.pendingToolMediaUrls);
    for (const mediaUrl of mediaReply.mediaUrls) {
        if (seen.has(mediaUrl)) {
            continue;
        }
        seen.add(mediaUrl);
        ctx.state.pendingToolMediaUrls.push(mediaUrl);
    }
    if (mediaReply.audioAsVoice) {
        ctx.state.pendingToolAudioAsVoice = true;
    }
}
async function collectEmittedToolOutputMediaUrls(toolName, outputText, result) {
    const { splitMediaFromOutput } = await loadMediaParse();
    const mediaUrls = splitMediaFromOutput(outputText).mediaUrls ?? [];
    if (mediaUrls.length === 0) {
        return [];
    }
    return (0, pi_embedded_subscribe_tools_js_1.filterToolResultMediaUrls)(toolName, mediaUrls, result);
}
const COMPACT_PROVIDER_INVENTORY_TOOLS = new Set(["image_generate", "video_generate"]);
function hasProviderInventoryDetails(result) {
    if (!result || typeof result !== "object") {
        return false;
    }
    const details = readToolResultDetailsRecord(result);
    return Array.isArray(details?.providers);
}
function shouldEmitCompactToolOutput(params) {
    if (!COMPACT_PROVIDER_INVENTORY_TOOLS.has(params.toolName)) {
        return false;
    }
    if (!hasProviderInventoryDetails(params.result)) {
        return false;
    }
    return Boolean(params.outputText?.trim());
}
function readExecApprovalPendingDetails(result) {
    if (!result || typeof result !== "object") {
        return null;
    }
    const outer = result;
    const details = outer.details && typeof outer.details === "object" && !Array.isArray(outer.details)
        ? outer.details
        : outer;
    if (details.status !== "approval-pending") {
        return null;
    }
    const approvalId = (0, string_coerce_js_1.readStringValue)(details.approvalId) ?? "";
    const approvalSlug = (0, string_coerce_js_1.readStringValue)(details.approvalSlug) ?? "";
    const command = typeof details.command === "string" ? details.command : "";
    const host = details.host === "node" ? "node" : details.host === "gateway" ? "gateway" : null;
    if (!approvalId || !approvalSlug || !command || !host) {
        return null;
    }
    return {
        approvalId,
        approvalSlug,
        expiresAtMs: typeof details.expiresAtMs === "number" ? details.expiresAtMs : undefined,
        allowedDecisions: Array.isArray(details.allowedDecisions)
            ? details.allowedDecisions.filter((decision) => decision === "allow-once" || decision === "allow-always" || decision === "deny")
            : undefined,
        host,
        command,
        cwd: (0, string_coerce_js_1.readStringValue)(details.cwd),
        nodeId: (0, string_coerce_js_1.readStringValue)(details.nodeId),
        warningText: (0, string_coerce_js_1.readStringValue)(details.warningText),
    };
}
function readExecApprovalUnavailableDetails(result) {
    if (!result || typeof result !== "object") {
        return null;
    }
    const outer = result;
    const details = outer.details && typeof outer.details === "object" && !Array.isArray(outer.details)
        ? outer.details
        : outer;
    if (details.status !== "approval-unavailable") {
        return null;
    }
    const reason = details.reason === "initiating-platform-disabled" ||
        details.reason === "initiating-platform-unsupported" ||
        details.reason === "no-approval-route"
        ? details.reason
        : null;
    if (!reason) {
        return null;
    }
    return {
        reason,
        warningText: (0, string_coerce_js_1.readStringValue)(details.warningText),
        channel: (0, string_coerce_js_1.readStringValue)(details.channel),
        channelLabel: (0, string_coerce_js_1.readStringValue)(details.channelLabel),
        accountId: (0, string_coerce_js_1.readStringValue)(details.accountId),
        sentApproverDms: details.sentApproverDms === true,
    };
}
async function emitToolResultOutput(params) {
    const { ctx, toolName, rawToolName, meta, isToolError, result, sanitizedResult } = params;
    const hasStructuredMedia = result &&
        typeof result === "object" &&
        result.details &&
        typeof result.details === "object" &&
        !Array.isArray(result.details) &&
        typeof (result.details?.media ?? undefined) ===
            "object" &&
        !Array.isArray(result.details?.media);
    const approvalPending = readExecApprovalPendingDetails(result);
    let emittedToolOutputMediaUrls = [];
    if (!isToolError && approvalPending) {
        if (!ctx.params.onToolResult) {
            return;
        }
        ctx.state.deterministicApprovalPromptPending = true;
        try {
            const { buildExecApprovalPendingReplyPayload } = await loadExecApprovalReply();
            await ctx.params.onToolResult(buildExecApprovalPendingReplyPayload({
                approvalId: approvalPending.approvalId,
                approvalSlug: approvalPending.approvalSlug,
                allowedDecisions: approvalPending.allowedDecisions,
                command: approvalPending.command,
                cwd: approvalPending.cwd,
                host: approvalPending.host,
                nodeId: approvalPending.nodeId,
                expiresAtMs: approvalPending.expiresAtMs,
                warningText: approvalPending.warningText,
            }));
            ctx.state.deterministicApprovalPromptSent = true;
        }
        catch {
            ctx.state.deterministicApprovalPromptSent = false;
        }
        finally {
            ctx.state.deterministicApprovalPromptPending = false;
        }
        return;
    }
    const approvalUnavailable = readExecApprovalUnavailableDetails(result);
    if (!isToolError && approvalUnavailable) {
        if (!ctx.params.onToolResult) {
            return;
        }
        ctx.state.deterministicApprovalPromptPending = true;
        try {
            const { buildExecApprovalUnavailableReplyPayload } = await loadExecApprovalReply();
            await ctx.params.onToolResult?.(buildExecApprovalUnavailableReplyPayload({
                reason: approvalUnavailable.reason,
                warningText: approvalUnavailable.warningText,
                channel: approvalUnavailable.channel,
                channelLabel: approvalUnavailable.channelLabel,
                accountId: approvalUnavailable.accountId,
                sentApproverDms: approvalUnavailable.sentApproverDms,
            }));
            ctx.state.deterministicApprovalPromptSent = true;
        }
        catch {
            ctx.state.deterministicApprovalPromptSent = false;
        }
        finally {
            ctx.state.deterministicApprovalPromptPending = false;
        }
        return;
    }
    const outputText = (0, pi_embedded_subscribe_tools_js_1.extractToolResultText)(sanitizedResult);
    const shouldEmitOutput = ctx.shouldEmitToolOutput() || shouldEmitCompactToolOutput({ toolName, result, outputText });
    if (shouldEmitOutput) {
        if (outputText) {
            ctx.emitToolOutput(rawToolName, meta, outputText, result);
            if (ctx.params.toolResultFormat === "plain") {
                emittedToolOutputMediaUrls = await collectEmittedToolOutputMediaUrls(rawToolName, outputText, result);
            }
        }
        if (!hasStructuredMedia) {
            return;
        }
    }
    if (isToolError) {
        return;
    }
    const mediaReply = (0, pi_embedded_subscribe_tools_js_1.extractToolResultMediaArtifact)(result);
    if (!mediaReply) {
        return;
    }
    const mediaUrls = (0, pi_embedded_subscribe_tools_js_1.filterToolResultMediaUrls)(rawToolName, mediaReply.mediaUrls, result, ctx.builtinToolNames);
    const pendingMediaUrls = mediaReply.audioAsVoice || emittedToolOutputMediaUrls.length === 0
        ? mediaUrls
        : mediaUrls.filter((url) => !emittedToolOutputMediaUrls.includes(url));
    if (pendingMediaUrls.length === 0) {
        return;
    }
    queuePendingToolMedia(ctx, {
        mediaUrls: pendingMediaUrls,
        ...(mediaReply.audioAsVoice ? { audioAsVoice: true } : {}),
    });
}
function handleToolExecutionStart(ctx, evt) {
    const continueAfterBlockReplyFlush = () => {
        const onBlockReplyFlushResult = ctx.params.onBlockReplyFlush?.();
        if ((0, pi_embedded_subscribe_promise_js_1.isPromiseLike)(onBlockReplyFlushResult)) {
            return onBlockReplyFlushResult.then(() => {
                continueToolExecutionStart();
            });
        }
        continueToolExecutionStart();
        return undefined;
    };
    const continueToolExecutionStart = () => {
        const rawToolName = evt.toolName;
        const toolName = (0, tool_policy_js_1.normalizeToolName)(rawToolName);
        const toolCallId = evt.toolCallId;
        const args = evt.args;
        const runId = ctx.params.runId;
        // Track start time and args for after_tool_call hook.
        const startedAt = Date.now();
        toolStartData.set(buildToolStartKey(runId, toolCallId), { startTime: startedAt, args });
        if (toolName === "read") {
            const record = args && typeof args === "object" ? args : {};
            const filePathValue = typeof record.path === "string"
                ? record.path
                : typeof record.file_path === "string"
                    ? record.file_path
                    : "";
            const filePath = filePathValue.trim();
            if (!filePath) {
                const argsPreview = (0, string_coerce_js_1.readStringValue)(args)?.slice(0, 200);
                ctx.log.warn(`read tool called without path: toolCallId=${toolCallId} argsType=${typeof args}${argsPreview ? ` argsPreview=${argsPreview}` : ""}`);
            }
        }
        const meta = extendExecMeta(toolName, args, (0, pi_embedded_utils_js_1.inferToolMetaFromArgs)(toolName, args));
        ctx.state.toolMetaById.set(toolCallId, buildToolCallSummary(toolName, args, meta));
        ctx.log.debug(`embedded run tool start: runId=${ctx.params.runId} tool=${toolName} toolCallId=${toolCallId}`);
        const shouldEmitToolEvents = ctx.shouldEmitToolResult();
        (0, agent_events_js_1.emitAgentEvent)({
            runId: ctx.params.runId,
            stream: "tool",
            data: {
                phase: "start",
                name: toolName,
                toolCallId,
                args: args,
            },
        });
        const itemData = {
            itemId: buildToolItemId(toolCallId),
            phase: "start",
            kind: "tool",
            title: buildToolItemTitle(toolName, meta),
            status: "running",
            name: toolName,
            meta,
            toolCallId,
            startedAt,
        };
        emitTrackedItemEvent(ctx, itemData);
        // Best-effort typing signal; do not block tool summaries on slow emitters.
        void ctx.params.onAgentEvent?.({
            stream: "tool",
            data: { phase: "start", name: toolName, toolCallId },
        });
        if (isExecToolName(toolName)) {
            emitTrackedItemEvent(ctx, {
                itemId: buildCommandItemId(toolCallId),
                phase: "start",
                kind: "command",
                title: buildCommandItemTitle(toolName, meta),
                status: "running",
                name: toolName,
                meta,
                toolCallId,
                startedAt,
            });
        }
        else if (isPatchToolName(toolName)) {
            emitTrackedItemEvent(ctx, {
                itemId: buildPatchItemId(toolCallId),
                phase: "start",
                kind: "patch",
                title: buildPatchItemTitle(meta),
                status: "running",
                name: toolName,
                meta,
                toolCallId,
                startedAt,
            });
        }
        if (ctx.params.onToolResult &&
            shouldEmitToolEvents &&
            !ctx.state.toolSummaryById.has(toolCallId)) {
            ctx.state.toolSummaryById.add(toolCallId);
            ctx.emitToolSummary(toolName, meta);
        }
        // Track messaging tool sends (pending until confirmed in tool_execution_end).
        if ((0, pi_embedded_messaging_js_1.isMessagingTool)(toolName)) {
            const argsRecord = args && typeof args === "object" ? args : {};
            const isMessagingSend = (0, pi_embedded_messaging_js_1.isMessagingToolSendAction)(toolName, argsRecord);
            if (isMessagingSend) {
                const sendTarget = (0, pi_embedded_subscribe_tools_js_1.extractMessagingToolSend)(toolName, argsRecord);
                if (sendTarget) {
                    ctx.state.pendingMessagingTargets.set(toolCallId, sendTarget);
                }
                // Field names vary by tool: Discord/Slack use "content", sessions_send uses "message"
                const text = argsRecord.content ?? argsRecord.message;
                if (text && typeof text === "string") {
                    ctx.state.pendingMessagingTexts.set(toolCallId, text);
                    ctx.log.debug(`Tracking pending messaging text: tool=${toolName} len=${text.length}`);
                }
                // Track media URLs from messaging tool args (pending until tool_execution_end).
                const mediaUrls = collectMessagingMediaUrlsFromRecord(argsRecord);
                if (mediaUrls.length > 0) {
                    ctx.state.pendingMessagingMediaUrls.set(toolCallId, mediaUrls);
                }
            }
        }
    };
    // Flush pending block replies to preserve message boundaries before tool execution.
    const flushBlockReplyBufferResult = ctx.flushBlockReplyBuffer();
    if ((0, pi_embedded_subscribe_promise_js_1.isPromiseLike)(flushBlockReplyBufferResult)) {
        return flushBlockReplyBufferResult.then(() => continueAfterBlockReplyFlush());
    }
    return continueAfterBlockReplyFlush();
}
function handleToolExecutionUpdate(ctx, evt) {
    const toolName = (0, tool_policy_js_1.normalizeToolName)(evt.toolName);
    const toolCallId = evt.toolCallId;
    const partial = evt.partialResult;
    const sanitized = (0, pi_embedded_subscribe_tools_js_1.sanitizeToolResult)(partial);
    (0, agent_events_js_1.emitAgentEvent)({
        runId: ctx.params.runId,
        stream: "tool",
        data: {
            phase: "update",
            name: toolName,
            toolCallId,
            partialResult: sanitized,
        },
    });
    const itemData = {
        itemId: buildToolItemId(toolCallId),
        phase: "update",
        kind: "tool",
        title: buildToolItemTitle(toolName, ctx.state.toolMetaById.get(toolCallId)?.meta),
        status: "running",
        name: toolName,
        meta: ctx.state.toolMetaById.get(toolCallId)?.meta,
        toolCallId,
    };
    emitTrackedItemEvent(ctx, itemData);
    void ctx.params.onAgentEvent?.({
        stream: "tool",
        data: {
            phase: "update",
            name: toolName,
            toolCallId,
        },
    });
    if (isExecToolName(toolName)) {
        const output = (0, pi_embedded_subscribe_tools_js_1.extractToolResultText)(sanitized);
        const commandData = {
            itemId: buildCommandItemId(toolCallId),
            phase: "update",
            kind: "command",
            title: buildCommandItemTitle(toolName, ctx.state.toolMetaById.get(toolCallId)?.meta),
            status: "running",
            name: toolName,
            meta: ctx.state.toolMetaById.get(toolCallId)?.meta,
            toolCallId,
            ...(output ? { progressText: output } : {}),
        };
        emitTrackedItemEvent(ctx, commandData);
        if (output) {
            const outputData = {
                itemId: commandData.itemId,
                phase: "delta",
                title: commandData.title,
                toolCallId,
                name: toolName,
                output,
                status: "running",
            };
            (0, agent_events_js_1.emitAgentCommandOutputEvent)({
                runId: ctx.params.runId,
                ...(ctx.params.sessionKey ? { sessionKey: ctx.params.sessionKey } : {}),
                data: outputData,
            });
            void ctx.params.onAgentEvent?.({
                stream: "command_output",
                data: outputData,
            });
        }
    }
}
async function handleToolExecutionEnd(ctx, evt) {
    const rawToolName = evt.toolName;
    const toolName = (0, tool_policy_js_1.normalizeToolName)(rawToolName);
    const toolCallId = evt.toolCallId;
    const runId = ctx.params.runId;
    const isError = evt.isError;
    const result = evt.result;
    const isToolError = isError || (0, pi_embedded_subscribe_tools_js_1.isToolResultError)(result);
    const sanitizedResult = (0, pi_embedded_subscribe_tools_js_1.sanitizeToolResult)(result);
    const toolStartKey = buildToolStartKey(runId, toolCallId);
    const startData = toolStartData.get(toolStartKey);
    toolStartData.delete(toolStartKey);
    const callSummary = ctx.state.toolMetaById.get(toolCallId);
    const completedMutatingAction = !isToolError && Boolean(callSummary?.mutatingAction);
    const meta = callSummary?.meta;
    ctx.state.toolMetas.push({ toolName, meta });
    ctx.state.toolMetaById.delete(toolCallId);
    ctx.state.toolSummaryById.delete(toolCallId);
    if (isToolError) {
        const errorMessage = (0, pi_embedded_subscribe_tools_js_1.extractToolErrorMessage)(sanitizedResult);
        ctx.state.lastToolError = {
            toolName,
            meta,
            error: errorMessage,
            timedOut: (0, pi_embedded_subscribe_tools_js_1.isToolResultTimedOut)(sanitizedResult) || undefined,
            mutatingAction: callSummary?.mutatingAction,
            actionFingerprint: callSummary?.actionFingerprint,
        };
    }
    else if (ctx.state.lastToolError) {
        // Keep unresolved mutating failures until the same action succeeds.
        if (ctx.state.lastToolError.mutatingAction) {
            if ((0, tool_mutation_js_1.isSameToolMutationAction)(ctx.state.lastToolError, {
                toolName,
                meta,
                actionFingerprint: callSummary?.actionFingerprint,
            })) {
                ctx.state.lastToolError = undefined;
            }
        }
        else {
            ctx.state.lastToolError = undefined;
        }
    }
    if (completedMutatingAction) {
        ctx.state.replayState = (0, replay_state_js_1.mergeEmbeddedRunReplayState)(ctx.state.replayState, {
            replayInvalid: true,
            hadPotentialSideEffects: true,
        });
    }
    // Commit messaging tool text on success, discard on error.
    const pendingText = ctx.state.pendingMessagingTexts.get(toolCallId);
    const pendingTarget = ctx.state.pendingMessagingTargets.get(toolCallId);
    if (pendingText) {
        ctx.state.pendingMessagingTexts.delete(toolCallId);
        if (!isToolError) {
            ctx.state.messagingToolSentTexts.push(pendingText);
            ctx.state.messagingToolSentTextsNormalized.push((0, pi_embedded_helpers_js_1.normalizeTextForComparison)(pendingText));
            ctx.log.debug(`Committed messaging text: tool=${toolName} len=${pendingText.length}`);
            ctx.trimMessagingToolSent();
        }
    }
    if (pendingTarget) {
        ctx.state.pendingMessagingTargets.delete(toolCallId);
        if (!isToolError) {
            ctx.state.messagingToolSentTargets.push(pendingTarget);
            ctx.trimMessagingToolSent();
        }
    }
    const pendingMediaUrls = ctx.state.pendingMessagingMediaUrls.get(toolCallId) ?? [];
    ctx.state.pendingMessagingMediaUrls.delete(toolCallId);
    const startArgs = startData?.args && typeof startData.args === "object"
        ? startData.args
        : {};
    const isMessagingSend = pendingMediaUrls.length > 0 ||
        ((0, pi_embedded_messaging_js_1.isMessagingTool)(toolName) && (0, pi_embedded_messaging_js_1.isMessagingToolSendAction)(toolName, startArgs));
    if (!isToolError && isMessagingSend) {
        const committedMediaUrls = [
            ...pendingMediaUrls,
            ...collectMessagingMediaUrlsFromToolResult(result),
        ];
        if (committedMediaUrls.length > 0) {
            ctx.state.messagingToolSentMediaUrls.push(...committedMediaUrls);
            ctx.trimMessagingToolSent();
        }
    }
    // Track committed reminders only when cron.add completed successfully.
    if (!isToolError && toolName === "cron" && isCronAddAction(startData?.args)) {
        ctx.state.successfulCronAdds += 1;
    }
    (0, agent_events_js_1.emitAgentEvent)({
        runId: ctx.params.runId,
        stream: "tool",
        data: {
            phase: "result",
            name: toolName,
            toolCallId,
            meta,
            isError: isToolError,
            result: sanitizedResult,
        },
    });
    const endedAt = Date.now();
    const itemId = buildToolItemId(toolCallId);
    const itemData = {
        itemId,
        phase: "end",
        kind: "tool",
        title: buildToolItemTitle(toolName, meta),
        status: isToolError ? "failed" : "completed",
        name: toolName,
        meta,
        toolCallId,
        startedAt: startData?.startTime,
        endedAt,
        ...(isToolError && (0, pi_embedded_subscribe_tools_js_1.extractToolErrorMessage)(sanitizedResult)
            ? { error: (0, pi_embedded_subscribe_tools_js_1.extractToolErrorMessage)(sanitizedResult) }
            : {}),
    };
    emitTrackedItemEvent(ctx, itemData);
    void ctx.params.onAgentEvent?.({
        stream: "tool",
        data: {
            phase: "result",
            name: toolName,
            toolCallId,
            meta,
            isError: isToolError,
        },
    });
    if (isExecToolName(toolName)) {
        const execDetails = readExecToolDetails(result);
        const commandItemId = buildCommandItemId(toolCallId);
        if (execDetails?.status === "approval-pending" ||
            execDetails?.status === "approval-unavailable") {
            const approvalStatus = execDetails.status === "approval-pending" ? "pending" : "unavailable";
            const approvalData = {
                phase: "requested",
                kind: "exec",
                status: approvalStatus,
                title: approvalStatus === "pending"
                    ? "Command approval requested"
                    : "Command approval unavailable",
                itemId: commandItemId,
                toolCallId,
                ...(execDetails.status === "approval-pending"
                    ? {
                        approvalId: execDetails.approvalId,
                        approvalSlug: execDetails.approvalSlug,
                    }
                    : {}),
                command: execDetails.command,
                host: execDetails.host,
                ...(execDetails.status === "approval-unavailable" ? { reason: execDetails.reason } : {}),
                message: execDetails.warningText,
            };
            (0, agent_events_js_1.emitAgentApprovalEvent)({
                runId: ctx.params.runId,
                ...(ctx.params.sessionKey ? { sessionKey: ctx.params.sessionKey } : {}),
                data: approvalData,
            });
            void ctx.params.onAgentEvent?.({
                stream: "approval",
                data: approvalData,
            });
            emitTrackedItemEvent(ctx, {
                itemId: commandItemId,
                phase: "end",
                kind: "command",
                title: buildCommandItemTitle(toolName, meta),
                status: "blocked",
                name: toolName,
                meta,
                toolCallId,
                startedAt: startData?.startTime,
                endedAt,
                ...(execDetails.status === "approval-pending"
                    ? {
                        approvalId: execDetails.approvalId,
                        approvalSlug: execDetails.approvalSlug,
                        summary: "Awaiting approval before command can run.",
                    }
                    : {
                        summary: "Command is blocked because no interactive approval route is available.",
                    }),
            });
        }
        else {
            const output = execDetails && "aggregated" in execDetails
                ? execDetails.aggregated
                : (0, pi_embedded_subscribe_tools_js_1.extractToolResultText)(sanitizedResult);
            const commandStatus = execDetails?.status === "failed" || isToolError ? "failed" : "completed";
            emitTrackedItemEvent(ctx, {
                itemId: commandItemId,
                phase: "end",
                kind: "command",
                title: buildCommandItemTitle(toolName, meta),
                status: commandStatus,
                name: toolName,
                meta,
                toolCallId,
                startedAt: startData?.startTime,
                endedAt,
                ...(output ? { summary: output } : {}),
                ...(isToolError && (0, pi_embedded_subscribe_tools_js_1.extractToolErrorMessage)(sanitizedResult)
                    ? { error: (0, pi_embedded_subscribe_tools_js_1.extractToolErrorMessage)(sanitizedResult) }
                    : {}),
            });
            const outputData = {
                itemId: commandItemId,
                phase: "end",
                title: buildCommandItemTitle(toolName, meta),
                toolCallId,
                name: toolName,
                ...(output ? { output } : {}),
                status: commandStatus,
                ...(execDetails && "exitCode" in execDetails ? { exitCode: execDetails.exitCode } : {}),
                ...(execDetails && "durationMs" in execDetails
                    ? { durationMs: execDetails.durationMs }
                    : {}),
                ...(execDetails && "cwd" in execDetails && typeof execDetails.cwd === "string"
                    ? { cwd: execDetails.cwd }
                    : {}),
            };
            (0, agent_events_js_1.emitAgentCommandOutputEvent)({
                runId: ctx.params.runId,
                ...(ctx.params.sessionKey ? { sessionKey: ctx.params.sessionKey } : {}),
                data: outputData,
            });
            void ctx.params.onAgentEvent?.({
                stream: "command_output",
                data: outputData,
            });
            if (typeof output === "string") {
                const parsedApprovalResult = (0, exec_approval_result_js_1.parseExecApprovalResultText)(output);
                if (parsedApprovalResult.kind === "denied") {
                    const approvalData = {
                        phase: "resolved",
                        kind: "exec",
                        status: (0, string_coerce_js_1.normalizeOptionalLowercaseString)(parsedApprovalResult.metadata)?.includes("approval-request-failed")
                            ? "failed"
                            : "denied",
                        title: "Command approval resolved",
                        itemId: commandItemId,
                        toolCallId,
                        message: parsedApprovalResult.body || parsedApprovalResult.raw,
                    };
                    (0, agent_events_js_1.emitAgentApprovalEvent)({
                        runId: ctx.params.runId,
                        ...(ctx.params.sessionKey ? { sessionKey: ctx.params.sessionKey } : {}),
                        data: approvalData,
                    });
                    void ctx.params.onAgentEvent?.({
                        stream: "approval",
                        data: approvalData,
                    });
                }
            }
        }
    }
    if (isPatchToolName(toolName)) {
        const patchSummary = readApplyPatchSummary(result);
        const patchItemId = buildPatchItemId(toolCallId);
        const summaryText = patchSummary ? buildPatchSummaryText(patchSummary) : undefined;
        emitTrackedItemEvent(ctx, {
            itemId: patchItemId,
            phase: "end",
            kind: "patch",
            title: buildPatchItemTitle(meta),
            status: isToolError ? "failed" : "completed",
            name: toolName,
            meta,
            toolCallId,
            startedAt: startData?.startTime,
            endedAt,
            ...(summaryText ? { summary: summaryText } : {}),
            ...(isToolError && (0, pi_embedded_subscribe_tools_js_1.extractToolErrorMessage)(sanitizedResult)
                ? { error: (0, pi_embedded_subscribe_tools_js_1.extractToolErrorMessage)(sanitizedResult) }
                : {}),
        });
        if (patchSummary) {
            const patchData = {
                itemId: patchItemId,
                phase: "end",
                title: buildPatchItemTitle(meta),
                toolCallId,
                name: toolName,
                added: patchSummary.added,
                modified: patchSummary.modified,
                deleted: patchSummary.deleted,
                summary: summaryText ?? buildPatchSummaryText(patchSummary),
            };
            (0, agent_events_js_1.emitAgentPatchSummaryEvent)({
                runId: ctx.params.runId,
                ...(ctx.params.sessionKey ? { sessionKey: ctx.params.sessionKey } : {}),
                data: patchData,
            });
            void ctx.params.onAgentEvent?.({
                stream: "patch",
                data: patchData,
            });
        }
    }
    ctx.log.debug(`embedded run tool end: runId=${ctx.params.runId} tool=${toolName} toolCallId=${toolCallId}`);
    await emitToolResultOutput({
        ctx,
        toolName,
        rawToolName,
        meta,
        isToolError,
        result,
        sanitizedResult,
    });
    // Run after_tool_call plugin hook (fire-and-forget)
    const hookRunnerAfter = ctx.hookRunner ?? (await loadHookRunnerGlobal()).getGlobalHookRunner();
    if (hookRunnerAfter?.hasHooks("after_tool_call")) {
        const { consumeAdjustedParamsForToolCall } = await loadBeforeToolCall();
        const adjustedArgs = consumeAdjustedParamsForToolCall(toolCallId, runId);
        const afterToolCallArgs = adjustedArgs && typeof adjustedArgs === "object"
            ? adjustedArgs
            : startArgs;
        const durationMs = startData?.startTime != null ? Date.now() - startData.startTime : undefined;
        const hookEvent = {
            toolName,
            params: afterToolCallArgs,
            runId,
            toolCallId,
            result: sanitizedResult,
            error: isToolError ? (0, pi_embedded_subscribe_tools_js_1.extractToolErrorMessage)(sanitizedResult) : undefined,
            durationMs,
        };
        void hookRunnerAfter
            .runAfterToolCall(hookEvent, {
            toolName,
            agentId: ctx.params.agentId,
            sessionKey: ctx.params.sessionKey,
            sessionId: ctx.params.sessionId,
            runId,
            toolCallId,
        })
            .catch((err) => {
            ctx.log.warn(`after_tool_call hook failed: tool=${toolName} error=${String(err)}`);
        });
    }
}
