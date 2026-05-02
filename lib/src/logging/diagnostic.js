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
exports.logLaneEnqueue = exports.logLaneDequeue = exports.diagnosticLogger = void 0;
exports.resolveStuckSessionWarnMs = resolveStuckSessionWarnMs;
exports.logWebhookReceived = logWebhookReceived;
exports.logWebhookProcessed = logWebhookProcessed;
exports.logWebhookError = logWebhookError;
exports.logMessageQueued = logMessageQueued;
exports.logMessageProcessed = logMessageProcessed;
exports.logSessionStateChange = logSessionStateChange;
exports.logSessionStuck = logSessionStuck;
exports.logRunAttempt = logRunAttempt;
exports.logToolLoopAction = logToolLoopAction;
exports.logActiveRuns = logActiveRuns;
exports.startDiagnosticHeartbeat = startDiagnosticHeartbeat;
exports.stopDiagnosticHeartbeat = stopDiagnosticHeartbeat;
exports.getDiagnosticSessionStateCountForTest = getDiagnosticSessionStateCountForTest;
exports.resetDiagnosticStateForTest = resetDiagnosticStateForTest;
const config_js_1 = require("../config/config.js");
const diagnostic_events_js_1 = require("../infra/diagnostic-events.js");
const diagnostic_runtime_js_1 = require("./diagnostic-runtime.js");
const diagnostic_session_state_js_1 = require("./diagnostic-session-state.js");
var diagnostic_runtime_js_2 = require("./diagnostic-runtime.js");
Object.defineProperty(exports, "diagnosticLogger", { enumerable: true, get: function () { return diagnostic_runtime_js_2.diagnosticLogger; } });
Object.defineProperty(exports, "logLaneDequeue", { enumerable: true, get: function () { return diagnostic_runtime_js_2.logLaneDequeue; } });
Object.defineProperty(exports, "logLaneEnqueue", { enumerable: true, get: function () { return diagnostic_runtime_js_2.logLaneEnqueue; } });
const webhookStats = {
    received: 0,
    processed: 0,
    errors: 0,
    lastReceived: 0,
};
const DEFAULT_STUCK_SESSION_WARN_MS = 120000;
const MIN_STUCK_SESSION_WARN_MS = 1000;
const MAX_STUCK_SESSION_WARN_MS = 24 * 60 * 60 * 1000;
let commandPollBackoffRuntimePromise = null;
function loadCommandPollBackoffRuntime() {
    commandPollBackoffRuntimePromise ?? (commandPollBackoffRuntimePromise = Promise.resolve().then(() => __importStar(require("../agents/command-poll-backoff.runtime.js"))));
    return commandPollBackoffRuntimePromise;
}
function resolveStuckSessionWarnMs(config) {
    const raw = config?.diagnostics?.stuckSessionWarnMs;
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return DEFAULT_STUCK_SESSION_WARN_MS;
    }
    const rounded = Math.floor(raw);
    if (rounded < MIN_STUCK_SESSION_WARN_MS || rounded > MAX_STUCK_SESSION_WARN_MS) {
        return DEFAULT_STUCK_SESSION_WARN_MS;
    }
    return rounded;
}
function logWebhookReceived(params) {
    webhookStats.received += 1;
    webhookStats.lastReceived = Date.now();
    if (diagnostic_runtime_js_1.diagnosticLogger.isEnabled("debug")) {
        diagnostic_runtime_js_1.diagnosticLogger.debug(`webhook received: channel=${params.channel} type=${params.updateType ?? "unknown"} chatId=${params.chatId ?? "unknown"} total=${webhookStats.received}`);
    }
    (0, diagnostic_events_js_1.emitDiagnosticEvent)({
        type: "webhook.received",
        channel: params.channel,
        updateType: params.updateType,
        chatId: params.chatId,
    });
    (0, diagnostic_runtime_js_1.markDiagnosticActivity)();
}
function logWebhookProcessed(params) {
    webhookStats.processed += 1;
    if (diagnostic_runtime_js_1.diagnosticLogger.isEnabled("debug")) {
        diagnostic_runtime_js_1.diagnosticLogger.debug(`webhook processed: channel=${params.channel} type=${params.updateType ?? "unknown"} chatId=${params.chatId ?? "unknown"} duration=${params.durationMs ?? 0}ms processed=${webhookStats.processed}`);
    }
    (0, diagnostic_events_js_1.emitDiagnosticEvent)({
        type: "webhook.processed",
        channel: params.channel,
        updateType: params.updateType,
        chatId: params.chatId,
        durationMs: params.durationMs,
    });
    (0, diagnostic_runtime_js_1.markDiagnosticActivity)();
}
function logWebhookError(params) {
    webhookStats.errors += 1;
    diagnostic_runtime_js_1.diagnosticLogger.error(`webhook error: channel=${params.channel} type=${params.updateType ?? "unknown"} chatId=${params.chatId ?? "unknown"} error="${params.error}" errors=${webhookStats.errors}`);
    (0, diagnostic_events_js_1.emitDiagnosticEvent)({
        type: "webhook.error",
        channel: params.channel,
        updateType: params.updateType,
        chatId: params.chatId,
        error: params.error,
    });
    (0, diagnostic_runtime_js_1.markDiagnosticActivity)();
}
function logMessageQueued(params) {
    const state = (0, diagnostic_session_state_js_1.getDiagnosticSessionState)(params);
    state.queueDepth += 1;
    state.lastActivity = Date.now();
    if (diagnostic_runtime_js_1.diagnosticLogger.isEnabled("debug")) {
        diagnostic_runtime_js_1.diagnosticLogger.debug(`message queued: sessionId=${state.sessionId ?? "unknown"} sessionKey=${state.sessionKey ?? "unknown"} source=${params.source} queueDepth=${state.queueDepth} sessionState=${state.state}`);
    }
    (0, diagnostic_events_js_1.emitDiagnosticEvent)({
        type: "message.queued",
        sessionId: state.sessionId,
        sessionKey: state.sessionKey,
        channel: params.channel,
        source: params.source,
        queueDepth: state.queueDepth,
    });
    (0, diagnostic_runtime_js_1.markDiagnosticActivity)();
}
function logMessageProcessed(params) {
    const wantsLog = params.outcome === "error" ? diagnostic_runtime_js_1.diagnosticLogger.isEnabled("error") : diagnostic_runtime_js_1.diagnosticLogger.isEnabled("debug");
    if (wantsLog) {
        const payload = `message processed: channel=${params.channel} chatId=${params.chatId ?? "unknown"} messageId=${params.messageId ?? "unknown"} sessionId=${params.sessionId ?? "unknown"} sessionKey=${params.sessionKey ?? "unknown"} outcome=${params.outcome} duration=${params.durationMs ?? 0}ms${params.reason ? ` reason=${params.reason}` : ""}${params.error ? ` error="${params.error}"` : ""}`;
        if (params.outcome === "error") {
            diagnostic_runtime_js_1.diagnosticLogger.error(payload);
        }
        else {
            diagnostic_runtime_js_1.diagnosticLogger.debug(payload);
        }
    }
    (0, diagnostic_events_js_1.emitDiagnosticEvent)({
        type: "message.processed",
        channel: params.channel,
        chatId: params.chatId,
        messageId: params.messageId,
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        durationMs: params.durationMs,
        outcome: params.outcome,
        reason: params.reason,
        error: params.error,
    });
    (0, diagnostic_runtime_js_1.markDiagnosticActivity)();
}
function logSessionStateChange(params) {
    const state = (0, diagnostic_session_state_js_1.getDiagnosticSessionState)(params);
    const isProbeSession = state.sessionId?.startsWith("probe-") ?? false;
    const prevState = state.state;
    state.state = params.state;
    state.lastActivity = Date.now();
    if (params.state === "idle") {
        state.queueDepth = Math.max(0, state.queueDepth - 1);
    }
    if (!isProbeSession && diagnostic_runtime_js_1.diagnosticLogger.isEnabled("debug")) {
        diagnostic_runtime_js_1.diagnosticLogger.debug(`session state: sessionId=${state.sessionId ?? "unknown"} sessionKey=${state.sessionKey ?? "unknown"} prev=${prevState} new=${params.state} reason="${params.reason ?? ""}" queueDepth=${state.queueDepth}`);
    }
    (0, diagnostic_events_js_1.emitDiagnosticEvent)({
        type: "session.state",
        sessionId: state.sessionId,
        sessionKey: state.sessionKey,
        prevState,
        state: params.state,
        reason: params.reason,
        queueDepth: state.queueDepth,
    });
    (0, diagnostic_runtime_js_1.markDiagnosticActivity)();
}
function logSessionStuck(params) {
    const state = (0, diagnostic_session_state_js_1.getDiagnosticSessionState)(params);
    diagnostic_runtime_js_1.diagnosticLogger.warn(`stuck session: sessionId=${state.sessionId ?? "unknown"} sessionKey=${state.sessionKey ?? "unknown"} state=${params.state} age=${Math.round(params.ageMs / 1000)}s queueDepth=${state.queueDepth}`);
    (0, diagnostic_events_js_1.emitDiagnosticEvent)({
        type: "session.stuck",
        sessionId: state.sessionId,
        sessionKey: state.sessionKey,
        state: params.state,
        ageMs: params.ageMs,
        queueDepth: state.queueDepth,
    });
    (0, diagnostic_runtime_js_1.markDiagnosticActivity)();
}
function logRunAttempt(params) {
    diagnostic_runtime_js_1.diagnosticLogger.debug(`run attempt: sessionId=${params.sessionId ?? "unknown"} sessionKey=${params.sessionKey ?? "unknown"} runId=${params.runId} attempt=${params.attempt}`);
    (0, diagnostic_events_js_1.emitDiagnosticEvent)({
        type: "run.attempt",
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        runId: params.runId,
        attempt: params.attempt,
    });
    (0, diagnostic_runtime_js_1.markDiagnosticActivity)();
}
function logToolLoopAction(params) {
    const payload = `tool loop: sessionId=${params.sessionId ?? "unknown"} sessionKey=${params.sessionKey ?? "unknown"} tool=${params.toolName} level=${params.level} action=${params.action} detector=${params.detector} count=${params.count}${params.pairedToolName ? ` pairedTool=${params.pairedToolName}` : ""} message="${params.message}"`;
    if (params.level === "critical") {
        diagnostic_runtime_js_1.diagnosticLogger.error(payload);
    }
    else {
        diagnostic_runtime_js_1.diagnosticLogger.warn(payload);
    }
    (0, diagnostic_events_js_1.emitDiagnosticEvent)({
        type: "tool.loop",
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        toolName: params.toolName,
        level: params.level,
        action: params.action,
        detector: params.detector,
        count: params.count,
        message: params.message,
        pairedToolName: params.pairedToolName,
    });
    (0, diagnostic_runtime_js_1.markDiagnosticActivity)();
}
function logActiveRuns() {
    const activeSessions = Array.from(diagnostic_session_state_js_1.diagnosticSessionStates.entries())
        .filter(([, s]) => s.state === "processing")
        .map(([id, s]) => `${id}(q=${s.queueDepth},age=${Math.round((Date.now() - s.lastActivity) / 1000)}s)`);
    diagnostic_runtime_js_1.diagnosticLogger.debug(`active runs: count=${activeSessions.length} sessions=[${activeSessions.join(", ")}]`);
    (0, diagnostic_runtime_js_1.markDiagnosticActivity)();
}
let heartbeatInterval = null;
function startDiagnosticHeartbeat(config, opts) {
    if (heartbeatInterval) {
        return;
    }
    heartbeatInterval = setInterval(() => {
        let heartbeatConfig = config;
        if (!heartbeatConfig) {
            try {
                heartbeatConfig = (opts?.getConfig ?? config_js_1.getRuntimeConfig)();
            }
            catch {
                heartbeatConfig = undefined;
            }
        }
        const stuckSessionWarnMs = resolveStuckSessionWarnMs(heartbeatConfig);
        const now = Date.now();
        (0, diagnostic_session_state_js_1.pruneDiagnosticSessionStates)(now, true);
        const activeCount = Array.from(diagnostic_session_state_js_1.diagnosticSessionStates.values()).filter((s) => s.state === "processing").length;
        const waitingCount = Array.from(diagnostic_session_state_js_1.diagnosticSessionStates.values()).filter((s) => s.state === "waiting").length;
        const totalQueued = Array.from(diagnostic_session_state_js_1.diagnosticSessionStates.values()).reduce((sum, s) => sum + s.queueDepth, 0);
        const hasActivity = (0, diagnostic_runtime_js_1.getLastDiagnosticActivityAt)() > 0 ||
            webhookStats.received > 0 ||
            activeCount > 0 ||
            waitingCount > 0 ||
            totalQueued > 0;
        if (!hasActivity) {
            return;
        }
        if (now - (0, diagnostic_runtime_js_1.getLastDiagnosticActivityAt)() > 120000 && activeCount === 0 && waitingCount === 0) {
            return;
        }
        diagnostic_runtime_js_1.diagnosticLogger.debug(`heartbeat: webhooks=${webhookStats.received}/${webhookStats.processed}/${webhookStats.errors} active=${activeCount} waiting=${waitingCount} queued=${totalQueued}`);
        (0, diagnostic_events_js_1.emitDiagnosticEvent)({
            type: "diagnostic.heartbeat",
            webhooks: {
                received: webhookStats.received,
                processed: webhookStats.processed,
                errors: webhookStats.errors,
            },
            active: activeCount,
            waiting: waitingCount,
            queued: totalQueued,
        });
        void loadCommandPollBackoffRuntime()
            .then(({ pruneStaleCommandPolls }) => {
            for (const [, state] of diagnostic_session_state_js_1.diagnosticSessionStates) {
                pruneStaleCommandPolls(state);
            }
        })
            .catch((err) => {
            diagnostic_runtime_js_1.diagnosticLogger.debug(`command-poll-backoff prune failed: ${String(err)}`);
        });
        for (const [, state] of diagnostic_session_state_js_1.diagnosticSessionStates) {
            const ageMs = now - state.lastActivity;
            if (state.state === "processing" && ageMs > stuckSessionWarnMs) {
                logSessionStuck({
                    sessionId: state.sessionId,
                    sessionKey: state.sessionKey,
                    state: state.state,
                    ageMs,
                });
            }
        }
    }, 30000);
    heartbeatInterval.unref?.();
}
function stopDiagnosticHeartbeat() {
    if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
    }
}
function getDiagnosticSessionStateCountForTest() {
    return (0, diagnostic_session_state_js_1.getDiagnosticSessionStateCountForTest)();
}
function resetDiagnosticStateForTest() {
    (0, diagnostic_session_state_js_1.resetDiagnosticSessionStateForTest)();
    (0, diagnostic_runtime_js_1.resetDiagnosticActivityForTest)();
    webhookStats.received = 0;
    webhookStats.processed = 0;
    webhookStats.errors = 0;
    webhookStats.lastReceived = 0;
    stopDiagnosticHeartbeat();
}
