"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultAcpSessionStore = void 0;
exports.createInMemorySessionStore = createInMemorySessionStore;
const node_crypto_1 = require("node:crypto");
const DEFAULT_MAX_SESSIONS = 5000;
const DEFAULT_IDLE_TTL_MS = 24 * 60 * 60 * 1000;
function createInMemorySessionStore(options = {}) {
    const maxSessions = Math.max(1, options.maxSessions ?? DEFAULT_MAX_SESSIONS);
    const idleTtlMs = Math.max(1000, options.idleTtlMs ?? DEFAULT_IDLE_TTL_MS);
    const now = options.now ?? Date.now;
    const sessions = new Map();
    const runIdToSessionId = new Map();
    const touchSession = (session, nowMs) => {
        session.lastTouchedAt = nowMs;
    };
    const removeSession = (sessionId) => {
        const session = sessions.get(sessionId);
        if (!session) {
            return false;
        }
        if (session.activeRunId) {
            runIdToSessionId.delete(session.activeRunId);
        }
        session.abortController?.abort();
        sessions.delete(sessionId);
        return true;
    };
    const reapIdleSessions = (nowMs) => {
        const idleBefore = nowMs - idleTtlMs;
        for (const [sessionId, session] of sessions.entries()) {
            if (session.activeRunId || session.abortController) {
                continue;
            }
            if (session.lastTouchedAt > idleBefore) {
                continue;
            }
            removeSession(sessionId);
        }
    };
    const evictOldestIdleSession = () => {
        let oldestSessionId = null;
        let oldestLastTouchedAt = Number.POSITIVE_INFINITY;
        for (const [sessionId, session] of sessions.entries()) {
            if (session.activeRunId || session.abortController) {
                continue;
            }
            if (session.lastTouchedAt >= oldestLastTouchedAt) {
                continue;
            }
            oldestLastTouchedAt = session.lastTouchedAt;
            oldestSessionId = sessionId;
        }
        if (!oldestSessionId) {
            return false;
        }
        return removeSession(oldestSessionId);
    };
    const createSession = (params) => {
        const nowMs = now();
        const sessionId = params.sessionId ?? (0, node_crypto_1.randomUUID)();
        const existingSession = sessions.get(sessionId);
        if (existingSession) {
            existingSession.sessionKey = params.sessionKey;
            existingSession.cwd = params.cwd;
            touchSession(existingSession, nowMs);
            return existingSession;
        }
        reapIdleSessions(nowMs);
        if (sessions.size >= maxSessions && !evictOldestIdleSession()) {
            throw new Error(`ACP session limit reached (max ${maxSessions}). Close idle ACP clients and retry.`);
        }
        const session = {
            sessionId,
            sessionKey: params.sessionKey,
            cwd: params.cwd,
            createdAt: nowMs,
            lastTouchedAt: nowMs,
            abortController: null,
            activeRunId: null,
        };
        sessions.set(sessionId, session);
        return session;
    };
    const hasSession = (sessionId) => sessions.has(sessionId);
    const getSession = (sessionId) => {
        const session = sessions.get(sessionId);
        if (session) {
            touchSession(session, now());
        }
        return session;
    };
    const getSessionByRunId = (runId) => {
        const sessionId = runIdToSessionId.get(runId);
        if (!sessionId) {
            return undefined;
        }
        const session = sessions.get(sessionId);
        if (session) {
            touchSession(session, now());
        }
        return session;
    };
    const setActiveRun = (sessionId, runId, abortController) => {
        const session = sessions.get(sessionId);
        if (!session) {
            return;
        }
        session.activeRunId = runId;
        session.abortController = abortController;
        runIdToSessionId.set(runId, sessionId);
        touchSession(session, now());
    };
    const clearActiveRun = (sessionId) => {
        const session = sessions.get(sessionId);
        if (!session) {
            return;
        }
        if (session.activeRunId) {
            runIdToSessionId.delete(session.activeRunId);
        }
        session.activeRunId = null;
        session.abortController = null;
        touchSession(session, now());
    };
    const cancelActiveRun = (sessionId) => {
        const session = sessions.get(sessionId);
        if (!session?.abortController) {
            return false;
        }
        session.abortController.abort();
        if (session.activeRunId) {
            runIdToSessionId.delete(session.activeRunId);
        }
        session.abortController = null;
        session.activeRunId = null;
        touchSession(session, now());
        return true;
    };
    const clearAllSessionsForTest = () => {
        for (const session of sessions.values()) {
            session.abortController?.abort();
        }
        sessions.clear();
        runIdToSessionId.clear();
    };
    return {
        createSession,
        hasSession,
        getSession,
        getSessionByRunId,
        setActiveRun,
        clearActiveRun,
        cancelActiveRun,
        clearAllSessionsForTest,
    };
}
exports.defaultAcpSessionStore = createInMemorySessionStore();
