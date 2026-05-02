"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.archiveSessionTranscriptsForSession = archiveSessionTranscriptsForSession;
exports.archiveSessionTranscriptsForSessionDetailed = archiveSessionTranscriptsForSessionDetailed;
exports.emitGatewaySessionEndPluginHook = emitGatewaySessionEndPluginHook;
exports.emitGatewaySessionStartPluginHook = emitGatewaySessionStartPluginHook;
exports.emitSessionUnboundLifecycleEvent = emitSessionUnboundLifecycleEvent;
exports.cleanupSessionBeforeMutation = cleanupSessionBeforeMutation;
exports.performGatewaySessionReset = performGatewaySessionReset;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const manager_js_1 = require("../acp/control-plane/manager.js");
const registry_js_1 = require("../acp/runtime/registry.js");
const session_meta_js_1 = require("../acp/runtime/session-meta.js");
const agent_scope_js_1 = require("../agents/agent-scope.js");
const bootstrap_cache_js_1 = require("../agents/bootstrap-cache.js");
const pi_embedded_js_1 = require("../agents/pi-embedded.js");
const abort_js_1 = require("../auto-reply/reply/abort.js");
const queue_js_1 = require("../auto-reply/reply/queue.js");
const session_hooks_js_1 = require("../auto-reply/reply/session-hooks.js");
const config_js_1 = require("../config/config.js");
const sessions_js_1 = require("../config/sessions.js");
const paths_js_1 = require("../config/sessions/paths.js");
const globals_js_1 = require("../globals.js");
const internal_hooks_js_1 = require("../hooks/internal-hooks.js");
const session_binding_service_js_1 = require("../infra/outbound/session-binding-service.js");
const browser_maintenance_js_1 = require("../plugin-sdk/browser-maintenance.js");
const hook_runner_global_js_1 = require("../plugins/hook-runner-global.js");
const session_key_js_1 = require("../routing/session-key.js");
const index_js_1 = require("./protocol/index.js");
const session_transcript_files_fs_js_1 = require("./session-transcript-files.fs.js");
const session_utils_js_1 = require("./session-utils.js");
const ACP_RUNTIME_CLEANUP_TIMEOUT_MS = 15000;
function stripRuntimeModelState(entry) {
    if (!entry) {
        return entry;
    }
    return {
        ...entry,
        model: undefined,
        modelProvider: undefined,
        contextTokens: undefined,
        systemPromptReport: undefined,
    };
}
function resolveResetPreservedSelection(params) {
    const { entry } = params;
    if (!entry) {
        return {};
    }
    const preserved = {};
    // `modelOverrideSource` is new. Older persisted sessions can still carry
    // user-selected overrides without the source field, so treat an absent
    // source as legacy user state during reset and backfill it forward.
    const preserveLegacyUserModelOverride = entry.modelOverrideSource === "user" ||
        (entry.modelOverrideSource === undefined && Boolean(entry.modelOverride));
    if (preserveLegacyUserModelOverride && entry.modelOverride) {
        preserved.providerOverride = entry.providerOverride;
        preserved.modelOverride = entry.modelOverride;
        preserved.modelOverrideSource = "user";
    }
    if (entry.authProfileOverrideSource === "user" && entry.authProfileOverride) {
        preserved.authProfileOverride = entry.authProfileOverride;
        preserved.authProfileOverrideSource = entry.authProfileOverrideSource;
        if (entry.authProfileOverrideCompactionCount !== undefined) {
            preserved.authProfileOverrideCompactionCount = entry.authProfileOverrideCompactionCount;
        }
    }
    return preserved;
}
function archiveSessionTranscriptsForSession(params) {
    return archiveSessionTranscriptsForSessionDetailed(params).map((entry) => entry.archivedPath);
}
function archiveSessionTranscriptsForSessionDetailed(params) {
    if (!params.sessionId) {
        return [];
    }
    return (0, session_transcript_files_fs_js_1.archiveSessionTranscriptsDetailed)({
        sessionId: params.sessionId,
        storePath: params.storePath,
        sessionFile: params.sessionFile,
        agentId: params.agentId,
        reason: params.reason,
    });
}
function emitGatewaySessionEndPluginHook(params) {
    if (!params.sessionId) {
        return;
    }
    const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
    if (!hookRunner?.hasHooks("session_end")) {
        return;
    }
    const transcript = (0, session_transcript_files_fs_js_1.resolveStableSessionEndTranscript)({
        sessionId: params.sessionId,
        storePath: params.storePath,
        sessionFile: params.sessionFile,
        agentId: params.agentId,
        archivedTranscripts: params.archivedTranscripts,
    });
    const payload = (0, session_hooks_js_1.buildSessionEndHookPayload)({
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        cfg: params.cfg,
        reason: params.reason,
        sessionFile: transcript.sessionFile,
        transcriptArchived: transcript.transcriptArchived,
        nextSessionId: params.nextSessionId,
        nextSessionKey: params.nextSessionKey,
    });
    void hookRunner.runSessionEnd(payload.event, payload.context).catch((err) => {
        (0, globals_js_1.logVerbose)(`session_end hook failed: ${String(err)}`);
    });
}
function emitGatewaySessionStartPluginHook(params) {
    if (!params.sessionId) {
        return;
    }
    const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
    if (!hookRunner?.hasHooks("session_start")) {
        return;
    }
    const payload = (0, session_hooks_js_1.buildSessionStartHookPayload)({
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        cfg: params.cfg,
        resumedFrom: params.resumedFrom,
    });
    void hookRunner.runSessionStart(payload.event, payload.context).catch((err) => {
        (0, globals_js_1.logVerbose)(`session_start hook failed: ${String(err)}`);
    });
}
async function emitSessionUnboundLifecycleEvent(params) {
    const targetKind = (0, session_key_js_1.isSubagentSessionKey)(params.targetSessionKey) ? "subagent" : "acp";
    await (0, session_binding_service_js_1.getSessionBindingService)().unbind({
        targetSessionKey: params.targetSessionKey,
        reason: params.reason,
    });
    if (params.emitHooks === false) {
        return;
    }
    const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
    if (!hookRunner?.hasHooks("subagent_ended")) {
        return;
    }
    await hookRunner.runSubagentEnded({
        targetSessionKey: params.targetSessionKey,
        targetKind,
        reason: params.reason,
        sendFarewell: true,
        outcome: params.reason === "session-reset" ? "reset" : "deleted",
    }, {
        childSessionKey: params.targetSessionKey,
    });
}
async function ensureSessionRuntimeCleanup(params) {
    const closeTrackedBrowserTabs = async () => {
        const closeKeys = new Set([
            params.key,
            params.target.canonicalKey,
            ...params.target.storeKeys,
            params.sessionId ?? "",
        ]);
        return await (0, browser_maintenance_js_1.closeTrackedBrowserTabsForSessions)({
            sessionKeys: [...closeKeys],
            onWarn: (message) => (0, globals_js_1.logVerbose)(message),
        });
    };
    const queueKeys = new Set(params.target.storeKeys);
    queueKeys.add(params.target.canonicalKey);
    if (params.sessionId) {
        queueKeys.add(params.sessionId);
    }
    (0, queue_js_1.clearSessionQueues)([...queueKeys]);
    (0, abort_js_1.stopSubagentsForRequester)({ cfg: params.cfg, requesterSessionKey: params.target.canonicalKey });
    if (!params.sessionId) {
        (0, bootstrap_cache_js_1.clearBootstrapSnapshot)(params.target.canonicalKey);
        await closeTrackedBrowserTabs();
        return undefined;
    }
    (0, pi_embedded_js_1.abortEmbeddedPiRun)(params.sessionId);
    const ended = await (0, pi_embedded_js_1.waitForEmbeddedPiRunEnd)(params.sessionId, 15000);
    (0, bootstrap_cache_js_1.clearBootstrapSnapshot)(params.target.canonicalKey);
    if (ended) {
        await closeTrackedBrowserTabs();
        return undefined;
    }
    return (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, `Session ${params.key} is still active; try again in a moment.`);
}
async function runAcpCleanupStep(params) {
    let timer;
    const timeoutPromise = new Promise((resolve) => {
        timer = setTimeout(() => resolve({ status: "timeout" }), ACP_RUNTIME_CLEANUP_TIMEOUT_MS);
    });
    const opPromise = params
        .op()
        .then(() => ({ status: "ok" }))
        .catch((error) => ({ status: "error", error }));
    const outcome = await Promise.race([opPromise, timeoutPromise]);
    if (timer) {
        clearTimeout(timer);
    }
    return outcome;
}
async function closeAcpRuntimeForSession(params) {
    if (!params.entry?.acp) {
        return undefined;
    }
    const acpManager = (0, manager_js_1.getAcpSessionManager)();
    const cancelOutcome = await runAcpCleanupStep({
        op: async () => {
            await acpManager.cancelSession({
                cfg: params.cfg,
                sessionKey: params.sessionKey,
                reason: params.reason,
            });
        },
    });
    if (cancelOutcome.status === "timeout") {
        return (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, `Session ${params.sessionKey} is still active; try again in a moment.`);
    }
    if (cancelOutcome.status === "error") {
        (0, globals_js_1.logVerbose)(`sessions.${params.reason}: ACP cancel failed for ${params.sessionKey}: ${String(cancelOutcome.error)}`);
    }
    const closeOutcome = await runAcpCleanupStep({
        op: async () => {
            await acpManager.closeSession({
                cfg: params.cfg,
                sessionKey: params.sessionKey,
                reason: params.reason,
                discardPersistentState: true,
                requireAcpSession: false,
                allowBackendUnavailable: true,
            });
        },
    });
    if (closeOutcome.status === "timeout") {
        return (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, `Session ${params.sessionKey} is still active; try again in a moment.`);
    }
    if (closeOutcome.status === "error") {
        (0, globals_js_1.logVerbose)(`sessions.${params.reason}: ACP runtime close failed for ${params.sessionKey}: ${String(closeOutcome.error)}`);
    }
    await ensureFreshAcpResetState({
        cfg: params.cfg,
        sessionKey: params.sessionKey,
        reason: params.reason,
        entry: params.entry,
    });
    return undefined;
}
function buildPendingAcpMeta(base, now) {
    const currentIdentity = base.identity;
    const nextIdentity = currentIdentity
        ? {
            state: "pending",
            ...(currentIdentity.acpxRecordId ? { acpxRecordId: currentIdentity.acpxRecordId } : {}),
            source: currentIdentity.source,
            lastUpdatedAt: now,
        }
        : undefined;
    return {
        backend: base.backend,
        agent: base.agent,
        runtimeSessionName: base.runtimeSessionName,
        ...(nextIdentity ? { identity: nextIdentity } : {}),
        mode: base.mode,
        ...(base.runtimeOptions ? { runtimeOptions: base.runtimeOptions } : {}),
        ...(base.cwd ? { cwd: base.cwd } : {}),
        state: "idle",
        lastActivityAt: now,
    };
}
async function ensureFreshAcpResetState(params) {
    if (params.reason !== "session-reset" || !params.entry?.acp) {
        return;
    }
    const latestMeta = (0, session_meta_js_1.readAcpSessionEntry)({
        cfg: params.cfg,
        sessionKey: params.sessionKey,
    })?.acp;
    if (!latestMeta?.identity ||
        latestMeta.identity.state !== "resolved" ||
        (!latestMeta.identity.acpxSessionId && !latestMeta.identity.agentSessionId)) {
        return;
    }
    const backendId = (latestMeta.backend || params.cfg.acp?.backend || "").trim() || undefined;
    try {
        await (0, registry_js_1.getAcpRuntimeBackend)(backendId)?.runtime.prepareFreshSession?.({
            sessionKey: params.sessionKey,
        });
    }
    catch (error) {
        (0, globals_js_1.logVerbose)(`sessions.${params.reason}: ACP prepareFreshSession failed for ${params.sessionKey}: ${String(error)}`);
    }
    const now = Date.now();
    await (0, session_meta_js_1.upsertAcpSessionMeta)({
        cfg: params.cfg,
        sessionKey: params.sessionKey,
        mutate: (current, entry) => {
            const base = current ?? entry?.acp;
            if (!base) {
                return null;
            }
            return buildPendingAcpMeta(base, now);
        },
    });
}
async function cleanupSessionBeforeMutation(params) {
    const cleanupError = await ensureSessionRuntimeCleanup({
        cfg: params.cfg,
        key: params.key,
        target: params.target,
        sessionId: params.entry?.sessionId,
    });
    if (cleanupError) {
        return cleanupError;
    }
    return await closeAcpRuntimeForSession({
        cfg: params.cfg,
        sessionKey: params.legacyKey ?? params.canonicalKey ?? params.target.canonicalKey ?? params.key,
        entry: params.entry,
        reason: params.reason,
    });
}
function emitGatewayBeforeResetPluginHook(params) {
    const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
    if (!hookRunner?.hasHooks("before_reset")) {
        return;
    }
    const sessionKey = params.target.canonicalKey ?? params.key;
    const sessionId = params.entry?.sessionId;
    const sessionFile = params.entry?.sessionFile;
    const agentId = (0, session_key_js_1.normalizeAgentId)(params.target.agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg));
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, agentId);
    let messages = [];
    try {
        if (typeof sessionId === "string" && sessionId.trim().length > 0) {
            messages = (0, session_utils_js_1.readSessionMessages)(sessionId, params.storePath, sessionFile);
        }
    }
    catch (err) {
        (0, globals_js_1.logVerbose)(`before_reset: failed to read session messages for ${sessionId ?? "(none)"}; firing hook with empty messages (${String(err)})`);
    }
    void hookRunner
        .runBeforeReset({
        sessionFile,
        messages,
        reason: params.reason,
    }, {
        agentId,
        sessionKey,
        sessionId,
        workspaceDir,
    })
        .catch((err) => {
        (0, globals_js_1.logVerbose)(`before_reset hook failed: ${String(err)}`);
    });
}
async function performGatewaySessionReset(params) {
    const { cfg, target, storePath } = (() => {
        const cfg = (0, config_js_1.loadConfig)();
        const target = (0, session_utils_js_1.resolveGatewaySessionStoreTarget)({ cfg, key: params.key });
        return { cfg, target, storePath: target.storePath };
    })();
    const { entry, legacyKey, canonicalKey } = (0, session_utils_js_1.loadSessionEntry)(params.key);
    const hadExistingEntry = Boolean(entry);
    const agentId = (0, session_key_js_1.normalizeAgentId)(target.agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
    const hookEvent = (0, internal_hooks_js_1.createInternalHookEvent)("command", params.reason, target.canonicalKey ?? params.key, {
        sessionEntry: entry,
        previousSessionEntry: entry,
        commandSource: params.commandSource,
        cfg,
        workspaceDir,
    });
    await (0, internal_hooks_js_1.triggerInternalHook)(hookEvent);
    const mutationCleanupError = await cleanupSessionBeforeMutation({
        cfg,
        key: params.key,
        target,
        entry,
        legacyKey,
        canonicalKey,
        reason: "session-reset",
    });
    if (mutationCleanupError) {
        return { ok: false, error: mutationCleanupError };
    }
    let oldSessionId;
    let oldSessionFile;
    let resetSourceEntry;
    const next = await (0, sessions_js_1.updateSessionStore)(storePath, (store) => {
        const { primaryKey } = (0, session_utils_js_1.migrateAndPruneGatewaySessionStoreKey)({
            cfg,
            key: params.key,
            store,
        });
        const currentEntry = store[primaryKey];
        resetSourceEntry = currentEntry ? { ...currentEntry } : undefined;
        const parsed = (0, session_key_js_1.parseAgentSessionKey)(primaryKey);
        const sessionAgentId = (0, session_key_js_1.normalizeAgentId)(parsed?.agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
        const resetPreservedSelection = resolveResetPreservedSelection({
            entry: currentEntry,
        });
        const resetEntry = {
            ...stripRuntimeModelState(currentEntry),
            providerOverride: undefined,
            modelOverride: undefined,
            modelOverrideSource: undefined,
            authProfileOverride: undefined,
            authProfileOverrideSource: undefined,
            authProfileOverrideCompactionCount: undefined,
            ...resetPreservedSelection,
        };
        const resolvedModel = (0, session_utils_js_1.resolveSessionModelRef)(cfg, resetEntry, sessionAgentId);
        oldSessionId = currentEntry?.sessionId;
        oldSessionFile = currentEntry?.sessionFile;
        const now = Date.now();
        const nextSessionId = (0, node_crypto_1.randomUUID)();
        const sessionFile = (0, paths_js_1.resolveSessionFilePath)(nextSessionId, currentEntry?.sessionFile ? { sessionFile: currentEntry.sessionFile } : undefined, (0, paths_js_1.resolveSessionFilePathOptions)({
            storePath,
            agentId: sessionAgentId,
        }));
        const nextEntry = {
            sessionId: nextSessionId,
            sessionFile,
            updatedAt: now,
            systemSent: false,
            abortedLastRun: false,
            thinkingLevel: currentEntry?.thinkingLevel,
            fastMode: currentEntry?.fastMode,
            verboseLevel: currentEntry?.verboseLevel,
            traceLevel: currentEntry?.traceLevel,
            reasoningLevel: currentEntry?.reasoningLevel,
            elevatedLevel: currentEntry?.elevatedLevel,
            ttsAuto: currentEntry?.ttsAuto,
            execHost: currentEntry?.execHost,
            execSecurity: currentEntry?.execSecurity,
            execAsk: currentEntry?.execAsk,
            execNode: currentEntry?.execNode,
            responseUsage: currentEntry?.responseUsage,
            // Resets should keep the user's explicit selection, but clear any
            // temporary fallback model that was pinned during the previous run.
            ...resetPreservedSelection,
            groupActivation: currentEntry?.groupActivation,
            groupActivationNeedsSystemIntro: currentEntry?.groupActivationNeedsSystemIntro,
            chatType: currentEntry?.chatType,
            model: resolvedModel.model,
            modelProvider: resolvedModel.provider,
            contextTokens: resetEntry?.contextTokens,
            compactionCount: currentEntry?.compactionCount,
            compactionCheckpoints: currentEntry?.compactionCheckpoints,
            sendPolicy: currentEntry?.sendPolicy,
            queueMode: currentEntry?.queueMode,
            queueDebounceMs: currentEntry?.queueDebounceMs,
            queueCap: currentEntry?.queueCap,
            queueDrop: currentEntry?.queueDrop,
            spawnedBy: currentEntry?.spawnedBy,
            spawnedWorkspaceDir: currentEntry?.spawnedWorkspaceDir,
            parentSessionKey: currentEntry?.parentSessionKey,
            forkedFromParent: currentEntry?.forkedFromParent,
            spawnDepth: currentEntry?.spawnDepth,
            subagentRole: currentEntry?.subagentRole,
            subagentControlScope: currentEntry?.subagentControlScope,
            label: currentEntry?.label,
            displayName: currentEntry?.displayName,
            channel: currentEntry?.channel,
            groupId: currentEntry?.groupId,
            subject: currentEntry?.subject,
            groupChannel: currentEntry?.groupChannel,
            space: currentEntry?.space,
            origin: (0, sessions_js_1.snapshotSessionOrigin)(currentEntry),
            deliveryContext: currentEntry?.deliveryContext,
            cliSessionBindings: currentEntry?.cliSessionBindings,
            cliSessionIds: currentEntry?.cliSessionIds,
            claudeCliSessionId: currentEntry?.claudeCliSessionId,
            lastChannel: currentEntry?.lastChannel,
            lastTo: currentEntry?.lastTo,
            lastAccountId: currentEntry?.lastAccountId,
            lastThreadId: currentEntry?.lastThreadId,
            skillsSnapshot: currentEntry?.skillsSnapshot,
            acp: currentEntry?.acp,
            inputTokens: 0,
            outputTokens: 0,
            totalTokens: 0,
            totalTokensFresh: true,
        };
        store[primaryKey] = nextEntry;
        return nextEntry;
    });
    emitGatewayBeforeResetPluginHook({
        cfg,
        key: params.key,
        target,
        storePath,
        entry: resetSourceEntry,
        reason: params.reason,
    });
    const archivedTranscripts = archiveSessionTranscriptsForSessionDetailed({
        sessionId: oldSessionId,
        storePath,
        sessionFile: oldSessionFile,
        agentId: target.agentId,
        reason: "reset",
    });
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(next.sessionFile), { recursive: true });
    if (!node_fs_1.default.existsSync(next.sessionFile)) {
        const header = {
            type: "session",
            version: pi_coding_agent_1.CURRENT_SESSION_VERSION,
            id: next.sessionId,
            timestamp: new Date().toISOString(),
            cwd: process.cwd(),
        };
        node_fs_1.default.writeFileSync(next.sessionFile, `${JSON.stringify(header)}\n`, {
            encoding: "utf-8",
            mode: 0o600,
        });
    }
    emitGatewaySessionEndPluginHook({
        cfg,
        sessionKey: target.canonicalKey ?? params.key,
        sessionId: oldSessionId,
        storePath,
        sessionFile: oldSessionFile,
        agentId: target.agentId,
        reason: params.reason,
        archivedTranscripts,
        nextSessionId: next.sessionId,
    });
    emitGatewaySessionStartPluginHook({
        cfg,
        sessionKey: target.canonicalKey ?? params.key,
        sessionId: next.sessionId,
        resumedFrom: oldSessionId,
    });
    if (hadExistingEntry) {
        await emitSessionUnboundLifecycleEvent({
            targetSessionKey: target.canonicalKey ?? params.key,
            reason: "session-reset",
        });
    }
    return { ok: true, key: target.canonicalKey, entry: next };
}
