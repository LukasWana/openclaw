"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTranscriptUpdateBroadcastHandler = createTranscriptUpdateBroadcastHandler;
exports.createLifecycleEventBroadcastHandler = createLifecycleEventBroadcastHandler;
const session_transcript_key_js_1 = require("./session-transcript-key.js");
const session_utils_js_1 = require("./session-utils.js");
function buildGatewaySessionSnapshot(params) {
    const { sessionRow } = params;
    if (!sessionRow) {
        return {};
    }
    return {
        ...(params.includeSession ? { session: sessionRow } : {}),
        updatedAt: sessionRow.updatedAt ?? undefined,
        sessionId: sessionRow.sessionId,
        kind: sessionRow.kind,
        channel: sessionRow.channel,
        subject: sessionRow.subject,
        groupChannel: sessionRow.groupChannel,
        space: sessionRow.space,
        chatType: sessionRow.chatType,
        origin: sessionRow.origin,
        spawnedBy: sessionRow.spawnedBy,
        spawnedWorkspaceDir: sessionRow.spawnedWorkspaceDir,
        forkedFromParent: sessionRow.forkedFromParent,
        spawnDepth: sessionRow.spawnDepth,
        subagentRole: sessionRow.subagentRole,
        subagentControlScope: sessionRow.subagentControlScope,
        label: params.label ?? sessionRow.label,
        displayName: params.displayName ?? sessionRow.displayName,
        deliveryContext: sessionRow.deliveryContext,
        parentSessionKey: params.parentSessionKey ?? sessionRow.parentSessionKey,
        childSessions: sessionRow.childSessions,
        thinkingLevel: sessionRow.thinkingLevel,
        fastMode: sessionRow.fastMode,
        verboseLevel: sessionRow.verboseLevel,
        reasoningLevel: sessionRow.reasoningLevel,
        elevatedLevel: sessionRow.elevatedLevel,
        sendPolicy: sessionRow.sendPolicy,
        systemSent: sessionRow.systemSent,
        abortedLastRun: sessionRow.abortedLastRun,
        inputTokens: sessionRow.inputTokens,
        outputTokens: sessionRow.outputTokens,
        lastChannel: sessionRow.lastChannel,
        lastTo: sessionRow.lastTo,
        lastAccountId: sessionRow.lastAccountId,
        lastThreadId: sessionRow.lastThreadId,
        totalTokens: sessionRow.totalTokens,
        totalTokensFresh: sessionRow.totalTokensFresh,
        contextTokens: sessionRow.contextTokens,
        estimatedCostUsd: sessionRow.estimatedCostUsd,
        responseUsage: sessionRow.responseUsage,
        modelProvider: sessionRow.modelProvider,
        model: sessionRow.model,
        status: sessionRow.status,
        startedAt: sessionRow.startedAt,
        endedAt: sessionRow.endedAt,
        runtimeMs: sessionRow.runtimeMs,
        compactionCheckpointCount: sessionRow.compactionCheckpointCount,
        latestCompactionCheckpoint: sessionRow.latestCompactionCheckpoint,
    };
}
function createTranscriptUpdateBroadcastHandler(params) {
    return (update) => {
        const sessionKey = update.sessionKey ?? (0, session_transcript_key_js_1.resolveSessionKeyForTranscriptFile)(update.sessionFile);
        if (!sessionKey || update.message === undefined) {
            return;
        }
        const connIds = new Set();
        for (const connId of params.sessionEventSubscribers.getAll()) {
            connIds.add(connId);
        }
        for (const connId of params.sessionMessageSubscribers.get(sessionKey)) {
            connIds.add(connId);
        }
        if (connIds.size === 0) {
            return;
        }
        const { entry, storePath } = (0, session_utils_js_1.loadSessionEntry)(sessionKey);
        const messageSeq = entry?.sessionId
            ? (0, session_utils_js_1.readSessionMessages)(entry.sessionId, storePath, entry.sessionFile).length
            : undefined;
        const sessionSnapshot = buildGatewaySessionSnapshot({
            sessionRow: (0, session_utils_js_1.loadGatewaySessionRow)(sessionKey),
            includeSession: true,
        });
        const message = (0, session_utils_js_1.attachOpenClawTranscriptMeta)(update.message, {
            ...(typeof update.messageId === "string" ? { id: update.messageId } : {}),
            ...(typeof messageSeq === "number" ? { seq: messageSeq } : {}),
        });
        params.broadcastToConnIds("session.message", {
            sessionKey,
            message,
            ...(typeof update.messageId === "string" ? { messageId: update.messageId } : {}),
            ...(typeof messageSeq === "number" ? { messageSeq } : {}),
            ...sessionSnapshot,
        }, connIds, { dropIfSlow: true });
        const sessionEventConnIds = params.sessionEventSubscribers.getAll();
        if (sessionEventConnIds.size === 0) {
            return;
        }
        params.broadcastToConnIds("sessions.changed", {
            sessionKey,
            phase: "message",
            ts: Date.now(),
            ...(typeof update.messageId === "string" ? { messageId: update.messageId } : {}),
            ...(typeof messageSeq === "number" ? { messageSeq } : {}),
            ...sessionSnapshot,
        }, sessionEventConnIds, { dropIfSlow: true });
    };
}
function createLifecycleEventBroadcastHandler(params) {
    return (event) => {
        const connIds = params.sessionEventSubscribers.getAll();
        if (connIds.size === 0) {
            return;
        }
        params.broadcastToConnIds("sessions.changed", {
            sessionKey: event.sessionKey,
            reason: event.reason,
            parentSessionKey: event.parentSessionKey,
            label: event.label,
            displayName: event.displayName,
            ts: Date.now(),
            ...buildGatewaySessionSnapshot({
                sessionRow: (0, session_utils_js_1.loadGatewaySessionRow)(event.sessionKey),
                label: event.label,
                displayName: event.displayName,
                parentSessionKey: event.parentSessionKey,
            }),
        }, connIds, { dropIfSlow: true });
    };
}
