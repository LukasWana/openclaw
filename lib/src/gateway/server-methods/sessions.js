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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sessionsHandlers = void 0;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const runs_js_1 = require("../../agents/pi-embedded-runner/runs.js");
const pi_embedded_js_1 = require("../../agents/pi-embedded.js");
const cleanup_js_1 = require("../../auto-reply/reply/queue/cleanup.js");
const thinking_js_1 = require("../../auto-reply/thinking.js");
const config_js_1 = require("../../config/config.js");
const sessions_js_1 = require("../../config/sessions.js");
const internal_hooks_js_1 = require("../../hooks/internal-hooks.js");
const errors_js_1 = require("../../infra/errors.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const client_info_js_1 = require("../protocol/client-info.js");
const index_js_1 = require("../protocol/index.js");
const session_compaction_checkpoints_js_1 = require("../session-compaction-checkpoints.js");
const session_subagent_reactivation_js_1 = require("../session-subagent-reactivation.js");
const session_utils_js_1 = require("../session-utils.js");
const sessions_patch_js_1 = require("../sessions-patch.js");
const sessions_resolve_js_1 = require("../sessions-resolve.js");
const chat_js_1 = require("./chat.js");
const validation_js_1 = require("./validation.js");
function requireSessionKey(key, respond) {
    const raw = typeof key === "string"
        ? key
        : typeof key === "number"
            ? String(key)
            : typeof key === "bigint"
                ? String(key)
                : "";
    const normalized = (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "";
    if (!normalized) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "key required"));
        return null;
    }
    return normalized;
}
function resolveGatewaySessionTargetFromKey(key) {
    const cfg = (0, config_js_1.loadConfig)();
    const target = (0, session_utils_js_1.resolveGatewaySessionStoreTarget)({ cfg, key });
    return { cfg, target, storePath: target.storePath };
}
function resolveOptionalInitialSessionMessage(params) {
    if (typeof params.task === "string" && params.task.trim()) {
        return params.task;
    }
    if (typeof params.message === "string" && params.message.trim()) {
        return params.message;
    }
    return undefined;
}
function shouldAttachPendingMessageSeq(params) {
    if (params.cached) {
        return false;
    }
    const status = params.payload && typeof params.payload === "object"
        ? params.payload.status
        : undefined;
    return status === "started";
}
function emitSessionsChanged(context, payload) {
    const connIds = context.getSessionEventSubscriberConnIds();
    if (connIds.size === 0) {
        return;
    }
    const sessionRow = payload.sessionKey ? (0, session_utils_js_1.loadGatewaySessionRow)(payload.sessionKey) : null;
    context.broadcastToConnIds("sessions.changed", {
        ...payload,
        ts: Date.now(),
        ...(sessionRow
            ? {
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
                label: sessionRow.label,
                displayName: sessionRow.displayName,
                deliveryContext: sessionRow.deliveryContext,
                parentSessionKey: sessionRow.parentSessionKey,
                childSessions: sessionRow.childSessions,
                thinkingLevel: sessionRow.thinkingLevel,
                fastMode: sessionRow.fastMode,
                verboseLevel: sessionRow.verboseLevel,
                traceLevel: sessionRow.traceLevel,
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
            }
            : {}),
    }, connIds, { dropIfSlow: true });
}
function rejectWebchatSessionMutation(params) {
    if (!params.client?.connect || !params.isWebchatConnect(params.client.connect)) {
        return false;
    }
    if (params.client.connect.client.id === client_info_js_1.GATEWAY_CLIENT_IDS.CONTROL_UI) {
        return false;
    }
    params.respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `webchat clients cannot ${params.action} sessions; use chat.send for session-scoped updates`));
    return true;
}
function buildDashboardSessionKey(agentId) {
    return `agent:${agentId}:dashboard:${(0, node_crypto_1.randomUUID)()}`;
}
function cloneCheckpointSessionEntry(params) {
    return {
        ...params.currentEntry,
        sessionId: params.nextSessionId,
        sessionFile: params.nextSessionFile,
        updatedAt: Date.now(),
        systemSent: false,
        abortedLastRun: false,
        startedAt: undefined,
        endedAt: undefined,
        runtimeMs: undefined,
        status: undefined,
        inputTokens: undefined,
        outputTokens: undefined,
        cacheRead: undefined,
        cacheWrite: undefined,
        estimatedCostUsd: undefined,
        totalTokens: typeof params.totalTokens === "number" && Number.isFinite(params.totalTokens)
            ? params.totalTokens
            : undefined,
        totalTokensFresh: typeof params.totalTokens === "number" && Number.isFinite(params.totalTokens)
            ? true
            : undefined,
        label: params.label ?? params.currentEntry.label,
        parentSessionKey: params.parentSessionKey ?? params.currentEntry.parentSessionKey,
        compactionCheckpoints: params.preserveCompactionCheckpoints
            ? params.currentEntry.compactionCheckpoints
            : undefined,
    };
}
function ensureSessionTranscriptFile(params) {
    try {
        const transcriptPath = (0, sessions_js_1.resolveSessionFilePath)(params.sessionId, params.sessionFile ? { sessionFile: params.sessionFile } : undefined, (0, sessions_js_1.resolveSessionFilePathOptions)({
            storePath: params.storePath,
            agentId: params.agentId,
        }));
        if (!node_fs_1.default.existsSync(transcriptPath)) {
            node_fs_1.default.mkdirSync(node_path_1.default.dirname(transcriptPath), { recursive: true });
            const header = {
                type: "session",
                version: pi_coding_agent_1.CURRENT_SESSION_VERSION,
                id: params.sessionId,
                timestamp: new Date().toISOString(),
                cwd: process.cwd(),
            };
            node_fs_1.default.writeFileSync(transcriptPath, `${JSON.stringify(header)}\n`, {
                encoding: "utf-8",
                mode: 0o600,
            });
        }
        return { ok: true, transcriptPath };
    }
    catch (err) {
        return {
            ok: false,
            error: (0, errors_js_1.formatErrorMessage)(err),
        };
    }
}
function resolveAbortSessionKey(params) {
    const activeRunKey = typeof params.runId === "string"
        ? params.context.chatAbortControllers.get(params.runId)?.sessionKey
        : undefined;
    if (activeRunKey) {
        return activeRunKey;
    }
    for (const active of params.context.chatAbortControllers.values()) {
        if (active.sessionKey === params.canonicalKey) {
            return params.canonicalKey;
        }
        if (active.sessionKey === params.requestedKey) {
            return params.requestedKey;
        }
    }
    return params.requestedKey;
}
function hasTrackedActiveSessionRun(params) {
    for (const active of params.context.chatAbortControllers.values()) {
        if (active.sessionKey === params.canonicalKey || active.sessionKey === params.requestedKey) {
            return true;
        }
    }
    return false;
}
async function interruptSessionRunIfActive(params) {
    const hasTrackedRun = hasTrackedActiveSessionRun({
        context: params.context,
        requestedKey: params.requestedKey,
        canonicalKey: params.canonicalKey,
    });
    const hasEmbeddedRun = typeof params.sessionId === "string" && params.sessionId
        ? (0, runs_js_1.isEmbeddedPiRunActive)(params.sessionId)
        : false;
    if (!hasTrackedRun && !hasEmbeddedRun) {
        return { interrupted: false };
    }
    if (hasTrackedRun) {
        let abortOk = true;
        let abortError;
        const abortSessionKey = resolveAbortSessionKey({
            context: params.context,
            requestedKey: params.requestedKey,
            canonicalKey: params.canonicalKey,
        });
        await chat_js_1.chatHandlers["chat.abort"]({
            req: params.req,
            params: {
                sessionKey: abortSessionKey,
            },
            respond: (ok, _payload, error) => {
                abortOk = ok;
                abortError = error;
            },
            context: params.context,
            client: params.client,
            isWebchatConnect: params.isWebchatConnect,
        });
        if (!abortOk) {
            return {
                interrupted: true,
                error: abortError ?? (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "failed to interrupt active session"),
            };
        }
    }
    if (hasEmbeddedRun && params.sessionId) {
        (0, runs_js_1.abortEmbeddedPiRun)(params.sessionId);
    }
    (0, cleanup_js_1.clearSessionQueues)([params.requestedKey, params.canonicalKey, params.sessionId]);
    if (hasEmbeddedRun && params.sessionId) {
        const ended = await (0, runs_js_1.waitForEmbeddedPiRunEnd)(params.sessionId, 15000);
        if (!ended) {
            return {
                interrupted: true,
                error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, `Session ${params.requestedKey} is still active; try again in a moment.`),
            };
        }
    }
    return { interrupted: true };
}
async function handleSessionSend(params) {
    if (!(0, validation_js_1.assertValidParams)(params.params, index_js_1.validateSessionsSendParams, params.method, params.respond)) {
        return;
    }
    const p = params.params;
    const key = requireSessionKey(p.key, params.respond);
    if (!key) {
        return;
    }
    const { entry, canonicalKey, storePath } = (0, session_utils_js_1.loadSessionEntry)(key);
    if (!entry?.sessionId) {
        params.respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `session not found: ${key}`));
        return;
    }
    let interruptedActiveRun = false;
    if (params.interruptIfActive) {
        const interruptResult = await interruptSessionRunIfActive({
            req: params.req,
            context: params.context,
            client: params.client,
            isWebchatConnect: params.isWebchatConnect,
            requestedKey: key,
            canonicalKey,
            sessionId: entry.sessionId,
        });
        if (interruptResult.error) {
            params.respond(false, undefined, interruptResult.error);
            return;
        }
        interruptedActiveRun = interruptResult.interrupted;
    }
    const messageSeq = (0, session_utils_js_1.readSessionMessages)(entry.sessionId, storePath, entry.sessionFile).length + 1;
    let sendAcked = false;
    let sendPayload;
    let sendCached = false;
    let startedRunId;
    const rawIdempotencyKey = p.idempotencyKey;
    const idempotencyKey = typeof rawIdempotencyKey === "string" && rawIdempotencyKey.trim()
        ? rawIdempotencyKey.trim()
        : (0, node_crypto_1.randomUUID)();
    await chat_js_1.chatHandlers["chat.send"]({
        req: params.req,
        params: {
            sessionKey: canonicalKey,
            message: p.message,
            thinking: p.thinking,
            attachments: p.attachments,
            timeoutMs: p.timeoutMs,
            idempotencyKey,
        },
        respond: (ok, payload, error, meta) => {
            sendAcked = ok;
            sendPayload = payload;
            sendCached = meta?.cached === true;
            startedRunId =
                payload &&
                    typeof payload === "object" &&
                    typeof payload.runId === "string"
                    ? payload.runId
                    : undefined;
            if (ok && shouldAttachPendingMessageSeq({ payload, cached: meta?.cached === true })) {
                params.respond(true, {
                    ...(payload && typeof payload === "object" ? payload : {}),
                    messageSeq,
                    ...(interruptedActiveRun ? { interruptedActiveRun: true } : {}),
                }, undefined, meta);
                return;
            }
            params.respond(ok, ok && payload && typeof payload === "object"
                ? {
                    ...payload,
                    ...(interruptedActiveRun ? { interruptedActiveRun: true } : {}),
                }
                : payload, error, meta);
        },
        context: params.context,
        client: params.client,
        isWebchatConnect: params.isWebchatConnect,
    });
    if (sendAcked) {
        if (shouldAttachPendingMessageSeq({ payload: sendPayload, cached: sendCached })) {
            await (0, session_subagent_reactivation_js_1.reactivateCompletedSubagentSession)({
                sessionKey: canonicalKey,
                runId: startedRunId,
            });
        }
        emitSessionsChanged(params.context, {
            sessionKey: canonicalKey,
            reason: interruptedActiveRun ? "steer" : "send",
        });
    }
}
exports.sessionsHandlers = {
    "sessions.list": ({ params, respond }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsListParams, "sessions.list", respond)) {
            return;
        }
        const p = params;
        const cfg = (0, config_js_1.loadConfig)();
        const { storePath, store } = (0, session_utils_js_1.loadCombinedSessionStoreForGateway)(cfg);
        const result = (0, session_utils_js_1.listSessionsFromStore)({
            cfg,
            storePath,
            store,
            opts: p,
        });
        respond(true, result, undefined);
    },
    "sessions.subscribe": ({ client, context, respond }) => {
        const connId = client?.connId?.trim();
        if (connId) {
            context.subscribeSessionEvents(connId);
        }
        respond(true, { subscribed: Boolean(connId) }, undefined);
    },
    "sessions.unsubscribe": ({ client, context, respond }) => {
        const connId = client?.connId?.trim();
        if (connId) {
            context.unsubscribeSessionEvents(connId);
        }
        respond(true, { subscribed: false }, undefined);
    },
    "sessions.messages.subscribe": ({ params, client, context, respond }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsMessagesSubscribeParams, "sessions.messages.subscribe", respond)) {
            return;
        }
        const connId = client?.connId?.trim();
        const key = requireSessionKey(params.key, respond);
        if (!key) {
            return;
        }
        const { canonicalKey } = (0, session_utils_js_1.loadSessionEntry)(key);
        if (connId) {
            context.subscribeSessionMessageEvents(connId, canonicalKey);
            respond(true, { subscribed: true, key: canonicalKey }, undefined);
            return;
        }
        respond(true, { subscribed: false, key: canonicalKey }, undefined);
    },
    "sessions.messages.unsubscribe": ({ params, client, context, respond }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsMessagesUnsubscribeParams, "sessions.messages.unsubscribe", respond)) {
            return;
        }
        const connId = client?.connId?.trim();
        const key = requireSessionKey(params.key, respond);
        if (!key) {
            return;
        }
        const { canonicalKey } = (0, session_utils_js_1.loadSessionEntry)(key);
        if (connId) {
            context.unsubscribeSessionMessageEvents(connId, canonicalKey);
        }
        respond(true, { subscribed: false, key: canonicalKey }, undefined);
    },
    "sessions.preview": ({ params, respond }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsPreviewParams, "sessions.preview", respond)) {
            return;
        }
        const p = params;
        const keysRaw = Array.isArray(p.keys) ? p.keys : [];
        const keys = keysRaw
            .map((key) => (0, string_coerce_js_1.normalizeOptionalString)(key ?? ""))
            .filter((key) => Boolean(key))
            .slice(0, 64);
        const limit = typeof p.limit === "number" && Number.isFinite(p.limit) ? Math.max(1, p.limit) : 12;
        const maxChars = typeof p.maxChars === "number" && Number.isFinite(p.maxChars)
            ? Math.max(20, p.maxChars)
            : 240;
        if (keys.length === 0) {
            respond(true, { ts: Date.now(), previews: [] }, undefined);
            return;
        }
        const cfg = (0, config_js_1.loadConfig)();
        const storeCache = new Map();
        const previews = [];
        for (const key of keys) {
            try {
                const storeTarget = (0, session_utils_js_1.resolveGatewaySessionStoreTarget)({ cfg, key, scanLegacyKeys: false });
                const store = storeCache.get(storeTarget.storePath) ?? (0, sessions_js_1.loadSessionStore)(storeTarget.storePath);
                storeCache.set(storeTarget.storePath, store);
                const target = (0, session_utils_js_1.resolveGatewaySessionStoreTarget)({
                    cfg,
                    key,
                    store,
                });
                const entry = (0, session_utils_js_1.resolveFreshestSessionEntryFromStoreKeys)(store, target.storeKeys);
                if (!entry?.sessionId) {
                    previews.push({ key, status: "missing", items: [] });
                    continue;
                }
                const items = (0, session_utils_js_1.readSessionPreviewItemsFromTranscript)(entry.sessionId, target.storePath, entry.sessionFile, target.agentId, limit, maxChars);
                previews.push({
                    key,
                    status: items.length > 0 ? "ok" : "empty",
                    items,
                });
            }
            catch {
                previews.push({ key, status: "error", items: [] });
            }
        }
        respond(true, { ts: Date.now(), previews }, undefined);
    },
    "sessions.resolve": async ({ params, respond }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsResolveParams, "sessions.resolve", respond)) {
            return;
        }
        const p = params;
        const cfg = (0, config_js_1.loadConfig)();
        const resolved = await (0, sessions_resolve_js_1.resolveSessionKeyFromResolveParams)({ cfg, p });
        if (!resolved.ok) {
            respond(false, undefined, resolved.error);
            return;
        }
        respond(true, { ok: true, key: resolved.key }, undefined);
    },
    "sessions.compaction.list": ({ params, respond }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsCompactionListParams, "sessions.compaction.list", respond)) {
            return;
        }
        const key = requireSessionKey(params.key, respond);
        if (!key) {
            return;
        }
        const { entry, canonicalKey } = (0, session_utils_js_1.loadSessionEntry)(key);
        respond(true, {
            ok: true,
            key: canonicalKey,
            checkpoints: (0, session_compaction_checkpoints_js_1.listSessionCompactionCheckpoints)(entry),
        }, undefined);
    },
    "sessions.compaction.get": ({ params, respond }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsCompactionGetParams, "sessions.compaction.get", respond)) {
            return;
        }
        const p = params;
        const key = requireSessionKey(p.key, respond);
        if (!key) {
            return;
        }
        const checkpointId = (0, string_coerce_js_1.normalizeOptionalString)(p.checkpointId) ?? "";
        if (!checkpointId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "checkpointId required"));
            return;
        }
        const { entry, canonicalKey } = (0, session_utils_js_1.loadSessionEntry)(key);
        const checkpoint = (0, session_compaction_checkpoints_js_1.getSessionCompactionCheckpoint)({ entry, checkpointId });
        if (!checkpoint) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `checkpoint not found: ${checkpointId}`));
            return;
        }
        respond(true, {
            ok: true,
            key: canonicalKey,
            checkpoint,
        }, undefined);
    },
    "sessions.create": async ({ req, params, respond, context, client, isWebchatConnect }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsCreateParams, "sessions.create", respond)) {
            return;
        }
        const p = params;
        const cfg = (0, config_js_1.loadConfig)();
        const requestedKey = (0, string_coerce_js_1.normalizeOptionalString)(p.key);
        const agentId = (0, session_key_js_1.normalizeAgentId)((0, string_coerce_js_1.normalizeOptionalString)(p.agentId) ?? (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
        if (requestedKey) {
            const requestedAgentId = (0, session_key_js_1.parseAgentSessionKey)(requestedKey)?.agentId;
            if (requestedAgentId && requestedAgentId !== agentId && (0, string_coerce_js_1.normalizeOptionalString)(p.agentId)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `sessions.create key agent (${requestedAgentId}) does not match agentId (${agentId})`));
                return;
            }
        }
        const parentSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(p.parentSessionKey);
        let canonicalParentSessionKey;
        if (parentSessionKey) {
            const parent = (0, session_utils_js_1.loadSessionEntry)(parentSessionKey);
            if (!parent.entry?.sessionId) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `unknown parent session: ${parentSessionKey}`));
                return;
            }
            canonicalParentSessionKey = parent.canonicalKey;
        }
        const loweredRequestedKey = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(requestedKey);
        const key = requestedKey
            ? loweredRequestedKey === "global" || loweredRequestedKey === "unknown"
                ? loweredRequestedKey
                : (0, session_key_js_1.toAgentStoreSessionKey)({
                    agentId,
                    requestKey: requestedKey,
                    mainKey: cfg.session?.mainKey,
                })
            : buildDashboardSessionKey(agentId);
        const target = (0, session_utils_js_1.resolveGatewaySessionStoreTarget)({ cfg, key });
        const targetAgentId = (0, session_key_js_1.resolveAgentIdFromSessionKey)(target.canonicalKey);
        const created = await (0, sessions_js_1.updateSessionStore)(target.storePath, async (store) => {
            const patched = await (0, sessions_patch_js_1.applySessionsPatchToStore)({
                cfg,
                store,
                storeKey: target.canonicalKey,
                patch: {
                    key: target.canonicalKey,
                    label: (0, string_coerce_js_1.normalizeOptionalString)(p.label),
                    model: (0, string_coerce_js_1.normalizeOptionalString)(p.model),
                },
                loadGatewayModelCatalog: context.loadGatewayModelCatalog,
            });
            if (!patched.ok || !canonicalParentSessionKey) {
                return patched;
            }
            const nextEntry = {
                ...patched.entry,
                parentSessionKey: canonicalParentSessionKey,
            };
            store[target.canonicalKey] = nextEntry;
            return {
                ...patched,
                entry: nextEntry,
            };
        });
        if (!created.ok) {
            respond(false, undefined, created.error);
            return;
        }
        const ensured = ensureSessionTranscriptFile({
            sessionId: created.entry.sessionId,
            storePath: target.storePath,
            sessionFile: created.entry.sessionFile,
            agentId: targetAgentId,
        });
        if (!ensured.ok) {
            await (0, sessions_js_1.updateSessionStore)(target.storePath, (store) => {
                delete store[target.canonicalKey];
            });
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, `failed to create session transcript: ${ensured.error}`));
            return;
        }
        const createdEntry = created.entry.sessionFile === ensured.transcriptPath
            ? created.entry
            : {
                ...created.entry,
                sessionFile: ensured.transcriptPath,
            };
        if (createdEntry !== created.entry) {
            await (0, sessions_js_1.updateSessionStore)(target.storePath, (store) => {
                const existing = store[target.canonicalKey];
                if (existing) {
                    store[target.canonicalKey] = {
                        ...existing,
                        sessionFile: ensured.transcriptPath,
                    };
                }
            });
        }
        const initialMessage = resolveOptionalInitialSessionMessage(p);
        let runPayload;
        let runError;
        let runMeta;
        const messageSeq = initialMessage
            ? (0, session_utils_js_1.readSessionMessages)(createdEntry.sessionId, target.storePath, createdEntry.sessionFile)
                .length + 1
            : undefined;
        if (initialMessage) {
            await chat_js_1.chatHandlers["chat.send"]({
                req,
                params: {
                    sessionKey: target.canonicalKey,
                    message: initialMessage,
                    idempotencyKey: (0, node_crypto_1.randomUUID)(),
                },
                respond: (ok, payload, error, meta) => {
                    if (ok && payload && typeof payload === "object") {
                        runPayload = payload;
                    }
                    else {
                        runError = error;
                    }
                    runMeta = meta;
                },
                context,
                client,
                isWebchatConnect,
            });
        }
        const runStarted = runPayload !== undefined &&
            shouldAttachPendingMessageSeq({
                payload: runPayload,
                cached: runMeta?.cached === true,
            });
        respond(true, {
            ok: true,
            key: target.canonicalKey,
            sessionId: createdEntry.sessionId,
            entry: createdEntry,
            runStarted,
            ...(runPayload ? runPayload : {}),
            ...(runStarted && typeof messageSeq === "number" ? { messageSeq } : {}),
            ...(runError ? { runError } : {}),
        }, undefined);
        emitSessionsChanged(context, {
            sessionKey: target.canonicalKey,
            reason: "create",
        });
        if (runStarted) {
            emitSessionsChanged(context, {
                sessionKey: target.canonicalKey,
                reason: "send",
            });
        }
    },
    "sessions.compaction.branch": async ({ params, respond, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsCompactionBranchParams, "sessions.compaction.branch", respond)) {
            return;
        }
        const p = params;
        const key = requireSessionKey(p.key, respond);
        if (!key) {
            return;
        }
        const checkpointId = typeof p.checkpointId === "string" && p.checkpointId.trim() ? p.checkpointId.trim() : "";
        if (!checkpointId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "checkpointId required"));
            return;
        }
        const loaded = (0, session_utils_js_1.loadSessionEntry)(key);
        const { cfg, entry, canonicalKey } = loaded;
        const target = (0, session_utils_js_1.resolveGatewaySessionStoreTarget)({ cfg, key: canonicalKey });
        if (!entry?.sessionId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `session not found: ${key}`));
            return;
        }
        const checkpoint = (0, session_compaction_checkpoints_js_1.getSessionCompactionCheckpoint)({ entry, checkpointId });
        if (!checkpoint?.preCompaction.sessionFile) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `checkpoint not found: ${checkpointId}`));
            return;
        }
        if (!node_fs_1.default.existsSync(checkpoint.preCompaction.sessionFile)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "checkpoint snapshot transcript is missing"));
            return;
        }
        const snapshotSession = pi_coding_agent_1.SessionManager.open(checkpoint.preCompaction.sessionFile, node_path_1.default.dirname(checkpoint.preCompaction.sessionFile));
        const branchedSession = pi_coding_agent_1.SessionManager.forkFrom(checkpoint.preCompaction.sessionFile, snapshotSession.getCwd(), node_path_1.default.dirname(checkpoint.preCompaction.sessionFile));
        const branchedSessionFile = branchedSession.getSessionFile();
        if (!branchedSessionFile) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "failed to create checkpoint branch transcript"));
            return;
        }
        const nextKey = buildDashboardSessionKey(target.agentId);
        const label = entry.label?.trim() ? `${entry.label.trim()} (checkpoint)` : "Checkpoint branch";
        const nextEntry = cloneCheckpointSessionEntry({
            currentEntry: entry,
            nextSessionId: branchedSession.getSessionId(),
            nextSessionFile: branchedSessionFile,
            label,
            parentSessionKey: canonicalKey,
            totalTokens: checkpoint.tokensBefore,
        });
        await (0, sessions_js_1.updateSessionStore)(target.storePath, (store) => {
            store[nextKey] = nextEntry;
        });
        respond(true, {
            ok: true,
            sourceKey: canonicalKey,
            key: nextKey,
            sessionId: nextEntry.sessionId,
            checkpoint,
            entry: nextEntry,
        }, undefined);
        emitSessionsChanged(context, {
            sessionKey: canonicalKey,
            reason: "checkpoint-branch",
        });
        emitSessionsChanged(context, {
            sessionKey: nextKey,
            reason: "checkpoint-branch",
        });
    },
    "sessions.compaction.restore": async ({ req, params, respond, context, client, isWebchatConnect, }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsCompactionRestoreParams, "sessions.compaction.restore", respond)) {
            return;
        }
        const p = params;
        const key = requireSessionKey(p.key, respond);
        if (!key) {
            return;
        }
        const checkpointId = typeof p.checkpointId === "string" && p.checkpointId.trim() ? p.checkpointId.trim() : "";
        if (!checkpointId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "checkpointId required"));
            return;
        }
        const loaded = (0, session_utils_js_1.loadSessionEntry)(key);
        const { entry, canonicalKey, storePath } = loaded;
        if (!entry?.sessionId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `session not found: ${key}`));
            return;
        }
        const checkpoint = (0, session_compaction_checkpoints_js_1.getSessionCompactionCheckpoint)({ entry, checkpointId });
        if (!checkpoint?.preCompaction.sessionFile) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `checkpoint not found: ${checkpointId}`));
            return;
        }
        if (!node_fs_1.default.existsSync(checkpoint.preCompaction.sessionFile)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "checkpoint snapshot transcript is missing"));
            return;
        }
        const interruptResult = await interruptSessionRunIfActive({
            req,
            context,
            client,
            isWebchatConnect,
            requestedKey: key,
            canonicalKey,
            sessionId: entry.sessionId,
        });
        if (interruptResult.error) {
            respond(false, undefined, interruptResult.error);
            return;
        }
        const snapshotSession = pi_coding_agent_1.SessionManager.open(checkpoint.preCompaction.sessionFile, node_path_1.default.dirname(checkpoint.preCompaction.sessionFile));
        const restoredSession = pi_coding_agent_1.SessionManager.forkFrom(checkpoint.preCompaction.sessionFile, snapshotSession.getCwd(), node_path_1.default.dirname(checkpoint.preCompaction.sessionFile));
        const restoredSessionFile = restoredSession.getSessionFile();
        if (!restoredSessionFile) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "failed to restore checkpoint transcript"));
            return;
        }
        const nextEntry = cloneCheckpointSessionEntry({
            currentEntry: entry,
            nextSessionId: restoredSession.getSessionId(),
            nextSessionFile: restoredSessionFile,
            totalTokens: checkpoint.tokensBefore,
            preserveCompactionCheckpoints: true,
        });
        await (0, sessions_js_1.updateSessionStore)(storePath, (store) => {
            store[canonicalKey] = nextEntry;
        });
        respond(true, {
            ok: true,
            key: canonicalKey,
            sessionId: nextEntry.sessionId,
            checkpoint,
            entry: nextEntry,
        }, undefined);
        emitSessionsChanged(context, {
            sessionKey: canonicalKey,
            reason: "checkpoint-restore",
        });
    },
    "sessions.send": async ({ req, params, respond, context, client, isWebchatConnect }) => {
        await handleSessionSend({
            method: "sessions.send",
            req,
            params,
            respond,
            context,
            client,
            isWebchatConnect,
            interruptIfActive: false,
        });
    },
    "sessions.steer": async ({ req, params, respond, context, client, isWebchatConnect }) => {
        await handleSessionSend({
            method: "sessions.steer",
            req,
            params,
            respond,
            context,
            client,
            isWebchatConnect,
            interruptIfActive: true,
        });
    },
    "sessions.abort": async ({ req, params, respond, context, client, isWebchatConnect }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsAbortParams, "sessions.abort", respond)) {
            return;
        }
        const p = params;
        const key = requireSessionKey(p.key, respond);
        if (!key) {
            return;
        }
        const { canonicalKey } = (0, session_utils_js_1.loadSessionEntry)(key);
        const abortSessionKey = resolveAbortSessionKey({
            context,
            requestedKey: key,
            canonicalKey,
            runId: (0, string_coerce_js_1.readStringValue)(p.runId),
        });
        let abortedRunId = null;
        await chat_js_1.chatHandlers["chat.abort"]({
            req,
            params: {
                sessionKey: abortSessionKey,
                runId: (0, string_coerce_js_1.readStringValue)(p.runId),
            },
            respond: (ok, payload, error, meta) => {
                if (!ok) {
                    respond(ok, payload, error, meta);
                    return;
                }
                const runIds = payload &&
                    typeof payload === "object" &&
                    Array.isArray(payload.runIds)
                    ? payload.runIds.filter((value) => Boolean((0, string_coerce_js_1.normalizeOptionalString)(value)))
                    : [];
                abortedRunId = runIds[0] ?? null;
                respond(true, {
                    ok: true,
                    abortedRunId,
                    status: abortedRunId ? "aborted" : "no-active-run",
                }, undefined, meta);
            },
            context,
            client,
            isWebchatConnect,
        });
        if (abortedRunId) {
            emitSessionsChanged(context, {
                sessionKey: canonicalKey,
                reason: "abort",
            });
        }
    },
    "sessions.patch": async ({ params, respond, context, client, isWebchatConnect }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsPatchParams, "sessions.patch", respond)) {
            return;
        }
        const p = params;
        const key = requireSessionKey(p.key, respond);
        if (!key) {
            return;
        }
        if (rejectWebchatSessionMutation({ action: "patch", client, isWebchatConnect, respond })) {
            return;
        }
        const { cfg, target, storePath } = resolveGatewaySessionTargetFromKey(key);
        const applied = await (0, sessions_js_1.updateSessionStore)(storePath, async (store) => {
            const { primaryKey } = (0, session_utils_js_1.migrateAndPruneGatewaySessionStoreKey)({ cfg, key, store });
            return await (0, sessions_patch_js_1.applySessionsPatchToStore)({
                cfg,
                store,
                storeKey: primaryKey,
                patch: p,
                loadGatewayModelCatalog: context.loadGatewayModelCatalog,
            });
        });
        if (!applied.ok) {
            respond(false, undefined, applied.error);
            return;
        }
        if ((0, internal_hooks_js_1.hasInternalHookListeners)("session", "patch")) {
            const hookContext = structuredClone({
                sessionEntry: applied.entry,
                patch: p,
                cfg,
            });
            const hookEvent = {
                type: "session",
                action: "patch",
                sessionKey: target.canonicalKey ?? key,
                context: hookContext,
                timestamp: new Date(),
                messages: [],
            };
            void (0, internal_hooks_js_1.triggerInternalHook)(hookEvent);
        }
        const parsed = (0, session_key_js_1.parseAgentSessionKey)(target.canonicalKey ?? key);
        const agentId = (0, session_key_js_1.normalizeAgentId)(parsed?.agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
        const resolved = (0, session_utils_js_1.resolveSessionModelRef)(cfg, applied.entry, agentId);
        const result = {
            ok: true,
            path: storePath,
            key: target.canonicalKey,
            entry: applied.entry,
            resolved: {
                modelProvider: resolved.provider,
                model: resolved.model,
            },
        };
        respond(true, result, undefined);
        emitSessionsChanged(context, {
            sessionKey: target.canonicalKey,
            reason: "patch",
        });
    },
    "sessions.reset": async ({ params, respond, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsResetParams, "sessions.reset", respond)) {
            return;
        }
        const p = params;
        const key = requireSessionKey(p.key, respond);
        if (!key) {
            return;
        }
        const reason = p.reason === "new" ? "new" : "reset";
        const { performGatewaySessionReset } = await Promise.resolve().then(() => __importStar(require("./sessions.runtime.js")));
        const result = await performGatewaySessionReset({
            key,
            reason,
            commandSource: "gateway:sessions.reset",
        });
        if (!result.ok) {
            respond(false, undefined, result.error);
            return;
        }
        respond(true, { ok: true, key: result.key, entry: result.entry }, undefined);
        emitSessionsChanged(context, {
            sessionKey: result.key,
            reason,
        });
    },
    "sessions.delete": async ({ params, respond, client, isWebchatConnect, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsDeleteParams, "sessions.delete", respond)) {
            return;
        }
        const p = params;
        const key = requireSessionKey(p.key, respond);
        if (!key) {
            return;
        }
        if (rejectWebchatSessionMutation({ action: "delete", client, isWebchatConnect, respond })) {
            return;
        }
        const { cfg, target, storePath } = resolveGatewaySessionTargetFromKey(key);
        const mainKey = (0, sessions_js_1.resolveMainSessionKey)(cfg);
        if (target.canonicalKey === mainKey) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `Cannot delete the main session (${mainKey}).`));
            return;
        }
        const deleteTranscript = typeof p.deleteTranscript === "boolean" ? p.deleteTranscript : true;
        const { archiveSessionTranscriptsForSessionDetailed, cleanupSessionBeforeMutation, emitGatewaySessionEndPluginHook, emitSessionUnboundLifecycleEvent, } = await Promise.resolve().then(() => __importStar(require("./sessions.runtime.js")));
        const { entry, legacyKey, canonicalKey } = (0, session_utils_js_1.loadSessionEntry)(key);
        const mutationCleanupError = await cleanupSessionBeforeMutation({
            cfg,
            key,
            target,
            entry,
            legacyKey,
            canonicalKey,
            reason: "session-delete",
        });
        if (mutationCleanupError) {
            respond(false, undefined, mutationCleanupError);
            return;
        }
        const sessionId = entry?.sessionId;
        const deleted = await (0, sessions_js_1.updateSessionStore)(storePath, (store) => {
            const { primaryKey } = (0, session_utils_js_1.migrateAndPruneGatewaySessionStoreKey)({ cfg, key, store });
            const hadEntry = Boolean(store[primaryKey]);
            if (hadEntry) {
                delete store[primaryKey];
            }
            return hadEntry;
        });
        const archivedTranscripts = deleted && deleteTranscript
            ? archiveSessionTranscriptsForSessionDetailed({
                sessionId,
                storePath,
                sessionFile: entry?.sessionFile,
                agentId: target.agentId,
                reason: "deleted",
            })
            : [];
        const archived = archivedTranscripts.map((entry) => entry.archivedPath);
        if (deleted) {
            emitGatewaySessionEndPluginHook({
                cfg,
                sessionKey: target.canonicalKey ?? key,
                sessionId,
                storePath,
                sessionFile: entry?.sessionFile,
                agentId: target.agentId,
                reason: "deleted",
                archivedTranscripts,
            });
            const emitLifecycleHooks = p.emitLifecycleHooks !== false;
            await emitSessionUnboundLifecycleEvent({
                targetSessionKey: target.canonicalKey ?? key,
                reason: "session-delete",
                emitHooks: emitLifecycleHooks,
            });
        }
        respond(true, { ok: true, key: target.canonicalKey, deleted, archived }, undefined);
        if (deleted) {
            emitSessionsChanged(context, {
                sessionKey: target.canonicalKey,
                reason: "delete",
            });
        }
    },
    "sessions.get": ({ params, respond }) => {
        const p = params;
        const key = requireSessionKey(p.key ?? p.sessionKey, respond);
        if (!key) {
            return;
        }
        const limit = typeof p.limit === "number" && Number.isFinite(p.limit)
            ? Math.max(1, Math.floor(p.limit))
            : 200;
        const { target, storePath } = resolveGatewaySessionTargetFromKey(key);
        const store = (0, sessions_js_1.loadSessionStore)(storePath);
        const entry = (0, session_utils_js_1.resolveFreshestSessionEntryFromStoreKeys)(store, target.storeKeys);
        if (!entry?.sessionId) {
            respond(true, { messages: [] }, undefined);
            return;
        }
        const allMessages = (0, session_utils_js_1.readSessionMessages)(entry.sessionId, storePath, entry.sessionFile);
        const messages = limit < allMessages.length ? allMessages.slice(-limit) : allMessages;
        respond(true, { messages }, undefined);
    },
    "sessions.compact": async ({ req, params, respond, context, client, isWebchatConnect }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateSessionsCompactParams, "sessions.compact", respond)) {
            return;
        }
        const p = params;
        const key = requireSessionKey(p.key, respond);
        if (!key) {
            return;
        }
        const maxLines = typeof p.maxLines === "number" && Number.isFinite(p.maxLines)
            ? Math.max(1, Math.floor(p.maxLines))
            : undefined;
        const { cfg, target, storePath } = resolveGatewaySessionTargetFromKey(key);
        // Lock + read in a short critical section; transcript work happens outside.
        const compactTarget = await (0, sessions_js_1.updateSessionStore)(storePath, (store) => {
            const { entry, primaryKey } = (0, session_utils_js_1.migrateAndPruneGatewaySessionStoreKey)({ cfg, key, store });
            return { entry, primaryKey };
        });
        const entry = compactTarget.entry;
        const sessionId = entry?.sessionId;
        if (!sessionId) {
            respond(true, {
                ok: true,
                key: target.canonicalKey,
                compacted: false,
                reason: "no sessionId",
            }, undefined);
            return;
        }
        const filePath = (0, session_utils_js_1.resolveSessionTranscriptCandidates)(sessionId, storePath, entry?.sessionFile, target.agentId).find((candidate) => node_fs_1.default.existsSync(candidate));
        if (!filePath) {
            respond(true, {
                ok: true,
                key: target.canonicalKey,
                compacted: false,
                reason: "no transcript",
            }, undefined);
            return;
        }
        if (maxLines === undefined) {
            const interruptResult = await interruptSessionRunIfActive({
                req,
                context,
                client,
                isWebchatConnect,
                requestedKey: key,
                canonicalKey: target.canonicalKey,
                sessionId,
            });
            if (interruptResult.error) {
                respond(false, undefined, interruptResult.error);
                return;
            }
            const resolvedModel = (0, session_utils_js_1.resolveSessionModelRef)(cfg, entry, target.agentId);
            const workspaceDir = (0, string_coerce_js_1.normalizeOptionalString)(entry?.spawnedWorkspaceDir) ||
                (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, target.agentId);
            const result = await (0, pi_embedded_js_1.compactEmbeddedPiSession)({
                sessionId,
                sessionKey: target.canonicalKey,
                allowGatewaySubagentBinding: true,
                sessionFile: filePath,
                workspaceDir,
                config: cfg,
                provider: resolvedModel.provider,
                model: resolvedModel.model,
                thinkLevel: (0, thinking_js_1.normalizeThinkLevel)(entry?.thinkingLevel),
                reasoningLevel: (0, thinking_js_1.normalizeReasoningLevel)(entry?.reasoningLevel),
                bashElevated: {
                    enabled: false,
                    allowed: false,
                    defaultLevel: "off",
                },
                trigger: "manual",
            });
            if (result.ok && result.compacted) {
                await (0, sessions_js_1.updateSessionStore)(storePath, (store) => {
                    const entryKey = compactTarget.primaryKey;
                    const entryToUpdate = store[entryKey];
                    if (!entryToUpdate) {
                        return;
                    }
                    entryToUpdate.updatedAt = Date.now();
                    entryToUpdate.compactionCount = Math.max(0, entryToUpdate.compactionCount ?? 0) + 1;
                    delete entryToUpdate.inputTokens;
                    delete entryToUpdate.outputTokens;
                    if (typeof result.result?.tokensAfter === "number" &&
                        Number.isFinite(result.result.tokensAfter)) {
                        entryToUpdate.totalTokens = result.result.tokensAfter;
                        entryToUpdate.totalTokensFresh = true;
                    }
                    else {
                        delete entryToUpdate.totalTokens;
                        delete entryToUpdate.totalTokensFresh;
                    }
                });
            }
            respond(true, {
                ok: result.ok,
                key: target.canonicalKey,
                compacted: result.compacted,
                reason: result.reason,
                result: result.result,
            }, undefined);
            if (result.ok) {
                emitSessionsChanged(context, {
                    sessionKey: target.canonicalKey,
                    reason: "compact",
                    compacted: result.compacted,
                });
            }
            return;
        }
        const raw = node_fs_1.default.readFileSync(filePath, "utf-8");
        const lines = raw.split(/\r?\n/).filter((l) => Boolean((0, string_coerce_js_1.normalizeOptionalString)(l)));
        if (lines.length <= maxLines) {
            respond(true, {
                ok: true,
                key: target.canonicalKey,
                compacted: false,
                kept: lines.length,
            }, undefined);
            return;
        }
        const archived = (0, session_utils_js_1.archiveFileOnDisk)(filePath, "bak");
        const keptLines = lines.slice(-maxLines);
        node_fs_1.default.writeFileSync(filePath, `${keptLines.join("\n")}\n`, "utf-8");
        await (0, sessions_js_1.updateSessionStore)(storePath, (store) => {
            const entryKey = compactTarget.primaryKey;
            const entryToUpdate = store[entryKey];
            if (!entryToUpdate) {
                return;
            }
            delete entryToUpdate.inputTokens;
            delete entryToUpdate.outputTokens;
            delete entryToUpdate.totalTokens;
            delete entryToUpdate.totalTokensFresh;
            entryToUpdate.updatedAt = Date.now();
        });
        respond(true, {
            ok: true,
            key: target.canonicalKey,
            compacted: true,
            archived,
            kept: keptLines.length,
        }, undefined);
        emitSessionsChanged(context, {
            sessionKey: target.canonicalKey,
            reason: "compact",
            compacted: true,
        });
    },
};
