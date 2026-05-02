"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createMediaGenerationTaskRun = createMediaGenerationTaskRun;
exports.recordMediaGenerationTaskProgress = recordMediaGenerationTaskProgress;
exports.completeMediaGenerationTaskRun = completeMediaGenerationTaskRun;
exports.failMediaGenerationTaskRun = failMediaGenerationTaskRun;
exports.wakeMediaGenerationTaskCompletion = wakeMediaGenerationTaskCompletion;
exports.createMediaGenerationTaskLifecycle = createMediaGenerationTaskLifecycle;
const node_crypto_1 = __importDefault(require("node:crypto"));
const reply_directives_js_1 = require("../../auto-reply/reply/reply-directives.js");
const tokens_js_1 = require("../../auto-reply/tokens.js");
const errors_js_1 = require("../../infra/errors.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const session_key_utils_js_1 = require("../../sessions/session-key-utils.js");
const task_executor_js_1 = require("../../tasks/task-executor.js");
const task_registry_delivery_runtime_js_1 = require("../../tasks/task-registry-delivery-runtime.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const internal_events_js_1 = require("../internal-events.js");
const subagent_announce_delivery_js_1 = require("../subagent-announce-delivery.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("agents/tools/media-generate-background-shared");
function createMediaGenerationTaskRun(params) {
    const sessionKey = params.sessionKey?.trim();
    if (!sessionKey) {
        return null;
    }
    const runId = `tool:${params.toolName}:${node_crypto_1.default.randomUUID()}`;
    try {
        const task = (0, task_executor_js_1.createRunningTaskRun)({
            runtime: "cli",
            taskKind: params.taskKind,
            sourceId: params.providerId ? `${params.toolName}:${params.providerId}` : params.toolName,
            requesterSessionKey: sessionKey,
            ownerKey: sessionKey,
            scopeKind: "session",
            requesterOrigin: params.requesterOrigin,
            childSessionKey: sessionKey,
            runId,
            label: params.label,
            task: params.prompt,
            deliveryStatus: "not_applicable",
            notifyPolicy: "silent",
            startedAt: Date.now(),
            lastEventAt: Date.now(),
            progressSummary: params.queuedProgressSummary,
        });
        return {
            taskId: task.taskId,
            runId,
            requesterSessionKey: sessionKey,
            requesterOrigin: params.requesterOrigin,
            taskLabel: params.prompt,
        };
    }
    catch (error) {
        log.warn("Failed to create media generation task ledger record", {
            sessionKey,
            toolName: params.toolName,
            providerId: params.providerId,
            error,
        });
        return null;
    }
}
function recordMediaGenerationTaskProgress(params) {
    if (!params.handle) {
        return;
    }
    (0, task_executor_js_1.recordTaskRunProgressByRunId)({
        runId: params.handle.runId,
        runtime: "cli",
        sessionKey: params.handle.requesterSessionKey,
        lastEventAt: Date.now(),
        progressSummary: params.progressSummary,
        eventSummary: params.eventSummary,
    });
}
function completeMediaGenerationTaskRun(params) {
    if (!params.handle) {
        return;
    }
    const endedAt = Date.now();
    const target = params.count === 1 ? params.paths[0] : `${params.count} files`;
    (0, task_executor_js_1.completeTaskRunByRunId)({
        runId: params.handle.runId,
        runtime: "cli",
        sessionKey: params.handle.requesterSessionKey,
        endedAt,
        lastEventAt: endedAt,
        progressSummary: `Generated ${params.count} ${params.generatedLabel}${params.count === 1 ? "" : "s"}`,
        terminalSummary: `Generated ${params.count} ${params.generatedLabel}${params.count === 1 ? "" : "s"} with ${params.provider}/${params.model}${target ? ` -> ${target}` : ""}.`,
    });
}
function failMediaGenerationTaskRun(params) {
    if (!params.handle) {
        return;
    }
    const endedAt = Date.now();
    const errorText = (0, errors_js_1.formatErrorMessage)(params.error);
    (0, task_executor_js_1.failTaskRunByRunId)({
        runId: params.handle.runId,
        runtime: "cli",
        sessionKey: params.handle.requesterSessionKey,
        endedAt,
        lastEventAt: endedAt,
        error: errorText,
        progressSummary: params.progressSummary,
        terminalSummary: errorText,
    });
}
function buildMediaGenerationReplyInstruction(params) {
    if (params.status === "ok") {
        return [
            `A completed ${params.completionLabel} generation task is ready for user delivery.`,
            `Prefer the message tool for delivery: use action="send" to the current/original chat, put your user-facing caption in message, attach each generated file with path/filePath using the exact path from the result, then reply ONLY: ${tokens_js_1.SILENT_REPLY_TOKEN}.`,
            `If you cannot use the message tool, reply in your normal assistant voice and include the exact MEDIA: lines from the result so OpenClaw attaches the finished ${params.completionLabel}.`,
            "Keep internal task/session details private and do not copy the internal event text verbatim.",
        ].join(" ");
    }
    return [
        `${params.completionLabel[0]?.toUpperCase() ?? "T"}${params.completionLabel.slice(1)} generation task failed.`,
        "Reply in your normal assistant voice with the failure summary now.",
        "Keep internal task/session details private and do not copy the internal event text verbatim.",
    ].join(" ");
}
function isAsyncMediaDirectSendEnabled(config) {
    return config?.tools?.media?.asyncCompletion?.directSend === true;
}
async function maybeDeliverMediaGenerationResultDirectly(params) {
    const origin = params.handle.requesterOrigin;
    const channel = origin?.channel?.trim();
    const to = origin?.to?.trim();
    if (!channel || !to) {
        return false;
    }
    const parsed = (0, reply_directives_js_1.parseReplyDirectives)(params.result);
    const content = parsed.text.trim();
    const mediaUrls = parsed.mediaUrls?.filter((entry) => entry.trim().length > 0);
    const requesterAgentId = (0, session_key_utils_js_1.parseAgentSessionKey)(params.handle.requesterSessionKey)?.agentId;
    await (0, task_registry_delivery_runtime_js_1.sendMessage)({
        channel,
        to,
        accountId: origin?.accountId,
        threadId: origin?.threadId,
        content: content ||
            (params.status === "ok"
                ? `Finished ${params.handle.taskLabel}.`
                : "Background media generation failed."),
        ...(mediaUrls?.length ? { mediaUrls } : {}),
        agentId: requesterAgentId,
        idempotencyKey: params.idempotencyKey,
        mirror: {
            sessionKey: params.handle.requesterSessionKey,
            agentId: requesterAgentId,
            idempotencyKey: params.idempotencyKey,
        },
    });
    return true;
}
async function wakeMediaGenerationTaskCompletion(params) {
    if (!params.handle) {
        return;
    }
    const announceId = `${params.toolName}:${params.handle.taskId}:${params.status}`;
    if (isAsyncMediaDirectSendEnabled(params.config)) {
        try {
            const deliveredDirect = await maybeDeliverMediaGenerationResultDirectly({
                handle: params.handle,
                status: params.status,
                result: params.result,
                idempotencyKey: announceId,
            });
            if (deliveredDirect) {
                return;
            }
        }
        catch (error) {
            log.warn("Media generation direct completion delivery failed; falling back to announce", {
                taskId: params.handle.taskId,
                runId: params.handle.runId,
                toolName: params.toolName,
                error,
            });
        }
    }
    const internalEvents = [
        {
            type: "task_completion",
            source: params.eventSource,
            childSessionKey: `${params.toolName}:${params.handle.taskId}`,
            childSessionId: params.handle.taskId,
            announceType: params.announceType,
            taskLabel: params.handle.taskLabel,
            status: params.status,
            statusLabel: params.statusLabel,
            result: params.result,
            ...(params.mediaUrls?.length ? { mediaUrls: params.mediaUrls } : {}),
            ...(params.statsLine?.trim() ? { statsLine: params.statsLine } : {}),
            replyInstruction: buildMediaGenerationReplyInstruction({
                status: params.status,
                completionLabel: params.completionLabel,
            }),
        },
    ];
    const triggerMessage = (0, internal_events_js_1.formatAgentInternalEventsForPrompt)(internalEvents) ||
        `A ${params.completionLabel} generation task finished. Process the completion update now.`;
    const delivery = await (0, subagent_announce_delivery_js_1.deliverSubagentAnnouncement)({
        requesterSessionKey: params.handle.requesterSessionKey,
        targetRequesterSessionKey: params.handle.requesterSessionKey,
        announceId,
        triggerMessage,
        steerMessage: triggerMessage,
        internalEvents,
        summaryLine: params.handle.taskLabel,
        requesterSessionOrigin: params.handle.requesterOrigin,
        requesterOrigin: params.handle.requesterOrigin,
        completionDirectOrigin: params.handle.requesterOrigin,
        directOrigin: params.handle.requesterOrigin,
        sourceSessionKey: `${params.toolName}:${params.handle.taskId}`,
        sourceChannel: message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
        sourceTool: params.toolName,
        requesterIsSubagent: false,
        expectsCompletionMessage: true,
        bestEffortDeliver: true,
        directIdempotencyKey: announceId,
    });
    if (!delivery.delivered && delivery.error) {
        log.warn("Media generation completion wake failed", {
            taskId: params.handle.taskId,
            runId: params.handle.runId,
            toolName: params.toolName,
            error: delivery.error,
        });
    }
}
function createMediaGenerationTaskLifecycle(params) {
    return {
        createTaskRun(runParams) {
            return createMediaGenerationTaskRun({
                ...runParams,
                toolName: params.toolName,
                taskKind: params.taskKind,
                label: params.label,
                queuedProgressSummary: params.queuedProgressSummary,
            });
        },
        recordTaskProgress(progressParams) {
            recordMediaGenerationTaskProgress(progressParams);
        },
        completeTaskRun(completionParams) {
            completeMediaGenerationTaskRun({
                ...completionParams,
                generatedLabel: params.generatedLabel,
            });
        },
        failTaskRun(failureParams) {
            failMediaGenerationTaskRun({
                ...failureParams,
                progressSummary: params.failureProgressSummary,
            });
        },
        async wakeTaskCompletion(completionParams) {
            await wakeMediaGenerationTaskCompletion({
                ...completionParams,
                eventSource: params.eventSource,
                announceType: params.announceType,
                toolName: params.toolName,
                completionLabel: params.completionLabel,
            });
        },
    };
}
