"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.readLatestAssistantReplySnapshot = readLatestAssistantReplySnapshot;
exports.readLatestAssistantReply = readLatestAssistantReply;
exports.waitForAgentRun = waitForAgentRun;
exports.waitForAgentRunAndReadUpdatedAssistantReply = waitForAgentRunAndReadUpdatedAssistantReply;
exports.waitForAgentRunsToDrain = waitForAgentRunsToDrain;
const call_js_1 = require("../gateway/call.js");
const errors_js_1 = require("../infra/errors.js");
const chat_history_text_js_1 = require("./tools/chat-history-text.js");
const defaultRunWaitDeps = {
    callGateway: call_js_1.callGateway,
};
let runWaitDeps = defaultRunWaitDeps;
function normalizeAgentWaitResult(status, wait) {
    return {
        status,
        error: typeof wait?.error === "string" ? wait.error : undefined,
        startedAt: typeof wait?.startedAt === "number" ? wait.startedAt : undefined,
        endedAt: typeof wait?.endedAt === "number" ? wait.endedAt : undefined,
    };
}
function normalizePendingRunIds(runIds) {
    const seen = new Set();
    for (const runId of runIds) {
        const normalized = runId.trim();
        if (!normalized || seen.has(normalized)) {
            continue;
        }
        seen.add(normalized);
    }
    return [...seen];
}
function resolveLatestAssistantReplySnapshot(messages) {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
        const candidate = messages[i];
        if (!candidate || typeof candidate !== "object") {
            continue;
        }
        if (candidate.role !== "assistant") {
            continue;
        }
        const text = (0, chat_history_text_js_1.extractAssistantText)(candidate);
        if (!text?.trim()) {
            continue;
        }
        let fingerprint;
        try {
            fingerprint = JSON.stringify(candidate);
        }
        catch {
            fingerprint = text;
        }
        return { text, fingerprint };
    }
    return {};
}
async function readLatestAssistantReplySnapshot(params) {
    const history = await (params.callGateway ?? runWaitDeps.callGateway)({
        method: "chat.history",
        params: { sessionKey: params.sessionKey, limit: params.limit ?? 50 },
    });
    return resolveLatestAssistantReplySnapshot((0, chat_history_text_js_1.stripToolMessages)(Array.isArray(history?.messages) ? history.messages : []));
}
async function readLatestAssistantReply(params) {
    return (await readLatestAssistantReplySnapshot({
        sessionKey: params.sessionKey,
        limit: params.limit,
        callGateway: params.callGateway,
    })).text;
}
async function waitForAgentRun(params) {
    const timeoutMs = Math.max(1, Math.floor(params.timeoutMs));
    try {
        const wait = await (params.callGateway ?? runWaitDeps.callGateway)({
            method: "agent.wait",
            params: {
                runId: params.runId,
                timeoutMs,
            },
            timeoutMs: timeoutMs + 2000,
        });
        if (wait?.status === "timeout") {
            return normalizeAgentWaitResult("timeout", wait);
        }
        if (wait?.status === "pending") {
            return normalizeAgentWaitResult("pending", wait);
        }
        if (wait?.status === "error") {
            return normalizeAgentWaitResult("error", wait);
        }
        return normalizeAgentWaitResult("ok", wait);
    }
    catch (err) {
        const error = (0, errors_js_1.formatErrorMessage)(err);
        return {
            status: error.includes("gateway timeout") ? "timeout" : "error",
            error,
        };
    }
}
async function waitForAgentRunAndReadUpdatedAssistantReply(params) {
    const wait = await waitForAgentRun({
        runId: params.runId,
        timeoutMs: params.timeoutMs,
        callGateway: params.callGateway,
    });
    if (wait.status !== "ok") {
        return wait;
    }
    const latestReply = await readLatestAssistantReplySnapshot({
        sessionKey: params.sessionKey,
        limit: params.limit,
        callGateway: params.callGateway,
    });
    const baselineFingerprint = params.baseline?.fingerprint;
    const replyText = latestReply.text && (!baselineFingerprint || latestReply.fingerprint !== baselineFingerprint)
        ? latestReply.text
        : undefined;
    return {
        status: "ok",
        replyText,
    };
}
async function waitForAgentRunsToDrain(params) {
    const deadlineAtMs = params.deadlineAtMs ?? Date.now() + Math.max(1, Math.floor(params.timeoutMs ?? 0));
    // Runs may finish and spawn more runs, so refresh until no pending IDs remain.
    let pendingRunIds = new Set(normalizePendingRunIds(params.initialPendingRunIds ?? params.getPendingRunIds()));
    while (pendingRunIds.size > 0 && Date.now() < deadlineAtMs) {
        const remainingMs = Math.max(1, deadlineAtMs - Date.now());
        await Promise.allSettled([...pendingRunIds].map((runId) => waitForAgentRun({
            runId,
            timeoutMs: remainingMs,
            callGateway: params.callGateway,
        })));
        pendingRunIds = new Set(normalizePendingRunIds(params.getPendingRunIds()));
    }
    return {
        timedOut: pendingRunIds.size > 0,
        pendingRunIds: [...pendingRunIds],
        deadlineAtMs,
    };
}
exports.__testing = {
    setDepsForTest(overrides) {
        runWaitDeps = overrides
            ? {
                ...defaultRunWaitDeps,
                ...overrides,
            }
            : defaultRunWaitDeps;
    },
};
