"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.splitModelRef = exports.decodeStrictBase64 = exports.SUBAGENT_SPAWN_SANDBOX_MODES = exports.SUBAGENT_SPAWN_MODES = exports.SUBAGENT_SPAWN_SESSION_ACCEPTED_NOTE = exports.SUBAGENT_SPAWN_ACCEPTED_NOTE = void 0;
exports.spawnSubagentDirect = spawnSubagentDirect;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = require("node:fs");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const spawned_context_js_1 = require("./spawned-context.js");
const subagent_attachments_js_1 = require("./subagent-attachments.js");
Object.defineProperty(exports, "decodeStrictBase64", { enumerable: true, get: function () { return subagent_attachments_js_1.decodeStrictBase64; } });
const subagent_capabilities_js_1 = require("./subagent-capabilities.js");
const subagent_depth_js_1 = require("./subagent-depth.js");
const subagent_registry_js_1 = require("./subagent-registry.js");
const subagent_spawn_accepted_note_js_1 = require("./subagent-spawn-accepted-note.js");
var subagent_spawn_accepted_note_js_2 = require("./subagent-spawn-accepted-note.js");
Object.defineProperty(exports, "SUBAGENT_SPAWN_ACCEPTED_NOTE", { enumerable: true, get: function () { return subagent_spawn_accepted_note_js_2.SUBAGENT_SPAWN_ACCEPTED_NOTE; } });
Object.defineProperty(exports, "SUBAGENT_SPAWN_SESSION_ACCEPTED_NOTE", { enumerable: true, get: function () { return subagent_spawn_accepted_note_js_2.SUBAGENT_SPAWN_SESSION_ACCEPTED_NOTE; } });
const subagent_spawn_plan_js_1 = require("./subagent-spawn-plan.js");
const subagent_spawn_runtime_js_1 = require("./subagent-spawn.runtime.js");
var subagent_spawn_types_js_1 = require("./subagent-spawn.types.js");
Object.defineProperty(exports, "SUBAGENT_SPAWN_MODES", { enumerable: true, get: function () { return subagent_spawn_types_js_1.SUBAGENT_SPAWN_MODES; } });
Object.defineProperty(exports, "SUBAGENT_SPAWN_SANDBOX_MODES", { enumerable: true, get: function () { return subagent_spawn_types_js_1.SUBAGENT_SPAWN_SANDBOX_MODES; } });
const defaultSubagentSpawnDeps = {
    callGateway: subagent_spawn_runtime_js_1.callGateway,
    getGlobalHookRunner: subagent_spawn_runtime_js_1.getGlobalHookRunner,
    loadConfig: subagent_spawn_runtime_js_1.loadConfig,
    updateSessionStore: subagent_spawn_runtime_js_1.updateSessionStore,
};
let subagentSpawnDeps = defaultSubagentSpawnDeps;
var subagent_spawn_plan_js_2 = require("./subagent-spawn-plan.js");
Object.defineProperty(exports, "splitModelRef", { enumerable: true, get: function () { return subagent_spawn_plan_js_2.splitModelRef; } });
async function updateSubagentSessionStore(storePath, mutator) {
    return await subagentSpawnDeps.updateSessionStore(storePath, mutator);
}
async function callSubagentGateway(params) {
    // Subagent lifecycle requires methods spanning multiple scope tiers
    // (sessions.patch / sessions.delete → admin, agent → write).  When each call
    // independently negotiates least-privilege scopes the first connection pairs
    // at a lower tier and every subsequent higher-tier call triggers a
    // scope-upgrade handshake that headless gateway-client connections cannot
    // complete interactively, causing close(1008) "pairing required" (#59428).
    //
    // Only admin-only methods are pinned to ADMIN_SCOPE; other methods (e.g.
    // "agent" → write) keep their least-privilege scope so that the gateway does
    // not treat the caller as owner (senderIsOwner) and expose owner-only tools.
    const scopes = params.scopes ?? ((0, subagent_spawn_runtime_js_1.isAdminOnlyMethod)(params.method) ? [subagent_spawn_runtime_js_1.ADMIN_SCOPE] : undefined);
    return await subagentSpawnDeps.callGateway({
        ...params,
        ...(scopes != null ? { scopes } : {}),
    });
}
function readGatewayRunId(response) {
    if (!response || typeof response !== "object") {
        return undefined;
    }
    const { runId } = response;
    return typeof runId === "string" && runId ? runId : undefined;
}
function loadSubagentConfig() {
    return subagentSpawnDeps.loadConfig();
}
async function persistInitialChildSessionRuntimeModel(params) {
    const { provider, model } = (0, subagent_spawn_plan_js_1.splitModelRef)(params.resolvedModel);
    if (!model) {
        return undefined;
    }
    try {
        const target = (0, subagent_spawn_runtime_js_1.resolveGatewaySessionStoreTarget)({
            cfg: params.cfg,
            key: params.childSessionKey,
        });
        await updateSubagentSessionStore(target.storePath, (store) => {
            (0, subagent_spawn_runtime_js_1.pruneLegacyStoreKeys)({
                store,
                canonicalKey: target.canonicalKey,
                candidates: target.storeKeys,
            });
            store[target.canonicalKey] = (0, subagent_spawn_runtime_js_1.mergeSessionEntry)(store[target.canonicalKey], {
                model,
                ...(provider ? { modelProvider: provider } : {}),
            });
        });
        return undefined;
    }
    catch (err) {
        return err instanceof Error ? err.message : typeof err === "string" ? err : "error";
    }
}
function sanitizeMountPathHint(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    // Prevent prompt injection via control/newline characters in system prompt hints.
    // eslint-disable-next-line no-control-regex
    if (/[\r\n\u0000-\u001F\u007F\u0085\u2028\u2029]/.test(trimmed)) {
        return undefined;
    }
    if (!/^[A-Za-z0-9._\-/:]+$/.test(trimmed)) {
        return undefined;
    }
    return trimmed;
}
async function cleanupProvisionalSession(childSessionKey, options) {
    try {
        await callSubagentGateway({
            method: "sessions.delete",
            params: {
                key: childSessionKey,
                emitLifecycleHooks: options?.emitLifecycleHooks === true,
                deleteTranscript: options?.deleteTranscript === true,
            },
            timeoutMs: 10000,
        });
    }
    catch {
        // Best-effort cleanup only.
    }
}
async function cleanupFailedSpawnBeforeAgentStart(params) {
    if (params.attachmentAbsDir) {
        try {
            await node_fs_1.promises.rm(params.attachmentAbsDir, { recursive: true, force: true });
        }
        catch {
            // Best-effort cleanup only.
        }
    }
    await cleanupProvisionalSession(params.childSessionKey, {
        emitLifecycleHooks: params.emitLifecycleHooks,
        deleteTranscript: params.deleteTranscript,
    });
}
function resolveSpawnMode(params) {
    if (params.requestedMode === "run" || params.requestedMode === "session") {
        return params.requestedMode;
    }
    // Thread-bound spawns should default to persistent sessions.
    return params.threadRequested ? "session" : "run";
}
function summarizeError(err) {
    if (err instanceof Error) {
        return err.message;
    }
    if (typeof err === "string") {
        return err;
    }
    return "error";
}
async function ensureThreadBindingForSubagentSpawn(params) {
    const hookRunner = params.hookRunner;
    if (!hookRunner?.hasHooks("subagent_spawning")) {
        return {
            status: "error",
            error: "thread=true is unavailable because no channel plugin registered subagent_spawning hooks.",
        };
    }
    try {
        const result = await hookRunner.runSubagentSpawning({
            childSessionKey: params.childSessionKey,
            agentId: params.agentId,
            label: params.label,
            mode: params.mode,
            requester: params.requester,
            threadRequested: true,
        }, {
            childSessionKey: params.childSessionKey,
            requesterSessionKey: params.requesterSessionKey,
        });
        if (result?.status === "error") {
            const error = result.error.trim();
            return {
                status: "error",
                error: error || "Failed to prepare thread binding for this subagent session.",
            };
        }
        if (result?.status !== "ok" || !result.threadBindingReady) {
            return {
                status: "error",
                error: "Unable to create or bind a thread for this subagent session. Session mode is unavailable for this target.",
            };
        }
        const deliveryOrigin = (0, subagent_spawn_runtime_js_1.normalizeDeliveryContext)(result.deliveryOrigin);
        return {
            status: "ok",
            ...(deliveryOrigin ? { deliveryOrigin } : {}),
        };
    }
    catch (err) {
        return {
            status: "error",
            error: `Thread bind failed: ${summarizeError(err)}`,
        };
    }
}
function hasRoutableDeliveryOrigin(origin) {
    return Boolean(origin?.channel && origin.to);
}
async function spawnSubagentDirect(params, ctx) {
    const task = params.task;
    const label = params.label?.trim() || "";
    const requestedAgentId = params.agentId?.trim();
    // Reject malformed agentId before normalizeAgentId can mangle it.
    // Without this gate, error-message strings like "Agent not found: xyz" pass
    // through normalizeAgentId and become "agent-not-found--xyz", which later
    // creates ghost workspace directories and triggers cascading cron loops (#31311).
    if (requestedAgentId && !(0, session_key_js_1.isValidAgentId)(requestedAgentId)) {
        return {
            status: "error",
            error: `Invalid agentId "${requestedAgentId}". Agent IDs must match [a-z0-9][a-z0-9_-]{0,63}. Use agents_list to discover valid targets.`,
        };
    }
    const modelOverride = params.model;
    const thinkingOverrideRaw = params.thinking;
    const requestThreadBinding = params.thread === true;
    const sandboxMode = params.sandbox === "require" ? "require" : "inherit";
    const spawnMode = resolveSpawnMode({
        requestedMode: params.mode,
        threadRequested: requestThreadBinding,
    });
    if (spawnMode === "session" && !requestThreadBinding) {
        return {
            status: "error",
            error: 'mode="session" requires thread=true so the subagent can stay bound to a thread.',
        };
    }
    const cleanup = spawnMode === "session"
        ? "keep"
        : params.cleanup === "keep" || params.cleanup === "delete"
            ? params.cleanup
            : "keep";
    const expectsCompletionMessage = params.expectsCompletionMessage !== false;
    const requesterOrigin = (0, subagent_spawn_runtime_js_1.normalizeDeliveryContext)({
        channel: ctx.agentChannel,
        accountId: ctx.agentAccountId,
        to: ctx.agentTo,
        threadId: ctx.agentThreadId,
    });
    let childSessionOrigin = requesterOrigin;
    const hookRunner = subagentSpawnDeps.getGlobalHookRunner();
    const cfg = loadSubagentConfig();
    // When agent omits runTimeoutSeconds, use the config default.
    // Falls back to 0 (no timeout) if config key is also unset,
    // preserving current behavior for existing deployments.
    const runTimeoutSeconds = (0, subagent_spawn_plan_js_1.resolveConfiguredSubagentRunTimeoutSeconds)({
        cfg,
        runTimeoutSeconds: params.runTimeoutSeconds,
    });
    let modelApplied = false;
    let threadBindingReady = false;
    let hasBoundThreadDeliveryOrigin = false;
    const { mainKey, alias } = (0, subagent_spawn_runtime_js_1.resolveMainSessionAlias)(cfg);
    const requesterSessionKey = ctx.agentSessionKey;
    const requesterInternalKey = requesterSessionKey
        ? (0, subagent_spawn_runtime_js_1.resolveInternalSessionKey)({
            key: requesterSessionKey,
            alias,
            mainKey,
        })
        : alias;
    const requesterDisplayKey = (0, subagent_spawn_runtime_js_1.resolveDisplaySessionKey)({
        key: requesterInternalKey,
        alias,
        mainKey,
    });
    const callerDepth = (0, subagent_depth_js_1.getSubagentDepthFromSessionStore)(requesterInternalKey, { cfg });
    const maxSpawnDepth = cfg.agents?.defaults?.subagents?.maxSpawnDepth ?? subagent_spawn_runtime_js_1.DEFAULT_SUBAGENT_MAX_SPAWN_DEPTH;
    if (callerDepth >= maxSpawnDepth) {
        return {
            status: "forbidden",
            error: `sessions_spawn is not allowed at this depth (current depth: ${callerDepth}, max: ${maxSpawnDepth})`,
        };
    }
    const maxChildren = cfg.agents?.defaults?.subagents?.maxChildrenPerAgent ?? 5;
    const activeChildren = (0, subagent_registry_js_1.countActiveRunsForSession)(requesterInternalKey);
    if (activeChildren >= maxChildren) {
        return {
            status: "forbidden",
            error: `sessions_spawn has reached max active children for this session (${activeChildren}/${maxChildren})`,
        };
    }
    const requesterAgentId = (0, session_key_js_1.normalizeAgentId)(ctx.requesterAgentIdOverride ?? (0, session_key_js_1.parseAgentSessionKey)(requesterInternalKey)?.agentId);
    const requireAgentId = (0, subagent_spawn_runtime_js_1.resolveAgentConfig)(cfg, requesterAgentId)?.subagents?.requireAgentId ??
        cfg.agents?.defaults?.subagents?.requireAgentId ??
        false;
    if (requireAgentId && !requestedAgentId?.trim()) {
        return {
            status: "forbidden",
            error: "sessions_spawn requires explicit agentId when requireAgentId is configured. Use agents_list to see allowed agent ids.",
        };
    }
    const targetAgentId = requestedAgentId ? (0, session_key_js_1.normalizeAgentId)(requestedAgentId) : requesterAgentId;
    if (targetAgentId !== requesterAgentId) {
        const allowAgents = (0, subagent_spawn_runtime_js_1.resolveAgentConfig)(cfg, requesterAgentId)?.subagents?.allowAgents ??
            cfg?.agents?.defaults?.subagents?.allowAgents ??
            [];
        const allowAny = allowAgents.some((value) => value.trim() === "*");
        const normalizedTargetId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(targetAgentId);
        const allowSet = new Set(allowAgents
            .filter((value) => value.trim() && value.trim() !== "*")
            .map((value) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, session_key_js_1.normalizeAgentId)(value))));
        if (!allowAny && !allowSet.has(normalizedTargetId)) {
            const allowedText = allowSet.size > 0 ? Array.from(allowSet).join(", ") : "none";
            return {
                status: "forbidden",
                error: `agentId is not allowed for sessions_spawn (allowed: ${allowedText})`,
            };
        }
    }
    const childSessionKey = `agent:${targetAgentId}:subagent:${node_crypto_1.default.randomUUID()}`;
    const requesterRuntime = (0, subagent_spawn_runtime_js_1.resolveSandboxRuntimeStatus)({
        cfg,
        sessionKey: requesterInternalKey,
    });
    const childRuntime = (0, subagent_spawn_runtime_js_1.resolveSandboxRuntimeStatus)({
        cfg,
        sessionKey: childSessionKey,
    });
    if (!childRuntime.sandboxed && (requesterRuntime.sandboxed || sandboxMode === "require")) {
        if (requesterRuntime.sandboxed) {
            return {
                status: "forbidden",
                error: "Sandboxed sessions cannot spawn unsandboxed subagents. Set a sandboxed target agent or use the same agent runtime.",
            };
        }
        return {
            status: "forbidden",
            error: 'sessions_spawn sandbox="require" needs a sandboxed target runtime. Pick a sandboxed agentId or use sandbox="inherit".',
        };
    }
    const childDepth = callerDepth + 1;
    const spawnedByKey = requesterInternalKey;
    const childCapabilities = (0, subagent_capabilities_js_1.resolveSubagentCapabilities)({
        depth: childDepth,
        maxSpawnDepth,
    });
    const targetAgentConfig = (0, subagent_spawn_runtime_js_1.resolveAgentConfig)(cfg, targetAgentId);
    const plan = (0, subagent_spawn_plan_js_1.resolveSubagentModelAndThinkingPlan)({
        cfg,
        targetAgentId,
        targetAgentConfig,
        modelOverride,
        thinkingOverrideRaw,
    });
    if (plan.status === "error") {
        return {
            status: "error",
            error: plan.error,
        };
    }
    const { resolvedModel, thinkingOverride } = plan;
    const patchChildSession = async (patch) => {
        try {
            await callSubagentGateway({
                method: "sessions.patch",
                params: { key: childSessionKey, ...patch },
                timeoutMs: 10000,
            });
            return undefined;
        }
        catch (err) {
            return err instanceof Error ? err.message : typeof err === "string" ? err : "error";
        }
    };
    const initialChildSessionPatch = {
        spawnDepth: childDepth,
        subagentRole: childCapabilities.role === "main" ? null : childCapabilities.role,
        subagentControlScope: childCapabilities.controlScope,
        ...plan.initialSessionPatch,
    };
    const initialPatchError = await patchChildSession(initialChildSessionPatch);
    if (initialPatchError) {
        return {
            status: "error",
            error: initialPatchError,
            childSessionKey,
        };
    }
    if (resolvedModel) {
        const runtimeModelPersistError = await persistInitialChildSessionRuntimeModel({
            cfg,
            childSessionKey,
            resolvedModel,
        });
        if (runtimeModelPersistError) {
            try {
                await callSubagentGateway({
                    method: "sessions.delete",
                    params: { key: childSessionKey, emitLifecycleHooks: false },
                    timeoutMs: 10000,
                });
            }
            catch {
                // Best-effort cleanup only.
            }
            return {
                status: "error",
                error: runtimeModelPersistError,
                childSessionKey,
            };
        }
        modelApplied = true;
    }
    if (requestThreadBinding) {
        const bindResult = await ensureThreadBindingForSubagentSpawn({
            hookRunner,
            childSessionKey,
            agentId: targetAgentId,
            label: label || undefined,
            mode: spawnMode,
            requesterSessionKey: requesterInternalKey,
            requester: {
                channel: requesterOrigin?.channel,
                accountId: requesterOrigin?.accountId,
                to: requesterOrigin?.to,
                threadId: requesterOrigin?.threadId,
            },
        });
        if (bindResult.status === "error") {
            try {
                await callSubagentGateway({
                    method: "sessions.delete",
                    params: { key: childSessionKey, emitLifecycleHooks: false },
                    timeoutMs: 10000,
                });
            }
            catch {
                // Best-effort cleanup only.
            }
            return {
                status: "error",
                error: bindResult.error,
                childSessionKey,
            };
        }
        threadBindingReady = true;
        hasBoundThreadDeliveryOrigin = hasRoutableDeliveryOrigin(bindResult.deliveryOrigin);
        childSessionOrigin =
            (0, subagent_spawn_runtime_js_1.mergeDeliveryContext)(bindResult.deliveryOrigin, requesterOrigin) ?? childSessionOrigin;
    }
    const mountPathHint = sanitizeMountPathHint(params.attachMountPath);
    let childSystemPrompt = (0, subagent_spawn_runtime_js_1.buildSubagentSystemPrompt)({
        requesterSessionKey,
        requesterOrigin: childSessionOrigin,
        childSessionKey,
        label: label || undefined,
        task,
        acpEnabled: cfg.acp?.enabled !== false && !childRuntime.sandboxed,
        childDepth,
        maxSpawnDepth,
    });
    let retainOnSessionKeep = false;
    let attachmentsReceipt;
    let attachmentAbsDir;
    let attachmentRootDir;
    const materializedAttachments = await (0, subagent_attachments_js_1.materializeSubagentAttachments)({
        config: cfg,
        targetAgentId,
        attachments: params.attachments,
        mountPathHint,
    });
    if (materializedAttachments && materializedAttachments.status !== "ok") {
        await cleanupProvisionalSession(childSessionKey, {
            emitLifecycleHooks: threadBindingReady,
            deleteTranscript: true,
        });
        return {
            status: materializedAttachments.status,
            error: materializedAttachments.error,
        };
    }
    if (materializedAttachments?.status === "ok") {
        retainOnSessionKeep = materializedAttachments.retainOnSessionKeep;
        attachmentsReceipt = materializedAttachments.receipt;
        attachmentAbsDir = materializedAttachments.absDir;
        attachmentRootDir = materializedAttachments.rootDir;
        childSystemPrompt = `${childSystemPrompt}\n\n${materializedAttachments.systemPromptSuffix}`;
    }
    const bootstrapContextMode = params.lightContext
        ? "lightweight"
        : undefined;
    const childTaskMessage = [
        `[Subagent Context] You are running as a subagent (depth ${childDepth}/${maxSpawnDepth}). Results auto-announce to your requester; do not busy-poll for status.`,
        spawnMode === "session"
            ? "[Subagent Context] This subagent session is persistent and remains available for thread follow-up messages."
            : undefined,
        `[Subagent Task]: ${task}`,
    ]
        .filter((line) => Boolean(line))
        .join("\n\n");
    const toolSpawnMetadata = (0, spawned_context_js_1.mapToolContextToSpawnedRunMetadata)({
        agentGroupId: ctx.agentGroupId,
        agentGroupChannel: ctx.agentGroupChannel,
        agentGroupSpace: ctx.agentGroupSpace,
        workspaceDir: ctx.workspaceDir,
    });
    const spawnedMetadata = (0, spawned_context_js_1.normalizeSpawnedRunMetadata)({
        spawnedBy: spawnedByKey,
        ...toolSpawnMetadata,
        workspaceDir: (0, spawned_context_js_1.resolveSpawnedWorkspaceInheritance)({
            config: cfg,
            targetAgentId,
            // For cross-agent spawns, ignore the caller's inherited workspace;
            // let targetAgentId resolve the correct workspace instead.
            explicitWorkspaceDir: targetAgentId !== requesterAgentId ? undefined : toolSpawnMetadata.workspaceDir,
        }),
    });
    const spawnLineagePatchError = await patchChildSession({
        spawnedBy: spawnedByKey,
        ...(spawnedMetadata.workspaceDir ? { spawnedWorkspaceDir: spawnedMetadata.workspaceDir } : {}),
    });
    if (spawnLineagePatchError) {
        await cleanupFailedSpawnBeforeAgentStart({
            childSessionKey,
            attachmentAbsDir,
            emitLifecycleHooks: threadBindingReady,
            deleteTranscript: true,
        });
        return {
            status: "error",
            error: spawnLineagePatchError,
            childSessionKey,
        };
    }
    const childIdem = node_crypto_1.default.randomUUID();
    let childRunId = childIdem;
    const deliverInitialChildRunDirectly = requestThreadBinding && spawnMode === "session" && hasBoundThreadDeliveryOrigin;
    const shouldAnnounceCompletion = deliverInitialChildRunDirectly
        ? false
        : expectsCompletionMessage;
    try {
        const { spawnedBy: _spawnedBy, workspaceDir: _workspaceDir, ...publicSpawnedMetadata } = spawnedMetadata;
        const response = await callSubagentGateway({
            method: "agent",
            params: {
                message: childTaskMessage,
                sessionKey: childSessionKey,
                channel: childSessionOrigin?.channel,
                to: childSessionOrigin?.to ?? undefined,
                accountId: childSessionOrigin?.accountId ?? undefined,
                threadId: childSessionOrigin?.threadId != null ? String(childSessionOrigin.threadId) : undefined,
                idempotencyKey: childIdem,
                deliver: deliverInitialChildRunDirectly,
                lane: subagent_spawn_runtime_js_1.AGENT_LANE_SUBAGENT,
                extraSystemPrompt: childSystemPrompt,
                thinking: thinkingOverride,
                timeout: runTimeoutSeconds,
                label: label || undefined,
                ...(bootstrapContextMode
                    ? {
                        bootstrapContextMode,
                        bootstrapContextRunKind: "default",
                    }
                    : {}),
                ...publicSpawnedMetadata,
            },
            timeoutMs: 10000,
        });
        const runId = readGatewayRunId(response);
        if (runId) {
            childRunId = runId;
        }
    }
    catch (err) {
        if (attachmentAbsDir) {
            try {
                await node_fs_1.promises.rm(attachmentAbsDir, { recursive: true, force: true });
            }
            catch {
                // Best-effort cleanup only.
            }
        }
        let emitLifecycleHooks = false;
        if (threadBindingReady) {
            const hasEndedHook = hookRunner?.hasHooks("subagent_ended") === true;
            let endedHookEmitted = false;
            if (hasEndedHook) {
                try {
                    await hookRunner?.runSubagentEnded({
                        targetSessionKey: childSessionKey,
                        targetKind: "subagent",
                        reason: "spawn-failed",
                        sendFarewell: true,
                        accountId: childSessionOrigin?.accountId,
                        runId: childRunId,
                        outcome: "error",
                        error: "Session failed to start",
                    }, {
                        runId: childRunId,
                        childSessionKey,
                        requesterSessionKey: requesterInternalKey,
                    });
                    endedHookEmitted = true;
                }
                catch {
                    // Spawn should still return an actionable error even if cleanup hooks fail.
                }
            }
            emitLifecycleHooks = !endedHookEmitted;
        }
        // Always delete the provisional child session after a failed spawn attempt.
        // If we already emitted subagent_ended above, suppress a duplicate lifecycle hook.
        try {
            await callSubagentGateway({
                method: "sessions.delete",
                params: {
                    key: childSessionKey,
                    deleteTranscript: true,
                    emitLifecycleHooks,
                },
                timeoutMs: 10000,
            });
        }
        catch {
            // Best-effort only.
        }
        const messageText = summarizeError(err);
        return {
            status: "error",
            error: messageText,
            childSessionKey,
            runId: childRunId,
        };
    }
    try {
        (0, subagent_registry_js_1.registerSubagentRun)({
            runId: childRunId,
            childSessionKey,
            controllerSessionKey: requesterInternalKey,
            requesterSessionKey: requesterInternalKey,
            requesterOrigin: childSessionOrigin,
            requesterDisplayKey,
            task,
            cleanup,
            label: label || undefined,
            model: resolvedModel,
            workspaceDir: spawnedMetadata.workspaceDir,
            runTimeoutSeconds,
            expectsCompletionMessage: shouldAnnounceCompletion,
            spawnMode,
            attachmentsDir: attachmentAbsDir,
            attachmentsRootDir: attachmentRootDir,
            retainAttachmentsOnKeep: retainOnSessionKeep,
        });
    }
    catch (err) {
        if (attachmentAbsDir) {
            try {
                await node_fs_1.promises.rm(attachmentAbsDir, { recursive: true, force: true });
            }
            catch {
                // Best-effort cleanup only.
            }
        }
        try {
            await callSubagentGateway({
                method: "sessions.delete",
                params: {
                    key: childSessionKey,
                    deleteTranscript: true,
                    emitLifecycleHooks: threadBindingReady,
                },
                timeoutMs: 10000,
            });
        }
        catch {
            // Best-effort cleanup only.
        }
        return {
            status: "error",
            error: `Failed to register subagent run: ${summarizeError(err)}`,
            childSessionKey,
            runId: childRunId,
        };
    }
    if (hookRunner?.hasHooks("subagent_spawned")) {
        try {
            await hookRunner.runSubagentSpawned({
                runId: childRunId,
                childSessionKey,
                agentId: targetAgentId,
                label: label || undefined,
                requester: {
                    channel: requesterOrigin?.channel,
                    accountId: requesterOrigin?.accountId,
                    to: requesterOrigin?.to,
                    threadId: requesterOrigin?.threadId,
                },
                threadRequested: requestThreadBinding,
                mode: spawnMode,
            }, {
                runId: childRunId,
                childSessionKey,
                requesterSessionKey: requesterInternalKey,
            });
        }
        catch {
            // Spawn should still return accepted if spawn lifecycle hooks fail.
        }
    }
    // Emit lifecycle event so the gateway can broadcast sessions.changed to SSE subscribers.
    (0, subagent_spawn_runtime_js_1.emitSessionLifecycleEvent)({
        sessionKey: childSessionKey,
        reason: "create",
        parentSessionKey: requesterInternalKey,
        label: label || undefined,
    });
    return {
        status: "accepted",
        childSessionKey,
        runId: childRunId,
        mode: spawnMode,
        note: (0, subagent_spawn_accepted_note_js_1.resolveSubagentSpawnAcceptedNote)({
            spawnMode,
            agentSessionKey: ctx.agentSessionKey,
        }),
        modelApplied: resolvedModel ? modelApplied : undefined,
        attachments: attachmentsReceipt,
    };
}
exports.__testing = {
    setDepsForTest(overrides) {
        subagentSpawnDeps = overrides
            ? {
                ...defaultSubagentSpawnDeps,
                ...overrides,
            }
            : defaultSubagentSpawnDeps;
    },
};
