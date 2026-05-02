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
exports.createSessionStatusTool = createSessionStatusTool;
const typebox_1 = require("@sinclair/typebox");
const config_js_1 = require("../../config/config.js");
const sessions_js_1 = require("../../config/sessions.js");
const session_utils_js_1 = require("../../gateway/session-utils.js");
const session_key_js_1 = require("../../routing/session-key.js");
const model_overrides_js_1 = require("../../sessions/model-overrides.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const task_owner_access_js_1 = require("../../tasks/task-owner-access.js");
const task_status_js_1 = require("../../tasks/task-status.js");
const model_catalog_js_1 = require("../model-catalog.js");
const model_selection_js_1 = require("../model-selection.js");
const tool_description_presets_js_1 = require("../tool-description-presets.js");
const common_js_1 = require("./common.js");
const sessions_helpers_js_1 = require("./sessions-helpers.js");
const SessionStatusToolSchema = typebox_1.Type.Object({
    sessionKey: typebox_1.Type.Optional(typebox_1.Type.String()),
    model: typebox_1.Type.Optional(typebox_1.Type.String()),
});
let commandsStatusRuntimePromise = null;
function loadCommandsStatusRuntime() {
    commandsStatusRuntimePromise ?? (commandsStatusRuntimePromise = Promise.resolve().then(() => __importStar(require("./session-status.runtime.js"))));
    return commandsStatusRuntimePromise;
}
function resolveSessionEntry(params) {
    const keyRaw = params.keyRaw.trim();
    if (!keyRaw) {
        return null;
    }
    const includeAliasFallback = params.includeAliasFallback ?? true;
    const internal = (0, sessions_helpers_js_1.resolveInternalSessionKey)({
        key: keyRaw,
        alias: params.alias,
        mainKey: params.mainKey,
        requesterInternalKey: params.requesterInternalKey,
    });
    const candidates = [keyRaw];
    if (!keyRaw.startsWith("agent:")) {
        candidates.push(`agent:${session_key_js_1.DEFAULT_AGENT_ID}:${keyRaw}`);
    }
    if (includeAliasFallback && internal !== keyRaw) {
        candidates.push(internal);
    }
    if (includeAliasFallback && !keyRaw.startsWith("agent:")) {
        const agentInternal = `agent:${session_key_js_1.DEFAULT_AGENT_ID}:${internal}`;
        const agentRaw = `agent:${session_key_js_1.DEFAULT_AGENT_ID}:${keyRaw}`;
        if (agentInternal !== agentRaw) {
            candidates.push(agentInternal);
        }
    }
    if (includeAliasFallback && (keyRaw === "main" || keyRaw === "current")) {
        const defaultMainKey = (0, session_key_js_1.buildAgentMainSessionKey)({
            agentId: session_key_js_1.DEFAULT_AGENT_ID,
            mainKey: params.mainKey,
        });
        if (!candidates.includes(defaultMainKey)) {
            candidates.push(defaultMainKey);
        }
    }
    for (const key of candidates) {
        const entry = params.store[key];
        if (entry) {
            return { key, entry };
        }
    }
    return null;
}
function resolveStoreScopedRequesterKey(params) {
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(params.requesterKey);
    if (!parsed || parsed.agentId !== params.agentId) {
        return params.requesterKey;
    }
    return parsed.rest === params.mainKey ? params.mainKey : params.requesterKey;
}
function formatSessionTaskLine(params) {
    const snapshot = (0, task_owner_access_js_1.buildTaskStatusSnapshotForRelatedSessionKeyForOwner)({
        relatedSessionKey: params.relatedSessionKey,
        callerOwnerKey: params.callerOwnerKey,
    });
    const task = snapshot.focus;
    if (!task) {
        return undefined;
    }
    const headline = snapshot.activeCount > 0
        ? `${snapshot.activeCount} active`
        : snapshot.recentFailureCount > 0
            ? `${snapshot.recentFailureCount} recent failure${snapshot.recentFailureCount === 1 ? "" : "s"}`
            : `latest ${task.status.replaceAll("_", " ")}`;
    const title = (0, task_status_js_1.formatTaskStatusTitle)(task);
    const detail = (0, task_status_js_1.formatTaskStatusDetail)(task);
    const parts = [headline, task.runtime, title, detail].filter(Boolean);
    return parts.length ? `📌 Tasks: ${parts.join(" · ")}` : undefined;
}
async function resolveModelOverride(params) {
    const raw = params.raw.trim();
    if (!raw) {
        return { kind: "reset" };
    }
    if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw) === "default") {
        return { kind: "reset" };
    }
    const configDefault = (0, model_selection_js_1.resolveDefaultModelForAgent)({
        cfg: params.cfg,
        agentId: params.agentId,
    });
    const currentProvider = params.sessionEntry?.providerOverride?.trim() || configDefault.provider;
    const currentModel = params.sessionEntry?.modelOverride?.trim() || configDefault.model;
    const aliasIndex = (0, model_selection_js_1.buildModelAliasIndex)({
        cfg: params.cfg,
        defaultProvider: currentProvider,
    });
    const catalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: params.cfg });
    const allowed = (0, model_selection_js_1.buildAllowedModelSet)({
        cfg: params.cfg,
        catalog,
        defaultProvider: currentProvider,
        defaultModel: currentModel,
        agentId: params.agentId,
    });
    const resolved = (0, model_selection_js_1.resolveModelRefFromString)({
        raw,
        defaultProvider: currentProvider,
        aliasIndex,
    });
    if (!resolved) {
        throw new Error(`Unrecognized model "${raw}".`);
    }
    const key = (0, model_selection_js_1.modelKey)(resolved.ref.provider, resolved.ref.model);
    if (allowed.allowedKeys.size > 0 && !allowed.allowedKeys.has(key)) {
        throw new Error(`Model "${key}" is not allowed.`);
    }
    const isDefault = resolved.ref.provider === configDefault.provider && resolved.ref.model === configDefault.model;
    return {
        kind: "set",
        provider: resolved.ref.provider,
        model: resolved.ref.model,
        isDefault,
    };
}
function createSessionStatusTool(opts) {
    return {
        label: "Session Status",
        name: "session_status",
        displaySummary: tool_description_presets_js_1.SESSION_STATUS_TOOL_DISPLAY_SUMMARY,
        description: (0, tool_description_presets_js_1.describeSessionStatusTool)(),
        parameters: SessionStatusToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const cfg = opts?.config ?? (0, config_js_1.loadConfig)();
            const { mainKey, alias, effectiveRequesterKey } = (0, sessions_helpers_js_1.resolveSandboxedSessionToolContext)({
                cfg,
                agentSessionKey: opts?.agentSessionKey,
                sandboxed: opts?.sandboxed,
            });
            const a2aPolicy = (0, sessions_helpers_js_1.createAgentToAgentPolicy)(cfg);
            const requesterAgentId = (0, session_key_js_1.resolveAgentIdFromSessionKey)(opts?.agentSessionKey ?? effectiveRequesterKey);
            const visibilityRequesterKey = (opts?.agentSessionKey ?? effectiveRequesterKey).trim();
            const usesLegacyMainAlias = alias === mainKey;
            const isLegacyMainVisibilityKey = (sessionKey) => {
                const trimmed = sessionKey.trim();
                return usesLegacyMainAlias && (trimmed === "main" || trimmed === mainKey);
            };
            const resolveVisibilityMainSessionKey = (sessionAgentId) => {
                const requesterParsed = (0, session_key_js_1.parseAgentSessionKey)(visibilityRequesterKey);
                if ((0, session_key_js_1.resolveAgentIdFromSessionKey)(visibilityRequesterKey) === sessionAgentId &&
                    (requesterParsed?.rest === mainKey || isLegacyMainVisibilityKey(visibilityRequesterKey))) {
                    return visibilityRequesterKey;
                }
                return (0, session_key_js_1.buildAgentMainSessionKey)({
                    agentId: sessionAgentId,
                    mainKey,
                });
            };
            const normalizeVisibilityTargetSessionKey = (sessionKey, sessionAgentId) => {
                const trimmed = sessionKey.trim();
                if (!trimmed) {
                    return trimmed;
                }
                if (trimmed.startsWith("agent:")) {
                    const parsed = (0, session_key_js_1.parseAgentSessionKey)(trimmed);
                    if (parsed?.rest === mainKey) {
                        return resolveVisibilityMainSessionKey(sessionAgentId);
                    }
                    return trimmed;
                }
                // Preserve legacy bare main keys for requester tree checks.
                if (isLegacyMainVisibilityKey(trimmed)) {
                    return resolveVisibilityMainSessionKey(sessionAgentId);
                }
                return trimmed;
            };
            const visibilityGuard = await (0, sessions_helpers_js_1.createSessionVisibilityGuard)({
                action: "status",
                requesterSessionKey: visibilityRequesterKey,
                visibility: (0, sessions_helpers_js_1.resolveEffectiveSessionToolsVisibility)({
                    cfg,
                    sandboxed: opts?.sandboxed === true,
                }),
                a2aPolicy,
            });
            const requestedKeyParam = (0, common_js_1.readStringParam)(params, "sessionKey");
            let requestedKeyRaw = requestedKeyParam ?? opts?.agentSessionKey;
            const requestedKeyInput = requestedKeyRaw?.trim() ?? "";
            let resolvedViaSessionId = false;
            if (!requestedKeyRaw?.trim()) {
                throw new Error("sessionKey required");
            }
            const ensureAgentAccess = (targetAgentId) => {
                if (targetAgentId === requesterAgentId) {
                    return;
                }
                // Gate cross-agent access behind tools.agentToAgent settings.
                if (!a2aPolicy.enabled) {
                    throw new Error("Agent-to-agent status is disabled. Set tools.agentToAgent.enabled=true to allow cross-agent access.");
                }
                if (!a2aPolicy.isAllowed(requesterAgentId, targetAgentId)) {
                    throw new Error("Agent-to-agent session status denied by tools.agentToAgent.allow.");
                }
            };
            if (requestedKeyRaw.startsWith("agent:")) {
                const requestedAgentId = (0, session_key_js_1.resolveAgentIdFromSessionKey)(requestedKeyRaw);
                ensureAgentAccess(requestedAgentId);
                const access = visibilityGuard.check(normalizeVisibilityTargetSessionKey(requestedKeyRaw, requestedAgentId));
                if (!access.allowed) {
                    throw new Error(access.error);
                }
            }
            const isExplicitAgentKey = requestedKeyRaw.startsWith("agent:");
            let agentId = isExplicitAgentKey
                ? (0, session_key_js_1.resolveAgentIdFromSessionKey)(requestedKeyRaw)
                : requesterAgentId;
            let storePath = (0, sessions_js_1.resolveStorePath)(cfg.session?.store, { agentId });
            let store = (0, sessions_js_1.loadSessionStore)(storePath);
            let storeScopedRequesterKey = resolveStoreScopedRequesterKey({
                requesterKey: effectiveRequesterKey,
                agentId,
                mainKey,
            });
            // Resolve against the requester-scoped store first to avoid leaking default agent data.
            let resolved = resolveSessionEntry({
                store,
                keyRaw: requestedKeyRaw,
                alias,
                mainKey,
                requesterInternalKey: storeScopedRequesterKey,
                includeAliasFallback: requestedKeyRaw !== "current",
            });
            if (!resolved &&
                (requestedKeyRaw === "current" || (0, sessions_helpers_js_1.shouldResolveSessionIdInput)(requestedKeyRaw))) {
                const resolvedSession = await (0, sessions_helpers_js_1.resolveSessionReference)({
                    sessionKey: requestedKeyRaw,
                    alias,
                    mainKey,
                    requesterInternalKey: effectiveRequesterKey,
                    restrictToSpawned: opts?.sandboxed === true,
                });
                if (resolvedSession.ok && resolvedSession.resolvedViaSessionId) {
                    const visibleSession = await (0, sessions_helpers_js_1.resolveVisibleSessionReference)({
                        resolvedSession,
                        requesterSessionKey: effectiveRequesterKey,
                        restrictToSpawned: opts?.sandboxed === true,
                        visibilitySessionKey: requestedKeyRaw,
                    });
                    if (!visibleSession.ok) {
                        throw new Error("Session status visibility is restricted to the current session tree.");
                    }
                    // If resolution points at another agent, enforce A2A policy before switching stores.
                    ensureAgentAccess((0, session_key_js_1.resolveAgentIdFromSessionKey)(visibleSession.key));
                    resolvedViaSessionId = true;
                    requestedKeyRaw = visibleSession.key;
                    agentId = (0, session_key_js_1.resolveAgentIdFromSessionKey)(visibleSession.key);
                    storePath = (0, sessions_js_1.resolveStorePath)(cfg.session?.store, { agentId });
                    store = (0, sessions_js_1.loadSessionStore)(storePath);
                    storeScopedRequesterKey = resolveStoreScopedRequesterKey({
                        requesterKey: effectiveRequesterKey,
                        agentId,
                        mainKey,
                    });
                    resolved = resolveSessionEntry({
                        store,
                        keyRaw: requestedKeyRaw,
                        alias,
                        mainKey,
                        requesterInternalKey: storeScopedRequesterKey,
                    });
                }
                else if (!resolvedSession.ok && opts?.sandboxed === true) {
                    throw new Error("Session status visibility is restricted to the current session tree.");
                }
            }
            if (!resolved && requestedKeyRaw === "current") {
                resolved = resolveSessionEntry({
                    store,
                    keyRaw: requestedKeyRaw,
                    alias,
                    mainKey,
                    requesterInternalKey: storeScopedRequesterKey,
                    includeAliasFallback: true,
                });
            }
            if (!resolved) {
                const kind = (0, sessions_helpers_js_1.shouldResolveSessionIdInput)(requestedKeyRaw) ? "sessionId" : "sessionKey";
                throw new Error(`Unknown ${kind}: ${requestedKeyRaw}`);
            }
            // Preserve caller-scoped raw-key/current lookups as "self" for visibility checks.
            const visibilityTargetKey = !resolvedViaSessionId &&
                (requestedKeyInput === "current" || resolved.key === requestedKeyInput)
                ? visibilityRequesterKey
                : normalizeVisibilityTargetSessionKey(resolved.key, agentId);
            const access = visibilityGuard.check(visibilityTargetKey);
            if (!access.allowed) {
                throw new Error(access.error);
            }
            const configured = (0, model_selection_js_1.resolveDefaultModelForAgent)({ cfg, agentId });
            const modelRaw = (0, common_js_1.readStringParam)(params, "model");
            let changedModel = false;
            if (typeof modelRaw === "string") {
                const selection = await resolveModelOverride({
                    cfg,
                    raw: modelRaw,
                    sessionEntry: resolved.entry,
                    agentId,
                });
                const nextEntry = { ...resolved.entry };
                const applied = (0, model_overrides_js_1.applyModelOverrideToSessionEntry)({
                    entry: nextEntry,
                    selection: selection.kind === "reset"
                        ? {
                            provider: configured.provider,
                            model: configured.model,
                            isDefault: true,
                        }
                        : {
                            provider: selection.provider,
                            model: selection.model,
                            isDefault: selection.isDefault,
                        },
                    markLiveSwitchPending: true,
                });
                if (applied.updated) {
                    store[resolved.key] = nextEntry;
                    await (0, sessions_js_1.updateSessionStore)(storePath, (nextStore) => {
                        nextStore[resolved.key] = nextEntry;
                    });
                    resolved.entry = nextEntry;
                    changedModel = true;
                }
            }
            const runtimeModelIdentity = (0, session_utils_js_1.resolveSessionModelIdentityRef)(cfg, resolved.entry, agentId, `${configured.provider}/${configured.model}`);
            const hasExplicitModelOverride = Boolean(resolved.entry.providerOverride?.trim() || resolved.entry.modelOverride?.trim());
            const runtimeProviderForCard = runtimeModelIdentity.provider?.trim();
            const runtimeModelForCard = runtimeModelIdentity.model.trim();
            const defaultProviderForCard = hasExplicitModelOverride
                ? configured.provider
                : (runtimeProviderForCard ?? "");
            const defaultModelForCard = hasExplicitModelOverride
                ? configured.model
                : runtimeModelForCard || configured.model;
            const statusSessionEntry = !hasExplicitModelOverride && !runtimeProviderForCard && runtimeModelForCard
                ? { ...resolved.entry, providerOverride: "" }
                : resolved.entry;
            const providerOverrideForCard = statusSessionEntry.providerOverride?.trim();
            const providerForCard = providerOverrideForCard ?? defaultProviderForCard;
            const primaryModelLabel = providerForCard && defaultModelForCard
                ? `${providerForCard}/${defaultModelForCard}`
                : defaultModelForCard;
            const isGroup = statusSessionEntry.chatType === "group" ||
                statusSessionEntry.chatType === "channel" ||
                resolved.key.includes(":group:") ||
                resolved.key.includes(":channel:");
            const taskLine = formatSessionTaskLine({
                relatedSessionKey: resolved.key,
                callerOwnerKey: visibilityRequesterKey,
            });
            const { buildStatusText } = await loadCommandsStatusRuntime();
            const statusText = await buildStatusText({
                cfg,
                sessionEntry: statusSessionEntry,
                sessionKey: resolved.key,
                parentSessionKey: statusSessionEntry.parentSessionKey,
                sessionScope: cfg.session?.scope,
                storePath,
                statusChannel: statusSessionEntry.channel ??
                    statusSessionEntry.lastChannel ??
                    statusSessionEntry.origin?.provider ??
                    "unknown",
                provider: providerForCard,
                model: defaultModelForCard,
                resolvedThinkLevel: statusSessionEntry.thinkingLevel,
                resolvedFastMode: statusSessionEntry.fastMode,
                resolvedVerboseLevel: (statusSessionEntry.verboseLevel ?? "off"),
                resolvedReasoningLevel: (statusSessionEntry.reasoningLevel ?? "off"),
                resolvedElevatedLevel: statusSessionEntry.elevatedLevel,
                resolveDefaultThinkingLevel: async () => cfg.agents?.defaults?.thinkingDefault,
                isGroup,
                defaultGroupActivation: () => "mention",
                taskLineOverride: taskLine,
                skipDefaultTaskLookup: true,
                primaryModelLabelOverride: primaryModelLabel,
                ...(providerForCard ? {} : { modelAuthOverride: undefined }),
                includeTranscriptUsage: true,
            });
            const fullStatusText = taskLine && !statusText.includes(taskLine) ? `${statusText}\n${taskLine}` : statusText;
            return {
                content: [{ type: "text", text: fullStatusText }],
                details: {
                    ok: true,
                    sessionKey: resolved.key,
                    changedModel,
                    statusText: fullStatusText,
                },
            };
        },
    };
}
