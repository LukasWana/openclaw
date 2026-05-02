"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAcpSpawnStreamLogPath = resolveAcpSpawnStreamLogPath;
exports.startAcpSpawnParentStreamRelay = startAcpSpawnParentStreamRelay;
const promises_1 = require("node:fs/promises");
const node_path_1 = __importDefault(require("node:path"));
const session_meta_js_1 = require("../acp/runtime/session-meta.js");
const paths_js_1 = require("../config/sessions/paths.js");
const agent_events_js_1 = require("../infra/agent-events.js");
const heartbeat_wake_js_1 = require("../infra/heartbeat-wake.js");
const system_events_js_1 = require("../infra/system-events.js");
const session_key_js_1 = require("../routing/session-key.js");
const chat_message_content_js_1 = require("../shared/chat-message-content.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const task_executor_js_1 = require("../tasks/task-executor.js");
const DEFAULT_STREAM_FLUSH_MS = 2500;
const DEFAULT_NO_OUTPUT_NOTICE_MS = 60000;
const DEFAULT_NO_OUTPUT_POLL_MS = 15000;
const DEFAULT_MAX_RELAY_LIFETIME_MS = 6 * 60 * 60 * 1000;
const STREAM_BUFFER_MAX_CHARS = 4000;
const STREAM_SNIPPET_MAX_CHARS = 220;
function compactWhitespace(value) {
    return value.replace(/\s+/g, " ").trim();
}
function truncate(value, maxChars) {
    if (value.length <= maxChars) {
        return value;
    }
    if (maxChars <= 1) {
        return value.slice(0, maxChars);
    }
    return `${value.slice(0, maxChars - 1)}…`;
}
function toFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function resolveAcpStreamLogPathFromSessionFile(sessionFile, sessionId) {
    const baseDir = node_path_1.default.dirname(node_path_1.default.resolve(sessionFile));
    return node_path_1.default.join(baseDir, `${sessionId}.acp-stream.jsonl`);
}
function resolveAcpSpawnStreamLogPath(params) {
    const childSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.childSessionKey);
    if (!childSessionKey) {
        return undefined;
    }
    const storeEntry = (0, session_meta_js_1.readAcpSessionEntry)({
        sessionKey: childSessionKey,
    });
    const sessionId = (0, string_coerce_js_1.normalizeOptionalString)(storeEntry?.entry?.sessionId);
    if (!storeEntry || !sessionId) {
        return undefined;
    }
    try {
        const sessionFile = (0, paths_js_1.resolveSessionFilePath)(sessionId, storeEntry.entry, (0, paths_js_1.resolveSessionFilePathOptions)({
            storePath: storeEntry.storePath,
        }));
        return resolveAcpStreamLogPathFromSessionFile(sessionFile, sessionId);
    }
    catch {
        return undefined;
    }
}
function startAcpSpawnParentStreamRelay(params) {
    const runId = (0, string_coerce_js_1.normalizeOptionalString)(params.runId) ?? "";
    const parentSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.parentSessionKey) ?? "";
    if (!runId || !parentSessionKey) {
        return {
            dispose: () => { },
            notifyStarted: () => { },
        };
    }
    const streamFlushMs = typeof params.streamFlushMs === "number" && Number.isFinite(params.streamFlushMs)
        ? Math.max(0, Math.floor(params.streamFlushMs))
        : DEFAULT_STREAM_FLUSH_MS;
    const noOutputNoticeMs = typeof params.noOutputNoticeMs === "number" && Number.isFinite(params.noOutputNoticeMs)
        ? Math.max(0, Math.floor(params.noOutputNoticeMs))
        : DEFAULT_NO_OUTPUT_NOTICE_MS;
    const noOutputPollMs = typeof params.noOutputPollMs === "number" && Number.isFinite(params.noOutputPollMs)
        ? Math.max(250, Math.floor(params.noOutputPollMs))
        : DEFAULT_NO_OUTPUT_POLL_MS;
    const maxRelayLifetimeMs = typeof params.maxRelayLifetimeMs === "number" && Number.isFinite(params.maxRelayLifetimeMs)
        ? Math.max(1000, Math.floor(params.maxRelayLifetimeMs))
        : DEFAULT_MAX_RELAY_LIFETIME_MS;
    const relayLabel = truncate(compactWhitespace(params.agentId), 40) || "ACP child";
    const contextPrefix = `acp-spawn:${runId}`;
    const logPath = (0, string_coerce_js_1.normalizeOptionalString)(params.logPath);
    let logDirReady = false;
    let pendingLogLines = "";
    let logFlushScheduled = false;
    let logWriteChain = Promise.resolve();
    const flushLogBuffer = () => {
        if (!logPath || !pendingLogLines) {
            return;
        }
        const chunk = pendingLogLines;
        pendingLogLines = "";
        logWriteChain = logWriteChain
            .then(async () => {
            if (!logDirReady) {
                await (0, promises_1.mkdir)(node_path_1.default.dirname(logPath), {
                    recursive: true,
                });
                logDirReady = true;
            }
            await (0, promises_1.appendFile)(logPath, chunk, {
                encoding: "utf-8",
                mode: 0o600,
            });
        })
            .catch(() => {
            // Best-effort diagnostics; never break relay flow.
        });
    };
    const scheduleLogFlush = () => {
        if (!logPath || logFlushScheduled) {
            return;
        }
        logFlushScheduled = true;
        queueMicrotask(() => {
            logFlushScheduled = false;
            flushLogBuffer();
        });
    };
    const writeLogLine = (entry) => {
        if (!logPath) {
            return;
        }
        try {
            pendingLogLines += `${JSON.stringify(entry)}\n`;
            if (pendingLogLines.length >= 16384) {
                flushLogBuffer();
                return;
            }
            scheduleLogFlush();
        }
        catch {
            // Best-effort diagnostics; never break relay flow.
        }
    };
    const logEvent = (kind, fields) => {
        writeLogLine({
            ts: new Date().toISOString(),
            epochMs: Date.now(),
            runId,
            parentSessionKey,
            childSessionKey: params.childSessionKey,
            agentId: params.agentId,
            kind,
            ...fields,
        });
    };
    const shouldSurfaceUpdates = params.surfaceUpdates !== false;
    const wake = () => {
        if (!shouldSurfaceUpdates) {
            return;
        }
        (0, heartbeat_wake_js_1.requestHeartbeatNow)((0, session_key_js_1.scopedHeartbeatWakeOptions)(parentSessionKey, {
            reason: "acp:spawn:stream",
        }));
    };
    const emit = (text, contextKey) => {
        const cleaned = text.trim();
        if (!cleaned) {
            return;
        }
        logEvent("system_event", { contextKey, text: cleaned });
        if (!shouldSurfaceUpdates) {
            return;
        }
        (0, system_events_js_1.enqueueSystemEvent)(cleaned, {
            sessionKey: parentSessionKey,
            contextKey,
            deliveryContext: params.deliveryContext,
            trusted: false,
        });
        wake();
    };
    const emitStartNotice = () => {
        (0, task_executor_js_1.recordTaskRunProgressByRunId)({
            runId,
            runtime: "acp",
            sessionKey: params.childSessionKey,
            lastEventAt: Date.now(),
            eventSummary: "Started.",
        });
        emit(`Started ${relayLabel} session ${params.childSessionKey}. Streaming progress updates to parent session.`, `${contextPrefix}:start`);
    };
    let disposed = false;
    let pendingText = "";
    let lastProgressAt = Date.now();
    let stallNotified = false;
    let flushTimer;
    let relayLifetimeTimer;
    const clearFlushTimer = () => {
        if (!flushTimer) {
            return;
        }
        clearTimeout(flushTimer);
        flushTimer = undefined;
    };
    const clearRelayLifetimeTimer = () => {
        if (!relayLifetimeTimer) {
            return;
        }
        clearTimeout(relayLifetimeTimer);
        relayLifetimeTimer = undefined;
    };
    const flushPending = () => {
        clearFlushTimer();
        if (!pendingText) {
            return;
        }
        const snippet = truncate(compactWhitespace(pendingText), STREAM_SNIPPET_MAX_CHARS);
        pendingText = "";
        if (!snippet) {
            return;
        }
        emit(`${relayLabel}: ${snippet}`, `${contextPrefix}:progress`);
    };
    const scheduleFlush = () => {
        if (disposed || flushTimer || streamFlushMs <= 0) {
            return;
        }
        flushTimer = setTimeout(() => {
            flushPending();
        }, streamFlushMs);
        flushTimer.unref?.();
    };
    const noOutputWatcherTimer = setInterval(() => {
        if (disposed || noOutputNoticeMs <= 0) {
            return;
        }
        if (stallNotified) {
            return;
        }
        if (Date.now() - lastProgressAt < noOutputNoticeMs) {
            return;
        }
        stallNotified = true;
        (0, task_executor_js_1.recordTaskRunProgressByRunId)({
            runId,
            runtime: "acp",
            sessionKey: params.childSessionKey,
            lastEventAt: Date.now(),
            eventSummary: `No output for ${Math.round(noOutputNoticeMs / 1000)}s. It may be waiting for input.`,
        });
        emit(`${relayLabel} has produced no output for ${Math.round(noOutputNoticeMs / 1000)}s. It may be waiting for interactive input.`, `${contextPrefix}:stall`);
    }, noOutputPollMs);
    noOutputWatcherTimer.unref?.();
    relayLifetimeTimer = setTimeout(() => {
        if (disposed) {
            return;
        }
        emit(`${relayLabel} stream relay timed out after ${Math.max(1, Math.round(maxRelayLifetimeMs / 1000))}s without completion.`, `${contextPrefix}:timeout`);
        dispose();
    }, maxRelayLifetimeMs);
    relayLifetimeTimer.unref?.();
    if (params.emitStartNotice !== false) {
        emitStartNotice();
    }
    const unsubscribe = (0, agent_events_js_1.onAgentEvent)((event) => {
        if (disposed || event.runId !== runId) {
            return;
        }
        if (event.stream === "assistant") {
            const data = event.data;
            const assistantPhase = (0, chat_message_content_js_1.normalizeAssistantPhase)(data?.phase);
            const deltaCandidate = data?.delta ??
                data?.text;
            const delta = typeof deltaCandidate === "string" ? deltaCandidate : undefined;
            if (!delta || !delta.trim()) {
                return;
            }
            logEvent("assistant_delta", {
                delta,
                ...(assistantPhase ? { phase: assistantPhase } : {}),
            });
            if (assistantPhase === "commentary") {
                lastProgressAt = Date.now();
                return;
            }
            if (stallNotified) {
                stallNotified = false;
                (0, task_executor_js_1.recordTaskRunProgressByRunId)({
                    runId,
                    runtime: "acp",
                    sessionKey: params.childSessionKey,
                    lastEventAt: Date.now(),
                    eventSummary: "Resumed output.",
                });
                emit(`${relayLabel} resumed output.`, `${contextPrefix}:resumed`);
            }
            lastProgressAt = Date.now();
            pendingText += delta;
            if (pendingText.length > STREAM_BUFFER_MAX_CHARS) {
                pendingText = pendingText.slice(-STREAM_BUFFER_MAX_CHARS);
            }
            if (pendingText.length >= STREAM_SNIPPET_MAX_CHARS || delta.includes("\n\n")) {
                flushPending();
                return;
            }
            scheduleFlush();
            return;
        }
        if (event.stream !== "lifecycle") {
            return;
        }
        const phase = (0, string_coerce_js_1.normalizeOptionalString)(event.data?.phase);
        logEvent("lifecycle", { phase: phase ?? "unknown", data: event.data });
        if (phase === "end") {
            flushPending();
            const startedAt = toFiniteNumber(event.data?.startedAt);
            const endedAt = toFiniteNumber(event.data?.endedAt);
            const durationMs = startedAt != null && endedAt != null && endedAt >= startedAt
                ? endedAt - startedAt
                : undefined;
            if (durationMs != null) {
                emit(`${relayLabel} run completed in ${Math.max(1, Math.round(durationMs / 1000))}s.`, `${contextPrefix}:done`);
            }
            else {
                emit(`${relayLabel} run completed.`, `${contextPrefix}:done`);
            }
            dispose();
            return;
        }
        if (phase === "error") {
            flushPending();
            const errorText = (0, string_coerce_js_1.normalizeOptionalString)(event.data?.error);
            if (errorText) {
                emit(`${relayLabel} run failed: ${errorText}`, `${contextPrefix}:error`);
            }
            else {
                emit(`${relayLabel} run failed.`, `${contextPrefix}:error`);
            }
            dispose();
        }
    });
    const dispose = () => {
        if (disposed) {
            return;
        }
        disposed = true;
        clearFlushTimer();
        clearRelayLifetimeTimer();
        flushLogBuffer();
        clearInterval(noOutputWatcherTimer);
        unsubscribe();
    };
    return {
        dispose,
        notifyStarted: emitStartNotice,
    };
}
