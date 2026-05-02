"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSessionsListTool = createSessionsListTool;
const node_path_1 = __importDefault(require("node:path"));
const typebox_1 = require("@sinclair/typebox");
const config_js_1 = require("../../config/config.js");
const sessions_js_1 = require("../../config/sessions.js");
const call_js_1 = require("../../gateway/call.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const tool_description_presets_js_1 = require("../tool-description-presets.js");
const common_js_1 = require("./common.js");
const sessions_helpers_js_1 = require("./sessions-helpers.js");
const SessionsListToolSchema = typebox_1.Type.Object({
    kinds: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String())),
    limit: typebox_1.Type.Optional(typebox_1.Type.Number({ minimum: 1 })),
    activeMinutes: typebox_1.Type.Optional(typebox_1.Type.Number({ minimum: 1 })),
    messageLimit: typebox_1.Type.Optional(typebox_1.Type.Number({ minimum: 0 })),
});
function readSessionRunStatus(value) {
    return value === "running" ||
        value === "done" ||
        value === "failed" ||
        value === "killed" ||
        value === "timeout"
        ? value
        : undefined;
}
function createSessionsListTool(opts) {
    return {
        label: "Sessions",
        name: "sessions_list",
        displaySummary: tool_description_presets_js_1.SESSIONS_LIST_TOOL_DISPLAY_SUMMARY,
        description: (0, tool_description_presets_js_1.describeSessionsListTool)(),
        parameters: SessionsListToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const cfg = opts?.config ?? (0, config_js_1.loadConfig)();
            const { mainKey, alias, requesterInternalKey, restrictToSpawned } = (0, sessions_helpers_js_1.resolveSandboxedSessionToolContext)({
                cfg,
                agentSessionKey: opts?.agentSessionKey,
                sandboxed: opts?.sandboxed,
            });
            const effectiveRequesterKey = requesterInternalKey ?? alias;
            const visibility = (0, sessions_helpers_js_1.resolveEffectiveSessionToolsVisibility)({
                cfg,
                sandboxed: opts?.sandboxed === true,
            });
            const kindsRaw = (0, common_js_1.readStringArrayParam)(params, "kinds")
                ?.map((value) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value))
                .filter((value) => Boolean(value));
            const allowedKindsList = (kindsRaw ?? []).filter((value) => ["main", "group", "cron", "hook", "node", "other"].includes(value));
            const allowedKinds = allowedKindsList.length ? new Set(allowedKindsList) : undefined;
            const limit = typeof params.limit === "number" && Number.isFinite(params.limit)
                ? Math.max(1, Math.floor(params.limit))
                : undefined;
            const activeMinutes = typeof params.activeMinutes === "number" && Number.isFinite(params.activeMinutes)
                ? Math.max(1, Math.floor(params.activeMinutes))
                : undefined;
            const messageLimitRaw = typeof params.messageLimit === "number" && Number.isFinite(params.messageLimit)
                ? Math.max(0, Math.floor(params.messageLimit))
                : 0;
            const messageLimit = Math.min(messageLimitRaw, 20);
            const gatewayCall = opts?.callGateway ?? call_js_1.callGateway;
            const list = await gatewayCall({
                method: "sessions.list",
                params: {
                    limit,
                    activeMinutes,
                    includeGlobal: !restrictToSpawned,
                    includeUnknown: !restrictToSpawned,
                    spawnedBy: restrictToSpawned ? effectiveRequesterKey : undefined,
                },
            });
            const sessions = Array.isArray(list?.sessions) ? list.sessions : [];
            const storePath = typeof list?.path === "string" ? list.path : undefined;
            const a2aPolicy = (0, sessions_helpers_js_1.createAgentToAgentPolicy)(cfg);
            const visibilityGuard = await (0, sessions_helpers_js_1.createSessionVisibilityGuard)({
                action: "list",
                requesterSessionKey: effectiveRequesterKey,
                visibility,
                a2aPolicy,
            });
            const rows = [];
            const historyTargets = [];
            for (const entry of sessions) {
                if (!entry || typeof entry !== "object") {
                    continue;
                }
                const key = typeof entry.key === "string" ? entry.key : "";
                if (!key) {
                    continue;
                }
                const access = visibilityGuard.check(key);
                if (!access.allowed) {
                    continue;
                }
                if (key === "unknown") {
                    continue;
                }
                if (key === "global" && alias !== "global") {
                    continue;
                }
                const gatewayKind = typeof entry.kind === "string" ? entry.kind : undefined;
                const kind = (0, sessions_helpers_js_1.classifySessionKind)({ key, gatewayKind, alias, mainKey });
                if (allowedKinds && !allowedKinds.has(kind)) {
                    continue;
                }
                const displayKey = (0, sessions_helpers_js_1.resolveDisplaySessionKey)({
                    key,
                    alias,
                    mainKey,
                });
                const entryChannel = typeof entry.channel === "string" ? entry.channel : undefined;
                const entryOrigin = entry.origin && typeof entry.origin === "object"
                    ? entry.origin
                    : undefined;
                const originChannel = typeof entryOrigin?.provider === "string" ? entryOrigin.provider : undefined;
                const deliveryContext = entry.deliveryContext && typeof entry.deliveryContext === "object"
                    ? entry.deliveryContext
                    : undefined;
                const deliveryChannel = (0, string_coerce_js_1.readStringValue)(deliveryContext?.channel);
                const deliveryTo = (0, string_coerce_js_1.readStringValue)(deliveryContext?.to);
                const deliveryAccountId = (0, string_coerce_js_1.readStringValue)(deliveryContext?.accountId);
                const deliveryThreadId = typeof deliveryContext?.threadId === "string" ||
                    (typeof deliveryContext?.threadId === "number" &&
                        Number.isFinite(deliveryContext.threadId))
                    ? deliveryContext.threadId
                    : undefined;
                const lastChannel = deliveryChannel ?? (0, string_coerce_js_1.readStringValue)(entry.lastChannel);
                const lastAccountId = deliveryAccountId ?? (0, string_coerce_js_1.readStringValue)(entry.lastAccountId);
                const derivedChannel = (0, sessions_helpers_js_1.deriveChannel)({
                    key,
                    kind,
                    channel: entryChannel ?? originChannel,
                    lastChannel,
                });
                const sessionId = (0, string_coerce_js_1.readStringValue)(entry.sessionId);
                const sessionFileRaw = entry.sessionFile;
                const sessionFile = (0, string_coerce_js_1.readStringValue)(sessionFileRaw);
                let transcriptPath;
                if (sessionId) {
                    try {
                        const agentId = (0, session_key_js_1.resolveAgentIdFromSessionKey)(key);
                        const trimmedStorePath = storePath?.trim();
                        let effectiveStorePath;
                        if (trimmedStorePath && trimmedStorePath !== "(multiple)") {
                            if (trimmedStorePath.includes("{agentId}") || trimmedStorePath.startsWith("~")) {
                                effectiveStorePath = (0, sessions_js_1.resolveStorePath)(trimmedStorePath, { agentId });
                            }
                            else if (node_path_1.default.isAbsolute(trimmedStorePath)) {
                                effectiveStorePath = trimmedStorePath;
                            }
                        }
                        const filePathOpts = (0, sessions_js_1.resolveSessionFilePathOptions)({
                            agentId,
                            storePath: effectiveStorePath,
                        });
                        transcriptPath = (0, sessions_js_1.resolveSessionFilePath)(sessionId, sessionFile ? { sessionFile } : undefined, filePathOpts);
                    }
                    catch {
                        transcriptPath = undefined;
                    }
                }
                const row = {
                    key: displayKey,
                    kind,
                    channel: derivedChannel,
                    origin: originChannel ||
                        (typeof entryOrigin?.accountId === "string" ? entryOrigin.accountId : undefined)
                        ? {
                            provider: originChannel,
                            accountId: (0, string_coerce_js_1.readStringValue)(entryOrigin?.accountId),
                        }
                        : undefined,
                    spawnedBy: typeof entry.spawnedBy === "string"
                        ? (0, sessions_helpers_js_1.resolveDisplaySessionKey)({
                            key: entry.spawnedBy,
                            alias,
                            mainKey,
                        })
                        : undefined,
                    label: (0, string_coerce_js_1.readStringValue)(entry.label),
                    displayName: (0, string_coerce_js_1.readStringValue)(entry.displayName),
                    parentSessionKey: typeof entry.parentSessionKey === "string"
                        ? (0, sessions_helpers_js_1.resolveDisplaySessionKey)({
                            key: entry.parentSessionKey,
                            alias,
                            mainKey,
                        })
                        : undefined,
                    deliveryContext: deliveryChannel || deliveryTo || deliveryAccountId || deliveryThreadId
                        ? {
                            channel: deliveryChannel,
                            to: deliveryTo,
                            accountId: deliveryAccountId,
                            threadId: deliveryThreadId,
                        }
                        : undefined,
                    updatedAt: typeof entry.updatedAt === "number" ? entry.updatedAt : undefined,
                    sessionId,
                    model: (0, string_coerce_js_1.readStringValue)(entry.model),
                    contextTokens: typeof entry.contextTokens === "number" ? entry.contextTokens : undefined,
                    totalTokens: typeof entry.totalTokens === "number" ? entry.totalTokens : undefined,
                    estimatedCostUsd: typeof entry.estimatedCostUsd === "number" ? entry.estimatedCostUsd : undefined,
                    status: readSessionRunStatus(entry.status),
                    startedAt: typeof entry.startedAt === "number" ? entry.startedAt : undefined,
                    endedAt: typeof entry.endedAt === "number" ? entry.endedAt : undefined,
                    runtimeMs: typeof entry.runtimeMs === "number" ? entry.runtimeMs : undefined,
                    childSessions: Array.isArray(entry.childSessions)
                        ? entry.childSessions
                            .filter((value) => typeof value === "string")
                            .map((value) => (0, sessions_helpers_js_1.resolveDisplaySessionKey)({
                            key: value,
                            alias,
                            mainKey,
                        }))
                        : undefined,
                    thinkingLevel: (0, string_coerce_js_1.readStringValue)(entry.thinkingLevel),
                    fastMode: typeof entry.fastMode === "boolean" ? entry.fastMode : undefined,
                    verboseLevel: (0, string_coerce_js_1.readStringValue)(entry.verboseLevel),
                    reasoningLevel: (0, string_coerce_js_1.readStringValue)(entry.reasoningLevel),
                    elevatedLevel: (0, string_coerce_js_1.readStringValue)(entry.elevatedLevel),
                    responseUsage: (0, string_coerce_js_1.readStringValue)(entry.responseUsage),
                    systemSent: typeof entry.systemSent === "boolean" ? entry.systemSent : undefined,
                    abortedLastRun: typeof entry.abortedLastRun === "boolean" ? entry.abortedLastRun : undefined,
                    sendPolicy: (0, string_coerce_js_1.readStringValue)(entry.sendPolicy),
                    lastChannel,
                    lastTo: deliveryTo ?? (0, string_coerce_js_1.readStringValue)(entry.lastTo),
                    lastAccountId,
                    transcriptPath,
                };
                if (messageLimit > 0) {
                    const resolvedKey = (0, sessions_helpers_js_1.resolveInternalSessionKey)({
                        key,
                        alias,
                        mainKey,
                    });
                    historyTargets.push({ row, resolvedKey });
                }
                rows.push(row);
            }
            if (messageLimit > 0 && historyTargets.length > 0) {
                const maxConcurrent = Math.min(4, historyTargets.length);
                let index = 0;
                const worker = async () => {
                    while (true) {
                        const next = index;
                        index += 1;
                        if (next >= historyTargets.length) {
                            return;
                        }
                        const target = historyTargets[next];
                        const history = await gatewayCall({
                            method: "chat.history",
                            params: { sessionKey: target.resolvedKey, limit: messageLimit },
                        });
                        const rawMessages = Array.isArray(history?.messages) ? history.messages : [];
                        const filtered = (0, sessions_helpers_js_1.stripToolMessages)(rawMessages);
                        target.row.messages =
                            filtered.length > messageLimit ? filtered.slice(-messageLimit) : filtered;
                    }
                };
                await Promise.all(Array.from({ length: maxConcurrent }, () => worker()));
            }
            return (0, common_js_1.jsonResult)({
                count: rows.length,
                sessions: rows,
            });
        },
    };
}
