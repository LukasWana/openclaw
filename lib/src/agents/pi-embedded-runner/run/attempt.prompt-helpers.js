"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePromptBuildHookResult = resolvePromptBuildHookResult;
exports.resolvePromptModeForSession = resolvePromptModeForSession;
exports.shouldInjectHeartbeatPrompt = shouldInjectHeartbeatPrompt;
exports.shouldWarnOnOrphanedUserRepair = shouldWarnOnOrphanedUserRepair;
exports.mergeOrphanedTrailingUserPrompt = mergeOrphanedTrailingUserPrompt;
exports.resolveAttemptFsWorkspaceOnly = resolveAttemptFsWorkspaceOnly;
exports.prependSystemPromptAddition = prependSystemPromptAddition;
exports.resolveAttemptPrependSystemContext = resolveAttemptPrependSystemContext;
exports.buildAfterTurnRuntimeContext = buildAfterTurnRuntimeContext;
exports.buildAfterTurnRuntimeContextFromUsage = buildAfterTurnRuntimeContextFromUsage;
const session_key_js_1 = require("../../../routing/session-key.js");
const join_segments_js_1 = require("../../../shared/text/join-segments.js");
const heartbeat_system_prompt_js_1 = require("../../heartbeat-system-prompt.js");
const music_generation_task_status_js_1 = require("../../music-generation-task-status.js");
const system_prompt_cache_boundary_js_1 = require("../../system-prompt-cache-boundary.js");
const tool_fs_policy_js_1 = require("../../tool-fs-policy.js");
const usage_js_1 = require("../../usage.js");
const video_generation_task_status_js_1 = require("../../video-generation-task-status.js");
const compaction_runtime_context_js_1 = require("../compaction-runtime-context.js");
const logger_js_1 = require("../logger.js");
const trigger_policy_js_1 = require("./trigger-policy.js");
async function resolvePromptBuildHookResult(params) {
    const promptBuildResult = params.hookRunner?.hasHooks("before_prompt_build")
        ? await params.hookRunner
            .runBeforePromptBuild({
            prompt: params.prompt,
            messages: params.messages,
        }, params.hookCtx)
            .catch((hookErr) => {
            logger_js_1.log.warn(`before_prompt_build hook failed: ${String(hookErr)}`);
            return undefined;
        })
        : undefined;
    const legacyResult = params.legacyBeforeAgentStartResult ??
        (params.hookRunner?.hasHooks("before_agent_start")
            ? await params.hookRunner
                .runBeforeAgentStart({
                prompt: params.prompt,
                messages: params.messages,
            }, params.hookCtx)
                .catch((hookErr) => {
                logger_js_1.log.warn(`before_agent_start hook (legacy prompt build path) failed: ${String(hookErr)}`);
                return undefined;
            })
            : undefined);
    return {
        systemPrompt: promptBuildResult?.systemPrompt ?? legacyResult?.systemPrompt,
        prependContext: (0, join_segments_js_1.joinPresentTextSegments)([
            promptBuildResult?.prependContext,
            legacyResult?.prependContext,
        ]),
        prependSystemContext: (0, join_segments_js_1.joinPresentTextSegments)([
            promptBuildResult?.prependSystemContext,
            legacyResult?.prependSystemContext,
        ]),
        appendSystemContext: (0, join_segments_js_1.joinPresentTextSegments)([
            promptBuildResult?.appendSystemContext,
            legacyResult?.appendSystemContext,
        ]),
    };
}
function resolvePromptModeForSession(sessionKey) {
    if (!sessionKey) {
        return "full";
    }
    return (0, session_key_js_1.isSubagentSessionKey)(sessionKey) || (0, session_key_js_1.isCronSessionKey)(sessionKey) ? "minimal" : "full";
}
function shouldInjectHeartbeatPrompt(params) {
    return (params.isDefaultAgent &&
        (0, trigger_policy_js_1.shouldInjectHeartbeatPromptForTrigger)(params.trigger) &&
        Boolean((0, heartbeat_system_prompt_js_1.resolveHeartbeatPromptForSystemPrompt)({
            config: params.config,
            agentId: params.agentId,
            defaultAgentId: params.defaultAgentId,
        })));
}
function shouldWarnOnOrphanedUserRepair(trigger) {
    return trigger === "user" || trigger === "manual";
}
function extractUserMessagePlainText(content) {
    if (typeof content === "string") {
        const trimmed = content.trim();
        return trimmed || undefined;
    }
    if (!Array.isArray(content)) {
        return undefined;
    }
    const text = content
        .flatMap((part) => part && typeof part === "object" && "type" in part && part.type === "text"
        ? [typeof part.text === "string" ? part.text : ""]
        : [])
        .join("\n")
        .trim();
    return text || undefined;
}
function mergeOrphanedTrailingUserPrompt(params) {
    if (!shouldWarnOnOrphanedUserRepair(params.trigger)) {
        return { prompt: params.prompt, merged: false };
    }
    const orphanText = extractUserMessagePlainText(params.leafMessage.content);
    if (!orphanText || orphanText.length < 4 || params.prompt.includes(orphanText)) {
        return { prompt: params.prompt, merged: false };
    }
    return {
        prompt: [
            "[Queued user message that arrived while the previous turn was still active]",
            orphanText,
            "",
            params.prompt,
        ].join("\n"),
        merged: true,
    };
}
function resolveAttemptFsWorkspaceOnly(params) {
    return (0, tool_fs_policy_js_1.resolveEffectiveToolFsWorkspaceOnly)({
        cfg: params.config,
        agentId: params.sessionAgentId,
    });
}
function prependSystemPromptAddition(params) {
    return (0, system_prompt_cache_boundary_js_1.prependSystemPromptAdditionAfterCacheBoundary)(params);
}
function resolveAttemptPrependSystemContext(params) {
    const activeMediaTaskPromptContexts = params.trigger === "user" || params.trigger === "manual"
        ? [
            (0, video_generation_task_status_js_1.buildActiveVideoGenerationTaskPromptContextForSession)(params.sessionKey),
            (0, music_generation_task_status_js_1.buildActiveMusicGenerationTaskPromptContextForSession)(params.sessionKey),
        ]
        : [];
    return (0, join_segments_js_1.joinPresentTextSegments)([
        ...activeMediaTaskPromptContexts,
        params.hookPrependSystemContext,
    ]);
}
/** Build runtime context passed into context-engine afterTurn hooks. */
function buildAfterTurnRuntimeContext(params) {
    return {
        ...(0, compaction_runtime_context_js_1.buildEmbeddedCompactionRuntimeContext)({
            sessionKey: params.attempt.sessionKey,
            messageChannel: params.attempt.messageChannel,
            messageProvider: params.attempt.messageProvider,
            agentAccountId: params.attempt.agentAccountId,
            currentChannelId: params.attempt.currentChannelId,
            currentThreadTs: params.attempt.currentThreadTs,
            currentMessageId: params.attempt.currentMessageId,
            authProfileId: params.attempt.authProfileId,
            workspaceDir: params.workspaceDir,
            agentDir: params.agentDir,
            config: params.attempt.config,
            skillsSnapshot: params.attempt.skillsSnapshot,
            senderIsOwner: params.attempt.senderIsOwner,
            senderId: params.attempt.senderId,
            provider: params.attempt.provider,
            modelId: params.attempt.modelId,
            thinkLevel: params.attempt.thinkLevel,
            reasoningLevel: params.attempt.reasoningLevel,
            bashElevated: params.attempt.bashElevated,
            extraSystemPrompt: params.attempt.extraSystemPrompt,
            ownerNumbers: params.attempt.ownerNumbers,
        }),
        ...(typeof params.tokenBudget === "number" &&
            Number.isFinite(params.tokenBudget) &&
            params.tokenBudget > 0
            ? { tokenBudget: Math.floor(params.tokenBudget) }
            : {}),
        ...(typeof params.currentTokenCount === "number" &&
            Number.isFinite(params.currentTokenCount) &&
            params.currentTokenCount > 0
            ? { currentTokenCount: Math.floor(params.currentTokenCount) }
            : {}),
        ...(params.promptCache ? { promptCache: params.promptCache } : {}),
    };
}
function buildAfterTurnRuntimeContextFromUsage(params) {
    return buildAfterTurnRuntimeContext({
        ...params,
        currentTokenCount: (0, usage_js_1.derivePromptTokens)(params.lastCallUsage),
    });
}
