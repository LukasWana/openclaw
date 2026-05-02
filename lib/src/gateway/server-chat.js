"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createChatRunRegistry = createChatRunRegistry;
exports.createChatRunState = createChatRunState;
exports.createSessionEventSubscriberRegistry = createSessionEventSubscriberRegistry;
exports.createSessionMessageSubscriberRegistry = createSessionMessageSubscriberRegistry;
exports.createToolEventRecipientRegistry = createToolEventRecipientRegistry;
exports.createAgentEventHandler = createAgentEventHandler;
const heartbeat_js_1 = require("../auto-reply/heartbeat.js");
const thinking_js_1 = require("../auto-reply/thinking.js");
const tokens_js_1 = require("../auto-reply/tokens.js");
const config_js_1 = require("../config/config.js");
const agent_events_js_1 = require("../infra/agent-events.js");
const errors_js_1 = require("../infra/errors.js");
const heartbeat_visibility_js_1 = require("../infra/heartbeat-visibility.js");
const directive_tags_js_1 = require("../utils/directive-tags.js");
const control_reply_text_js_1 = require("./control-reply-text.js");
const server_chat_load_gateway_session_row_runtime_js_1 = require("./server-chat.load-gateway-session-row.runtime.js");
const server_chat_persist_session_lifecycle_runtime_js_1 = require("./server-chat.persist-session-lifecycle.runtime.js");
const session_lifecycle_state_js_1 = require("./session-lifecycle-state.js");
const session_utils_js_1 = require("./session-utils.js");
const ws_log_js_1 = require("./ws-log.js");
function resolveHeartbeatAckMaxChars() {
    try {
        const cfg = (0, config_js_1.loadConfig)();
        return Math.max(0, cfg.agents?.defaults?.heartbeat?.ackMaxChars ?? heartbeat_js_1.DEFAULT_HEARTBEAT_ACK_MAX_CHARS);
    }
    catch {
        return heartbeat_js_1.DEFAULT_HEARTBEAT_ACK_MAX_CHARS;
    }
}
function resolveHeartbeatContext(runId, sourceRunId) {
    const primary = (0, agent_events_js_1.getAgentRunContext)(runId);
    if (primary?.isHeartbeat) {
        return primary;
    }
    if (sourceRunId && sourceRunId !== runId) {
        const source = (0, agent_events_js_1.getAgentRunContext)(sourceRunId);
        if (source?.isHeartbeat) {
            return source;
        }
    }
    return primary;
}
/**
 * Check if heartbeat ACK/noise should be hidden from interactive chat surfaces.
 */
function shouldHideHeartbeatChatOutput(runId, sourceRunId) {
    const runContext = resolveHeartbeatContext(runId, sourceRunId);
    if (!runContext?.isHeartbeat) {
        return false;
    }
    try {
        const cfg = (0, config_js_1.loadConfig)();
        const visibility = (0, heartbeat_visibility_js_1.resolveHeartbeatVisibility)({ cfg, channel: "webchat" });
        return !visibility.showOk;
    }
    catch {
        // Default to suppressing if we can't load config
        return true;
    }
}
function normalizeHeartbeatChatFinalText(params) {
    if (!shouldHideHeartbeatChatOutput(params.runId, params.sourceRunId)) {
        return { suppress: false, text: params.text };
    }
    const stripped = (0, heartbeat_js_1.stripHeartbeatToken)(params.text, {
        mode: "heartbeat",
        maxAckChars: resolveHeartbeatAckMaxChars(),
    });
    if (!stripped.didStrip) {
        return { suppress: false, text: params.text };
    }
    if (stripped.shouldSkip) {
        return { suppress: true, text: "" };
    }
    return { suppress: false, text: stripped.text };
}
function appendUniqueSuffix(base, suffix) {
    if (!suffix) {
        return base;
    }
    if (!base) {
        return suffix;
    }
    if (base.endsWith(suffix)) {
        return base;
    }
    const maxOverlap = Math.min(base.length, suffix.length);
    for (let overlap = maxOverlap; overlap > 0; overlap -= 1) {
        if (base.slice(-overlap) === suffix.slice(0, overlap)) {
            return base + suffix.slice(overlap);
        }
    }
    return base + suffix;
}
function resolveMergedAssistantText(params) {
    const { previousText, nextText, nextDelta } = params;
    if (nextText && previousText) {
        if (nextText.startsWith(previousText)) {
            return nextText;
        }
        if (previousText.startsWith(nextText) && !nextDelta) {
            return previousText;
        }
    }
    if (nextDelta) {
        return appendUniqueSuffix(previousText, nextDelta);
    }
    if (nextText) {
        return nextText;
    }
    return previousText;
}
function createChatRunRegistry() {
    const chatRunSessions = new Map();
    const add = (sessionId, entry) => {
        const queue = chatRunSessions.get(sessionId);
        if (queue) {
            queue.push(entry);
        }
        else {
            chatRunSessions.set(sessionId, [entry]);
        }
    };
    const peek = (sessionId) => chatRunSessions.get(sessionId)?.[0];
    const shift = (sessionId) => {
        const queue = chatRunSessions.get(sessionId);
        if (!queue || queue.length === 0) {
            return undefined;
        }
        const entry = queue.shift();
        if (!queue.length) {
            chatRunSessions.delete(sessionId);
        }
        return entry;
    };
    const remove = (sessionId, clientRunId, sessionKey) => {
        const queue = chatRunSessions.get(sessionId);
        if (!queue || queue.length === 0) {
            return undefined;
        }
        const idx = queue.findIndex((entry) => entry.clientRunId === clientRunId && (sessionKey ? entry.sessionKey === sessionKey : true));
        if (idx < 0) {
            return undefined;
        }
        const [entry] = queue.splice(idx, 1);
        if (!queue.length) {
            chatRunSessions.delete(sessionId);
        }
        return entry;
    };
    const clear = () => {
        chatRunSessions.clear();
    };
    return { add, peek, shift, remove, clear };
}
function createChatRunState() {
    const registry = createChatRunRegistry();
    const rawBuffers = new Map();
    const buffers = new Map();
    const deltaSentAt = new Map();
    const deltaLastBroadcastLen = new Map();
    const abortedRuns = new Map();
    const clear = () => {
        registry.clear();
        rawBuffers.clear();
        buffers.clear();
        deltaSentAt.clear();
        deltaLastBroadcastLen.clear();
        abortedRuns.clear();
    };
    return {
        registry,
        rawBuffers,
        buffers,
        deltaSentAt,
        deltaLastBroadcastLen,
        abortedRuns,
        clear,
    };
}
const TOOL_EVENT_RECIPIENT_TTL_MS = 10 * 60 * 1000;
const TOOL_EVENT_RECIPIENT_FINAL_GRACE_MS = 30 * 1000;
/**
 * Keep this aligned with the agent.wait lifecycle-error grace so chat surfaces
 * do not finalize a run before fallback or retry reuses the same runId.
 */
const AGENT_LIFECYCLE_ERROR_RETRY_GRACE_MS = 15000;
function createSessionEventSubscriberRegistry() {
    const connIds = new Set();
    const empty = new Set();
    return {
        subscribe: (connId) => {
            const normalized = connId.trim();
            if (!normalized) {
                return;
            }
            connIds.add(normalized);
        },
        unsubscribe: (connId) => {
            const normalized = connId.trim();
            if (!normalized) {
                return;
            }
            connIds.delete(normalized);
        },
        getAll: () => (connIds.size > 0 ? connIds : empty),
        clear: () => {
            connIds.clear();
        },
    };
}
function createSessionMessageSubscriberRegistry() {
    const sessionToConnIds = new Map();
    const connToSessionKeys = new Map();
    const empty = new Set();
    const normalize = (value) => value.trim();
    return {
        subscribe: (connId, sessionKey) => {
            const normalizedConnId = normalize(connId);
            const normalizedSessionKey = normalize(sessionKey);
            if (!normalizedConnId || !normalizedSessionKey) {
                return;
            }
            const connIds = sessionToConnIds.get(normalizedSessionKey) ?? new Set();
            connIds.add(normalizedConnId);
            sessionToConnIds.set(normalizedSessionKey, connIds);
            const sessionKeys = connToSessionKeys.get(normalizedConnId) ?? new Set();
            sessionKeys.add(normalizedSessionKey);
            connToSessionKeys.set(normalizedConnId, sessionKeys);
        },
        unsubscribe: (connId, sessionKey) => {
            const normalizedConnId = normalize(connId);
            const normalizedSessionKey = normalize(sessionKey);
            if (!normalizedConnId || !normalizedSessionKey) {
                return;
            }
            const connIds = sessionToConnIds.get(normalizedSessionKey);
            if (connIds) {
                connIds.delete(normalizedConnId);
                if (connIds.size === 0) {
                    sessionToConnIds.delete(normalizedSessionKey);
                }
            }
            const sessionKeys = connToSessionKeys.get(normalizedConnId);
            if (sessionKeys) {
                sessionKeys.delete(normalizedSessionKey);
                if (sessionKeys.size === 0) {
                    connToSessionKeys.delete(normalizedConnId);
                }
            }
        },
        unsubscribeAll: (connId) => {
            const normalizedConnId = normalize(connId);
            if (!normalizedConnId) {
                return;
            }
            const sessionKeys = connToSessionKeys.get(normalizedConnId);
            if (!sessionKeys) {
                return;
            }
            for (const sessionKey of sessionKeys) {
                const connIds = sessionToConnIds.get(sessionKey);
                if (!connIds) {
                    continue;
                }
                connIds.delete(normalizedConnId);
                if (connIds.size === 0) {
                    sessionToConnIds.delete(sessionKey);
                }
            }
            connToSessionKeys.delete(normalizedConnId);
        },
        get: (sessionKey) => {
            const normalizedSessionKey = normalize(sessionKey);
            if (!normalizedSessionKey) {
                return empty;
            }
            return sessionToConnIds.get(normalizedSessionKey) ?? empty;
        },
        clear: () => {
            sessionToConnIds.clear();
            connToSessionKeys.clear();
        },
    };
}
function createToolEventRecipientRegistry() {
    const recipients = new Map();
    const prune = () => {
        if (recipients.size === 0) {
            return;
        }
        const now = Date.now();
        for (const [runId, entry] of recipients) {
            const cutoff = entry.finalizedAt
                ? entry.finalizedAt + TOOL_EVENT_RECIPIENT_FINAL_GRACE_MS
                : entry.updatedAt + TOOL_EVENT_RECIPIENT_TTL_MS;
            if (now >= cutoff) {
                recipients.delete(runId);
            }
        }
    };
    const add = (runId, connId) => {
        if (!runId || !connId) {
            return;
        }
        const now = Date.now();
        const existing = recipients.get(runId);
        if (existing) {
            existing.connIds.add(connId);
            existing.updatedAt = now;
        }
        else {
            recipients.set(runId, {
                connIds: new Set([connId]),
                updatedAt: now,
            });
        }
        prune();
    };
    const get = (runId) => {
        const entry = recipients.get(runId);
        if (!entry) {
            return undefined;
        }
        entry.updatedAt = Date.now();
        prune();
        return entry.connIds;
    };
    const markFinal = (runId) => {
        const entry = recipients.get(runId);
        if (!entry) {
            return;
        }
        entry.finalizedAt = Date.now();
        prune();
    };
    return { add, get, markFinal };
}
const CHAT_ERROR_KINDS = new Set([
    "refusal",
    "timeout",
    "rate_limit",
    "context_length",
    "unknown",
]);
function readChatErrorKind(value) {
    return typeof value === "string" && CHAT_ERROR_KINDS.has(value)
        ? value
        : undefined;
}
function createAgentEventHandler({ broadcast, broadcastToConnIds, nodeSendToSession, agentRunSeq, chatRunState, resolveSessionKeyForRun, clearAgentRunContext, toolEventRecipients, sessionEventSubscribers, lifecycleErrorRetryGraceMs = AGENT_LIFECYCLE_ERROR_RETRY_GRACE_MS, isChatSendRunActive = () => false, }) {
    const pendingTerminalLifecycleErrors = new Map();
    const clearBufferedChatState = (clientRunId) => {
        chatRunState.rawBuffers.delete(clientRunId);
        chatRunState.buffers.delete(clientRunId);
        chatRunState.deltaSentAt.delete(clientRunId);
        chatRunState.deltaLastBroadcastLen.delete(clientRunId);
    };
    const clearPendingTerminalLifecycleError = (runId) => {
        const pending = pendingTerminalLifecycleErrors.get(runId);
        if (!pending) {
            return;
        }
        clearTimeout(pending);
        pendingTerminalLifecycleErrors.delete(runId);
    };
    const buildSessionEventSnapshot = (sessionKey, evt) => {
        const row = (0, server_chat_load_gateway_session_row_runtime_js_1.loadGatewaySessionRow)(sessionKey);
        const lifecyclePatch = evt
            ? (0, session_lifecycle_state_js_1.deriveGatewaySessionLifecycleSnapshot)({
                session: row
                    ? {
                        updatedAt: row.updatedAt ?? undefined,
                        status: row.status,
                        startedAt: row.startedAt,
                        endedAt: row.endedAt,
                        runtimeMs: row.runtimeMs,
                        abortedLastRun: row.abortedLastRun,
                    }
                    : undefined,
                event: evt,
            })
            : {};
        const session = row ? { ...row, ...lifecyclePatch } : undefined;
        const snapshotSource = session ?? lifecyclePatch;
        return {
            ...(session ? { session } : {}),
            updatedAt: snapshotSource.updatedAt,
            sessionId: row?.sessionId,
            kind: row?.kind,
            channel: row?.channel,
            subject: row?.subject,
            groupChannel: row?.groupChannel,
            space: row?.space,
            chatType: row?.chatType,
            origin: row?.origin,
            spawnedBy: row?.spawnedBy,
            spawnedWorkspaceDir: row?.spawnedWorkspaceDir,
            forkedFromParent: row?.forkedFromParent,
            spawnDepth: row?.spawnDepth,
            subagentRole: row?.subagentRole,
            subagentControlScope: row?.subagentControlScope,
            label: row?.label,
            displayName: row?.displayName,
            deliveryContext: row?.deliveryContext,
            parentSessionKey: row?.parentSessionKey,
            childSessions: row?.childSessions,
            thinkingLevel: row?.thinkingLevel,
            fastMode: row?.fastMode,
            verboseLevel: row?.verboseLevel,
            traceLevel: row?.traceLevel,
            reasoningLevel: row?.reasoningLevel,
            elevatedLevel: row?.elevatedLevel,
            sendPolicy: row?.sendPolicy,
            systemSent: row?.systemSent,
            inputTokens: row?.inputTokens,
            outputTokens: row?.outputTokens,
            lastChannel: row?.lastChannel,
            lastTo: row?.lastTo,
            lastAccountId: row?.lastAccountId,
            lastThreadId: row?.lastThreadId,
            totalTokens: row?.totalTokens,
            totalTokensFresh: row?.totalTokensFresh,
            contextTokens: row?.contextTokens,
            estimatedCostUsd: row?.estimatedCostUsd,
            responseUsage: row?.responseUsage,
            modelProvider: row?.modelProvider,
            model: row?.model,
            status: snapshotSource.status,
            startedAt: snapshotSource.startedAt,
            endedAt: snapshotSource.endedAt,
            runtimeMs: snapshotSource.runtimeMs,
            abortedLastRun: snapshotSource.abortedLastRun,
        };
    };
    const finalizeLifecycleEvent = (evt, opts) => {
        const lifecyclePhase = evt.stream === "lifecycle" && typeof evt.data?.phase === "string" ? evt.data.phase : null;
        if (lifecyclePhase !== "end" && lifecyclePhase !== "error") {
            return;
        }
        clearPendingTerminalLifecycleError(evt.runId);
        const chatLink = chatRunState.registry.peek(evt.runId);
        const eventSessionKey = typeof evt.sessionKey === "string" && evt.sessionKey.trim() ? evt.sessionKey : undefined;
        const isControlUiVisible = (0, agent_events_js_1.getAgentRunContext)(evt.runId)?.isControlUiVisible ?? true;
        const sessionKey = chatLink?.sessionKey ?? eventSessionKey ?? resolveSessionKeyForRun(evt.runId);
        const clientRunId = chatLink?.clientRunId ?? evt.runId;
        const eventRunId = chatLink?.clientRunId ?? evt.runId;
        const isAborted = chatRunState.abortedRuns.has(clientRunId) || chatRunState.abortedRuns.has(evt.runId);
        if (isControlUiVisible && sessionKey) {
            if (!isAborted) {
                const evtStopReason = typeof evt.data?.stopReason === "string" ? evt.data.stopReason : undefined;
                const evtErrorKind = readChatErrorKind(evt.data?.errorKind) ?? (0, errors_js_1.detectErrorKind)(evt.data?.error);
                if (chatLink) {
                    const finished = chatRunState.registry.shift(evt.runId);
                    if (!finished) {
                        clearAgentRunContext(evt.runId);
                        return;
                    }
                    if (!(opts?.skipChatErrorFinal && lifecyclePhase === "error")) {
                        emitChatFinal(finished.sessionKey, finished.clientRunId, evt.runId, evt.seq, lifecyclePhase === "error" ? "error" : "done", evt.data?.error, evtStopReason, evtErrorKind);
                    }
                }
                else if (!(opts?.skipChatErrorFinal && lifecyclePhase === "error")) {
                    emitChatFinal(sessionKey, eventRunId, evt.runId, evt.seq, lifecyclePhase === "error" ? "error" : "done", evt.data?.error, evtStopReason, evtErrorKind);
                }
            }
            else {
                chatRunState.abortedRuns.delete(clientRunId);
                chatRunState.abortedRuns.delete(evt.runId);
                clearBufferedChatState(clientRunId);
                if (chatLink) {
                    chatRunState.registry.remove(evt.runId, clientRunId, sessionKey);
                }
            }
        }
        toolEventRecipients.markFinal(evt.runId);
        clearAgentRunContext(evt.runId);
        agentRunSeq.delete(evt.runId);
        agentRunSeq.delete(clientRunId);
        if (sessionKey) {
            void (0, server_chat_persist_session_lifecycle_runtime_js_1.persistGatewaySessionLifecycleEvent)({ sessionKey, event: evt }).catch(() => undefined);
            const sessionEventConnIds = sessionEventSubscribers.getAll();
            if (sessionEventConnIds.size > 0) {
                broadcastToConnIds("sessions.changed", {
                    sessionKey,
                    phase: lifecyclePhase,
                    runId: evt.runId,
                    ts: evt.ts,
                    ...buildSessionEventSnapshot(sessionKey, evt),
                }, sessionEventConnIds, { dropIfSlow: true });
            }
        }
    };
    const scheduleTerminalLifecycleError = (evt, opts) => {
        clearPendingTerminalLifecycleError(evt.runId);
        const delayMs = Math.max(1, Math.min(Math.floor(lifecycleErrorRetryGraceMs), 2147483647));
        const timer = setTimeout(() => {
            pendingTerminalLifecycleErrors.delete(evt.runId);
            finalizeLifecycleEvent(evt, opts);
        }, delayMs);
        timer.unref?.();
        pendingTerminalLifecycleErrors.set(evt.runId, timer);
    };
    const emitChatDelta = (sessionKey, clientRunId, sourceRunId, seq, text, delta) => {
        const cleanedText = (0, directive_tags_js_1.stripInlineDirectiveTagsForDisplay)(text).text;
        const cleanedDelta = typeof delta === "string" ? (0, directive_tags_js_1.stripInlineDirectiveTagsForDisplay)(delta).text : "";
        const previousRawText = chatRunState.rawBuffers.get(clientRunId) ?? "";
        const mergedRawText = resolveMergedAssistantText({
            previousText: previousRawText,
            nextText: cleanedText,
            nextDelta: cleanedDelta,
        });
        if (!mergedRawText) {
            return;
        }
        chatRunState.rawBuffers.set(clientRunId, mergedRawText);
        if ((0, control_reply_text_js_1.isSuppressedControlReplyText)(mergedRawText)) {
            chatRunState.buffers.set(clientRunId, "");
            return;
        }
        if ((0, control_reply_text_js_1.isSuppressedControlReplyLeadFragment)(mergedRawText)) {
            chatRunState.buffers.set(clientRunId, mergedRawText);
            return;
        }
        const mergedText = (0, tokens_js_1.startsWithSilentToken)(mergedRawText, tokens_js_1.SILENT_REPLY_TOKEN)
            ? (0, tokens_js_1.stripLeadingSilentToken)(mergedRawText, tokens_js_1.SILENT_REPLY_TOKEN)
            : mergedRawText;
        chatRunState.buffers.set(clientRunId, mergedText);
        if ((0, control_reply_text_js_1.isSuppressedControlReplyText)(mergedText)) {
            return;
        }
        if ((0, control_reply_text_js_1.isSuppressedControlReplyLeadFragment)(mergedText)) {
            return;
        }
        if (shouldHideHeartbeatChatOutput(clientRunId, sourceRunId)) {
            return;
        }
        const now = Date.now();
        const last = chatRunState.deltaSentAt.get(clientRunId) ?? 0;
        if (now - last < 150) {
            return;
        }
        chatRunState.deltaSentAt.set(clientRunId, now);
        chatRunState.deltaLastBroadcastLen.set(clientRunId, mergedText.length);
        const payload = {
            runId: clientRunId,
            sessionKey,
            seq,
            state: "delta",
            message: {
                role: "assistant",
                content: [{ type: "text", text: mergedText }],
                timestamp: now,
            },
        };
        broadcast("chat", payload, { dropIfSlow: true });
        nodeSendToSession(sessionKey, "chat", payload);
    };
    const resolveBufferedChatTextState = (clientRunId, sourceRunId) => {
        const bufferedText = (0, directive_tags_js_1.stripInlineDirectiveTagsForDisplay)(chatRunState.buffers.get(clientRunId) ?? "").text.trim();
        const normalizedHeartbeatText = normalizeHeartbeatChatFinalText({
            runId: clientRunId,
            sourceRunId,
            text: bufferedText,
        });
        const text = normalizedHeartbeatText.text.trim();
        const shouldSuppressSilent = normalizedHeartbeatText.suppress || (0, control_reply_text_js_1.isSuppressedControlReplyText)(text);
        return { text, shouldSuppressSilent };
    };
    const flushBufferedChatDeltaIfNeeded = (sessionKey, clientRunId, sourceRunId, seq) => {
        const { text, shouldSuppressSilent } = resolveBufferedChatTextState(clientRunId, sourceRunId);
        const shouldSuppressSilentLeadFragment = (0, control_reply_text_js_1.isSuppressedControlReplyLeadFragment)(text);
        const shouldSuppressHeartbeatStreaming = shouldHideHeartbeatChatOutput(clientRunId, sourceRunId);
        if (!text ||
            shouldSuppressSilent ||
            shouldSuppressSilentLeadFragment ||
            shouldSuppressHeartbeatStreaming) {
            return;
        }
        const lastBroadcastLen = chatRunState.deltaLastBroadcastLen.get(clientRunId) ?? 0;
        if (text.length <= lastBroadcastLen) {
            return;
        }
        const now = Date.now();
        const flushPayload = {
            runId: clientRunId,
            sessionKey,
            seq,
            state: "delta",
            message: {
                role: "assistant",
                content: [{ type: "text", text }],
                timestamp: now,
            },
        };
        broadcast("chat", flushPayload, { dropIfSlow: true });
        nodeSendToSession(sessionKey, "chat", flushPayload);
        chatRunState.deltaLastBroadcastLen.set(clientRunId, text.length);
        chatRunState.deltaSentAt.set(clientRunId, now);
    };
    const emitChatFinal = (sessionKey, clientRunId, sourceRunId, seq, jobState, error, stopReason, errorKind) => {
        const { text, shouldSuppressSilent } = resolveBufferedChatTextState(clientRunId, sourceRunId);
        // Flush any throttled delta so streaming clients receive the complete text
        // before the final event. The 150 ms throttle in emitChatDelta may have
        // suppressed the most recent chunk, leaving the client with stale text.
        // Only flush if the buffer has grown since the last broadcast to avoid duplicates.
        flushBufferedChatDeltaIfNeeded(sessionKey, clientRunId, sourceRunId, seq);
        chatRunState.deltaLastBroadcastLen.delete(clientRunId);
        chatRunState.rawBuffers.delete(clientRunId);
        chatRunState.buffers.delete(clientRunId);
        chatRunState.deltaSentAt.delete(clientRunId);
        if (jobState === "done") {
            const payload = {
                runId: clientRunId,
                sessionKey,
                seq,
                state: "final",
                ...(stopReason && { stopReason }),
                message: text && !shouldSuppressSilent
                    ? {
                        role: "assistant",
                        content: [{ type: "text", text }],
                        timestamp: Date.now(),
                    }
                    : undefined,
            };
            broadcast("chat", payload);
            nodeSendToSession(sessionKey, "chat", payload);
            return;
        }
        const payload = {
            runId: clientRunId,
            sessionKey,
            seq,
            state: "error",
            errorMessage: error ? (0, ws_log_js_1.formatForLog)(error) : undefined,
            ...(errorKind && { errorKind }),
        };
        broadcast("chat", payload);
        nodeSendToSession(sessionKey, "chat", payload);
    };
    const resolveToolVerboseLevel = (runId, sessionKey) => {
        const runContext = (0, agent_events_js_1.getAgentRunContext)(runId);
        const runVerbose = (0, thinking_js_1.normalizeVerboseLevel)(runContext?.verboseLevel);
        if (runVerbose) {
            return runVerbose;
        }
        if (!sessionKey) {
            return "off";
        }
        try {
            const { cfg, entry } = (0, session_utils_js_1.loadSessionEntry)(sessionKey);
            const sessionVerbose = (0, thinking_js_1.normalizeVerboseLevel)(entry?.verboseLevel);
            if (sessionVerbose) {
                return sessionVerbose;
            }
            const defaultVerbose = (0, thinking_js_1.normalizeVerboseLevel)(cfg.agents?.defaults?.verboseDefault);
            return defaultVerbose ?? "off";
        }
        catch {
            return "off";
        }
    };
    return (evt) => {
        const lifecyclePhase = evt.stream === "lifecycle" && typeof evt.data?.phase === "string" ? evt.data.phase : null;
        if (evt.stream !== "lifecycle" || lifecyclePhase !== "error") {
            clearPendingTerminalLifecycleError(evt.runId);
        }
        const chatLink = chatRunState.registry.peek(evt.runId);
        const eventSessionKey = typeof evt.sessionKey === "string" && evt.sessionKey.trim() ? evt.sessionKey : undefined;
        const isControlUiVisible = (0, agent_events_js_1.getAgentRunContext)(evt.runId)?.isControlUiVisible ?? true;
        const sessionKey = chatLink?.sessionKey ?? eventSessionKey ?? resolveSessionKeyForRun(evt.runId);
        const clientRunId = chatLink?.clientRunId ?? evt.runId;
        const eventRunId = chatLink?.clientRunId ?? evt.runId;
        const eventForClients = chatLink ? { ...evt, runId: eventRunId } : evt;
        const isAborted = chatRunState.abortedRuns.has(clientRunId) || chatRunState.abortedRuns.has(evt.runId);
        // Include sessionKey so Control UI can filter tool streams per session.
        const agentPayload = sessionKey ? { ...eventForClients, sessionKey } : eventForClients;
        const last = agentRunSeq.get(evt.runId) ?? 0;
        const isToolEvent = evt.stream === "tool";
        const isItemEvent = evt.stream === "item";
        const toolVerbose = isToolEvent ? resolveToolVerboseLevel(evt.runId, sessionKey) : "off";
        // Build tool payload: strip result/partialResult unless verbose=full
        const toolPayload = isToolEvent && toolVerbose !== "full"
            ? (() => {
                const data = evt.data ? { ...evt.data } : {};
                delete data.result;
                delete data.partialResult;
                return sessionKey
                    ? { ...eventForClients, sessionKey, data }
                    : { ...eventForClients, data };
            })()
            : agentPayload;
        if (last > 0 && evt.seq !== last + 1) {
            broadcast("agent", {
                runId: eventRunId,
                stream: "error",
                ts: Date.now(),
                sessionKey,
                data: {
                    reason: "seq gap",
                    expected: last + 1,
                    received: evt.seq,
                },
            });
        }
        agentRunSeq.set(evt.runId, evt.seq);
        if (isToolEvent) {
            const toolPhase = typeof evt.data?.phase === "string" ? evt.data.phase : "";
            // Flush pending assistant text before tool-start events so clients can
            // render complete pre-tool text above tool cards (not truncated by delta throttle).
            if (toolPhase === "start" && isControlUiVisible && sessionKey && !isAborted) {
                flushBufferedChatDeltaIfNeeded(sessionKey, clientRunId, evt.runId, evt.seq);
            }
            // Always broadcast tool events to registered WS recipients with
            // tool-events capability, regardless of verboseLevel. The verbose
            // setting only controls whether tool details are sent as channel
            // messages to messaging surfaces (Telegram, Discord, etc.).
            const recipients = toolEventRecipients.get(evt.runId);
            if (recipients && recipients.size > 0) {
                broadcastToConnIds("agent", sessionKey ? { ...toolPayload, ...buildSessionEventSnapshot(sessionKey) } : toolPayload, recipients);
            }
            // Session subscribers power operator UIs that attach to an existing
            // in-flight session after the run has already started. Those clients do
            // not know the runId in advance, so they cannot register as run-scoped
            // tool recipients. Mirror tool lifecycle onto a session-scoped event so
            // they can render live pending tool cards without polling history.
            if (sessionKey) {
                const sessionSubscribers = sessionEventSubscribers.getAll();
                if (sessionSubscribers.size > 0) {
                    broadcastToConnIds("session.tool", { ...toolPayload, ...buildSessionEventSnapshot(sessionKey) }, sessionSubscribers, { dropIfSlow: true });
                }
            }
        }
        else {
            const itemPhase = isItemEvent && typeof evt.data?.phase === "string" ? evt.data.phase : "";
            if (itemPhase === "start" && isControlUiVisible && sessionKey && !isAborted) {
                flushBufferedChatDeltaIfNeeded(sessionKey, clientRunId, evt.runId, evt.seq);
            }
            broadcast("agent", agentPayload);
        }
        if (isControlUiVisible && sessionKey) {
            // Send tool events to node/channel subscribers only when verbose is enabled;
            // WS clients already received the event above via broadcastToConnIds.
            if (!isToolEvent || toolVerbose !== "off") {
                nodeSendToSession(sessionKey, "agent", isToolEvent ? { ...toolPayload, ...buildSessionEventSnapshot(sessionKey) } : agentPayload);
            }
            if (!isAborted && evt.stream === "assistant" && typeof evt.data?.text === "string") {
                emitChatDelta(sessionKey, clientRunId, evt.runId, evt.seq, evt.data.text, evt.data.delta);
            }
        }
        if (lifecyclePhase === "error") {
            clearBufferedChatState(clientRunId);
            const skipChatErrorFinal = isChatSendRunActive(evt.runId) && !chatLink;
            if (isAborted || lifecycleErrorRetryGraceMs <= 0) {
                finalizeLifecycleEvent(evt, { skipChatErrorFinal });
            }
            else {
                scheduleTerminalLifecycleError(evt, { skipChatErrorFinal });
            }
            return;
        }
        if (lifecyclePhase === "end") {
            finalizeLifecycleEvent(evt);
            return;
        }
        if (sessionKey && lifecyclePhase === "start") {
            void (0, server_chat_persist_session_lifecycle_runtime_js_1.persistGatewaySessionLifecycleEvent)({ sessionKey, event: evt }).catch(() => undefined);
            const sessionEventConnIds = sessionEventSubscribers.getAll();
            if (sessionEventConnIds.size > 0) {
                broadcastToConnIds("sessions.changed", {
                    sessionKey,
                    phase: lifecyclePhase,
                    runId: evt.runId,
                    ts: evt.ts,
                    ...buildSessionEventSnapshot(sessionKey, evt),
                }, sessionEventConnIds, { dropIfSlow: true });
            }
        }
    };
}
