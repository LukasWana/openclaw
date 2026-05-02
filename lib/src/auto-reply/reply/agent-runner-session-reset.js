"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setAgentRunnerSessionResetTestDeps = setAgentRunnerSessionResetTestDeps;
exports.resetReplyRunSession = resetReplyRunSession;
const node_fs_1 = __importDefault(require("node:fs"));
const sessions_js_1 = require("../../config/sessions.js");
const secure_random_js_1 = require("../../infra/secure-random.js");
const runtime_js_1 = require("../../runtime.js");
const queue_js_1 = require("./queue.js");
const deps = {
    generateSecureUuid: secure_random_js_1.generateSecureUuid,
    updateSessionStore: sessions_js_1.updateSessionStore,
    refreshQueuedFollowupSession: queue_js_1.refreshQueuedFollowupSession,
    error: (message) => runtime_js_1.defaultRuntime.error(message),
};
function setAgentRunnerSessionResetTestDeps(overrides) {
    Object.assign(deps, {
        generateSecureUuid: secure_random_js_1.generateSecureUuid,
        updateSessionStore: sessions_js_1.updateSessionStore,
        refreshQueuedFollowupSession: queue_js_1.refreshQueuedFollowupSession,
        error: (message) => runtime_js_1.defaultRuntime.error(message),
        ...overrides,
    });
}
async function resetReplyRunSession(params) {
    if (!params.sessionKey || !params.activeSessionStore || !params.storePath) {
        return false;
    }
    const prevEntry = params.activeSessionStore[params.sessionKey] ?? params.activeSessionEntry;
    if (!prevEntry) {
        return false;
    }
    const prevSessionId = params.options.cleanupTranscripts ? prevEntry.sessionId : undefined;
    const nextSessionId = deps.generateSecureUuid();
    const nextEntry = {
        ...prevEntry,
        sessionId: nextSessionId,
        updatedAt: Date.now(),
        systemSent: false,
        abortedLastRun: false,
        modelProvider: undefined,
        model: undefined,
        inputTokens: undefined,
        outputTokens: undefined,
        totalTokens: undefined,
        totalTokensFresh: false,
        estimatedCostUsd: undefined,
        cacheRead: undefined,
        cacheWrite: undefined,
        contextTokens: undefined,
        systemPromptReport: undefined,
        fallbackNoticeSelectedModel: undefined,
        fallbackNoticeActiveModel: undefined,
        fallbackNoticeReason: undefined,
    };
    const agentId = (0, sessions_js_1.resolveAgentIdFromSessionKey)(params.sessionKey);
    const nextSessionFile = (0, sessions_js_1.resolveSessionTranscriptPath)(nextSessionId, agentId, params.messageThreadId);
    nextEntry.sessionFile = nextSessionFile;
    params.activeSessionStore[params.sessionKey] = nextEntry;
    try {
        await deps.updateSessionStore(params.storePath, (store) => {
            store[params.sessionKey] = nextEntry;
        });
    }
    catch (err) {
        deps.error(`Failed to persist session reset after ${params.options.failureLabel} (${params.sessionKey}): ${String(err)}`);
    }
    params.followupRun.run.sessionId = nextSessionId;
    params.followupRun.run.sessionFile = nextSessionFile;
    deps.refreshQueuedFollowupSession({
        key: params.queueKey,
        previousSessionId: prevEntry.sessionId,
        nextSessionId,
        nextSessionFile,
    });
    params.onActiveSessionEntry(nextEntry);
    params.onNewSession(nextSessionId, nextSessionFile);
    deps.error(params.options.buildLogMessage(nextSessionId));
    if (params.options.cleanupTranscripts && prevSessionId) {
        const transcriptCandidates = new Set();
        const resolved = (0, sessions_js_1.resolveSessionFilePath)(prevSessionId, prevEntry, (0, sessions_js_1.resolveSessionFilePathOptions)({ agentId, storePath: params.storePath }));
        if (resolved) {
            transcriptCandidates.add(resolved);
        }
        transcriptCandidates.add((0, sessions_js_1.resolveSessionTranscriptPath)(prevSessionId, agentId));
        for (const candidate of transcriptCandidates) {
            try {
                node_fs_1.default.unlinkSync(candidate);
            }
            catch {
                // Best-effort cleanup.
            }
        }
    }
    return true;
}
