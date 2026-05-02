"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSessionHistoryHttpRequest = handleSessionHistoryHttpRequest;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const config_js_1 = require("../config/config.js");
const sessions_js_1 = require("../config/sessions.js");
const transcript_events_js_1 = require("../sessions/transcript-events.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const http_common_js_1 = require("./http-common.js");
const http_utils_js_1 = require("./http-utils.js");
const method_scopes_js_1 = require("./method-scopes.js");
const chat_js_1 = require("./server-methods/chat.js");
const session_history_state_js_1 = require("./session-history-state.js");
const session_utils_js_1 = require("./session-utils.js");
const MAX_SESSION_HISTORY_LIMIT = 1000;
function resolveSessionHistoryPath(req) {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    const match = url.pathname.match(/^\/sessions\/([^/]+)\/history$/);
    if (!match) {
        return null;
    }
    try {
        return (0, string_coerce_js_1.normalizeOptionalString)(decodeURIComponent(match[1] ?? "")) ?? null;
    }
    catch {
        return "";
    }
}
function shouldStreamSse(req) {
    const accept = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, http_utils_js_1.getHeader)(req, "accept"));
    return accept.includes("text/event-stream");
}
function getRequestUrl(req) {
    return new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
}
function resolveLimit(req) {
    const raw = getRequestUrl(req).searchParams.get("limit");
    if (raw == null || raw.trim() === "") {
        return undefined;
    }
    const value = Number.parseInt(raw, 10);
    if (!Number.isFinite(value) || value < 1) {
        return 1;
    }
    return Math.min(MAX_SESSION_HISTORY_LIMIT, Math.max(1, value));
}
function canonicalizePath(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    const resolved = node_path_1.default.resolve(trimmed);
    try {
        return node_fs_1.default.realpathSync(resolved);
    }
    catch {
        return resolved;
    }
}
function sseWrite(res, event, payload) {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
}
async function handleSessionHistoryHttpRequest(req, res, opts) {
    const sessionKey = resolveSessionHistoryPath(req);
    if (sessionKey === null) {
        return false;
    }
    if (!sessionKey) {
        (0, http_common_js_1.sendInvalidRequest)(res, "invalid session key");
        return true;
    }
    if (req.method !== "GET") {
        (0, http_common_js_1.sendMethodNotAllowed)(res, "GET");
        return true;
    }
    const cfg = (0, config_js_1.loadConfig)();
    const requestAuth = await (0, http_utils_js_1.authorizeGatewayHttpRequestOrReply)({
        req,
        res,
        auth: opts.auth,
        trustedProxies: opts.trustedProxies ?? cfg.gateway?.trustedProxies,
        allowRealIpFallback: opts.allowRealIpFallback ?? cfg.gateway?.allowRealIpFallback,
        rateLimiter: opts.rateLimiter,
    });
    if (!requestAuth) {
        return true;
    }
    // HTTP callers must declare the same least-privilege operator scopes they
    // intend to use over WS so both transport surfaces enforce the same gate.
    const requestedScopes = (0, http_utils_js_1.resolveTrustedHttpOperatorScopes)(req, requestAuth);
    const scopeAuth = (0, method_scopes_js_1.authorizeOperatorScopesForMethod)("chat.history", requestedScopes);
    if (!scopeAuth.allowed) {
        (0, http_common_js_1.sendJson)(res, 403, {
            ok: false,
            error: {
                type: "forbidden",
                message: `missing scope: ${scopeAuth.missingScope}`,
            },
        });
        return true;
    }
    const target = (0, session_utils_js_1.resolveGatewaySessionStoreTarget)({ cfg, key: sessionKey });
    const store = (0, sessions_js_1.loadSessionStore)(target.storePath);
    const entry = (0, session_utils_js_1.resolveFreshestSessionEntryFromStoreKeys)(store, target.storeKeys);
    if (!entry?.sessionId) {
        (0, http_common_js_1.sendJson)(res, 404, {
            ok: false,
            error: {
                type: "not_found",
                message: `Session not found: ${sessionKey}`,
            },
        });
        return true;
    }
    const limit = resolveLimit(req);
    const cursor = (0, string_coerce_js_1.normalizeOptionalString)(getRequestUrl(req).searchParams.get("cursor"));
    const effectiveMaxChars = typeof cfg.gateway?.webchat?.chatHistoryMaxChars === "number"
        ? cfg.gateway.webchat.chatHistoryMaxChars
        : chat_js_1.DEFAULT_CHAT_HISTORY_TEXT_MAX_CHARS;
    // Read the transcript once and derive both sanitized and raw views from the
    // same snapshot, eliminating the theoretical race window where a concurrent
    // write between two separate reads could cause seq/content divergence.
    const rawSnapshot = entry?.sessionId
        ? (0, session_utils_js_1.readSessionMessages)(entry.sessionId, target.storePath, entry.sessionFile)
        : [];
    const historySnapshot = (0, session_history_state_js_1.buildSessionHistorySnapshot)({
        rawMessages: rawSnapshot,
        maxChars: effectiveMaxChars,
        limit,
        cursor,
    });
    const history = historySnapshot.history;
    if (!shouldStreamSse(req)) {
        (0, http_common_js_1.sendJson)(res, 200, {
            sessionKey: target.canonicalKey,
            ...history,
        });
        return true;
    }
    const transcriptCandidates = entry?.sessionId
        ? new Set((0, session_utils_js_1.resolveSessionTranscriptCandidates)(entry.sessionId, target.storePath, entry.sessionFile, target.agentId)
            .map((candidate) => canonicalizePath(candidate))
            .filter((candidate) => typeof candidate === "string"))
        : new Set();
    let sentHistory = history;
    const sseState = session_history_state_js_1.SessionHistorySseState.fromRawSnapshot({
        target: {
            sessionId: entry.sessionId,
            storePath: target.storePath,
            sessionFile: entry.sessionFile,
        },
        rawMessages: rawSnapshot,
        maxChars: effectiveMaxChars,
        limit,
        cursor,
    });
    sentHistory = sseState.snapshot();
    (0, http_common_js_1.setSseHeaders)(res);
    res.write("retry: 1000\n\n");
    sseWrite(res, "history", {
        sessionKey: target.canonicalKey,
        ...sentHistory,
    });
    const heartbeat = setInterval(() => {
        if (!res.writableEnded) {
            res.write(": keepalive\n\n");
        }
    }, 15000);
    const unsubscribe = (0, transcript_events_js_1.onSessionTranscriptUpdate)((update) => {
        if (res.writableEnded || !entry?.sessionId) {
            return;
        }
        const updatePath = canonicalizePath(update.sessionFile);
        if (!updatePath || !transcriptCandidates.has(updatePath)) {
            return;
        }
        if (update.message !== undefined) {
            if (limit === undefined && cursor === undefined) {
                const nextEvent = sseState.appendInlineMessage({
                    message: update.message,
                    messageId: update.messageId,
                });
                if (!nextEvent) {
                    return;
                }
                sentHistory = sseState.snapshot();
                sseWrite(res, "message", {
                    sessionKey: target.canonicalKey,
                    message: nextEvent.message,
                    ...(typeof update.messageId === "string" ? { messageId: update.messageId } : {}),
                    messageSeq: nextEvent.messageSeq,
                });
                return;
            }
        }
        sentHistory = sseState.refresh();
        sseWrite(res, "history", {
            sessionKey: target.canonicalKey,
            ...sentHistory,
        });
    });
    const cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
    };
    req.on("close", cleanup);
    res.on("close", cleanup);
    res.on("finish", cleanup);
    return true;
}
