"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AcpSessionManager = void 0;
const timeout_js_1 = require("../../agents/timeout.js");
const globals_js_1 = require("../../globals.js");
const errors_js_1 = require("../../infra/errors.js");
const session_key_js_1 = require("../../routing/session-key.js");
const session_key_utils_js_1 = require("../../sessions/session-key-utils.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const task_executor_js_1 = require("../../tasks/task-executor.js");
const errors_js_2 = require("../runtime/errors.js");
const session_identity_js_1 = require("../runtime/session-identity.js");
const manager_identity_reconcile_js_1 = require("./manager.identity-reconcile.js");
const manager_runtime_controls_js_1 = require("./manager.runtime-controls.js");
const manager_types_js_1 = require("./manager.types.js");
const manager_utils_js_1 = require("./manager.utils.js");
const runtime_cache_js_1 = require("./runtime-cache.js");
const runtime_options_js_1 = require("./runtime-options.js");
const session_actor_queue_js_1 = require("./session-actor-queue.js");
const ACP_TURN_TIMEOUT_GRACE_MS = 1000;
const ACP_TURN_TIMEOUT_CLEANUP_GRACE_MS = 2000;
const ACP_TURN_TIMEOUT_REASON = "turn-timeout";
const ACP_BACKGROUND_TASK_TEXT_MAX_LENGTH = 160;
const ACP_BACKGROUND_TASK_PROGRESS_MAX_LENGTH = 240;
function summarizeBackgroundTaskText(text) {
    const normalized = (0, runtime_options_js_1.normalizeText)(text) ?? "ACP background task";
    if (normalized.length <= ACP_BACKGROUND_TASK_TEXT_MAX_LENGTH) {
        return normalized;
    }
    return `${normalized.slice(0, ACP_BACKGROUND_TASK_TEXT_MAX_LENGTH - 1)}…`;
}
function appendBackgroundTaskProgressSummary(current, chunk) {
    const normalizedChunk = (0, runtime_options_js_1.normalizeText)(chunk)?.replace(/\s+/g, " ");
    if (!normalizedChunk) {
        return current;
    }
    const combined = current ? `${current} ${normalizedChunk}` : normalizedChunk;
    if (combined.length <= ACP_BACKGROUND_TASK_PROGRESS_MAX_LENGTH) {
        return combined;
    }
    return `${combined.slice(0, ACP_BACKGROUND_TASK_PROGRESS_MAX_LENGTH - 1)}…`;
}
function resolveBackgroundTaskFailureStatus(error) {
    return /\btimed out\b/i.test(error.message) ? "timed_out" : "failed";
}
function resolveBackgroundTaskTerminalResult(progressSummary) {
    const normalized = (0, runtime_options_js_1.normalizeText)(progressSummary)?.replace(/\s+/g, " ").trim();
    if (!normalized) {
        return {};
    }
    const permissionDeniedMatch = normalized.match(/\b(?:write failed:\s*)?permission denied(?: for (?<path>\S+))?\.?/i);
    if (permissionDeniedMatch) {
        const path = (0, runtime_options_js_1.normalizeText)(permissionDeniedMatch.groups?.path)?.replace(/[.,;:!?]+$/, "");
        return {
            terminalOutcome: "blocked",
            terminalSummary: path ? `Permission denied for ${path}.` : "Permission denied.",
        };
    }
    if (/\bneed a writable session\b/i.test(normalized) ||
        /\bfilesystem authorization\b/i.test(normalized) ||
        /`?apply_patch`?/i.test(normalized)) {
        return {
            terminalOutcome: "blocked",
            terminalSummary: "Writable session or apply_patch authorization required.",
        };
    }
    return {};
}
class AcpSessionManager {
    constructor(deps = manager_types_js_1.DEFAULT_DEPS) {
        this.deps = deps;
        this.actorQueue = new session_actor_queue_js_1.SessionActorQueue();
        this.actorTailBySession = this.actorQueue.getTailMapForTesting();
        this.runtimeCache = new runtime_cache_js_1.RuntimeCache();
        this.activeTurnBySession = new Map();
        this.turnLatencyStats = {
            completed: 0,
            failed: 0,
            totalMs: 0,
            maxMs: 0,
        };
        this.errorCountsByCode = new Map();
        this.evictedRuntimeCount = 0;
    }
    resolveSession(params) {
        const sessionKey = (0, manager_utils_js_1.canonicalizeAcpSessionKey)(params);
        if (!sessionKey) {
            return {
                kind: "none",
                sessionKey,
            };
        }
        const acp = this.deps.readSessionEntry({
            cfg: params.cfg,
            sessionKey,
        })?.acp;
        if (acp) {
            return {
                kind: "ready",
                sessionKey,
                meta: acp,
            };
        }
        if ((0, session_key_utils_js_1.isAcpSessionKey)(sessionKey)) {
            return {
                kind: "stale",
                sessionKey,
                error: (0, manager_utils_js_1.resolveMissingMetaError)(sessionKey),
            };
        }
        return {
            kind: "none",
            sessionKey,
        };
    }
    getObservabilitySnapshot(cfg) {
        const completedTurns = this.turnLatencyStats.completed + this.turnLatencyStats.failed;
        const averageLatencyMs = completedTurns > 0 ? Math.round(this.turnLatencyStats.totalMs / completedTurns) : 0;
        return {
            runtimeCache: {
                activeSessions: this.runtimeCache.size(),
                idleTtlMs: (0, manager_utils_js_1.resolveRuntimeIdleTtlMs)(cfg),
                evictedTotal: this.evictedRuntimeCount,
                ...(this.lastEvictedAt ? { lastEvictedAt: this.lastEvictedAt } : {}),
            },
            turns: {
                active: this.activeTurnBySession.size,
                queueDepth: this.actorQueue.getTotalPendingCount(),
                completed: this.turnLatencyStats.completed,
                failed: this.turnLatencyStats.failed,
                averageLatencyMs,
                maxLatencyMs: this.turnLatencyStats.maxMs,
            },
            errorsByCode: Object.fromEntries([...this.errorCountsByCode.entries()].toSorted(([a], [b]) => a.localeCompare(b))),
        };
    }
    async reconcilePendingSessionIdentities(params) {
        let checked = 0;
        let resolved = 0;
        let failed = 0;
        let acpSessions;
        try {
            acpSessions = await this.deps.listAcpSessions({
                cfg: params.cfg,
            });
        }
        catch (error) {
            (0, globals_js_1.logVerbose)(`acp-manager: startup identity scan failed: ${String(error)}`);
            return { checked, resolved, failed: failed + 1 };
        }
        for (const session of acpSessions) {
            if (!session.acp || !session.sessionKey) {
                continue;
            }
            const currentIdentity = (0, session_identity_js_1.resolveSessionIdentityFromMeta)(session.acp);
            if (!(0, session_identity_js_1.isSessionIdentityPending)(currentIdentity) ||
                !(0, session_identity_js_1.identityHasStableSessionId)(currentIdentity)) {
                continue;
            }
            checked += 1;
            try {
                const becameResolved = await this.withSessionActor(session.sessionKey, async () => {
                    const resolution = this.resolveSession({
                        cfg: params.cfg,
                        sessionKey: session.sessionKey,
                    });
                    if (resolution.kind !== "ready") {
                        return false;
                    }
                    const { runtime, handle, meta } = await this.ensureRuntimeHandle({
                        cfg: params.cfg,
                        sessionKey: session.sessionKey,
                        meta: resolution.meta,
                    });
                    const reconciled = await this.reconcileRuntimeSessionIdentifiers({
                        cfg: params.cfg,
                        sessionKey: session.sessionKey,
                        runtime,
                        handle,
                        meta,
                        failOnStatusError: false,
                    });
                    return !(0, session_identity_js_1.isSessionIdentityPending)((0, session_identity_js_1.resolveSessionIdentityFromMeta)(reconciled.meta));
                });
                if (becameResolved) {
                    resolved += 1;
                }
            }
            catch (error) {
                failed += 1;
                (0, globals_js_1.logVerbose)(`acp-manager: startup identity reconcile failed for ${session.sessionKey}: ${String(error)}`);
            }
        }
        return { checked, resolved, failed };
    }
    async initializeSession(input) {
        const sessionKey = (0, manager_utils_js_1.canonicalizeAcpSessionKey)({
            cfg: input.cfg,
            sessionKey: input.sessionKey,
        });
        if (!sessionKey) {
            throw new errors_js_2.AcpRuntimeError("ACP_SESSION_INIT_FAILED", "ACP session key is required.");
        }
        const agent = (0, session_key_js_1.normalizeAgentId)(input.agent);
        await this.evictIdleRuntimeHandles({ cfg: input.cfg });
        return await this.withSessionActor(sessionKey, async () => {
            const backend = this.deps.requireRuntimeBackend(input.backendId || input.cfg.acp?.backend);
            const runtime = backend.runtime;
            const initialRuntimeOptions = (0, runtime_options_js_1.validateRuntimeOptionPatch)({ cwd: input.cwd });
            const requestedCwd = initialRuntimeOptions.cwd;
            this.enforceConcurrentSessionLimit({
                cfg: input.cfg,
                sessionKey,
            });
            const handle = await (0, errors_js_2.withAcpRuntimeErrorBoundary)({
                run: async () => await runtime.ensureSession({
                    sessionKey,
                    agent,
                    mode: input.mode,
                    resumeSessionId: input.resumeSessionId,
                    cwd: requestedCwd,
                }),
                fallbackCode: "ACP_SESSION_INIT_FAILED",
                fallbackMessage: "Could not initialize ACP session runtime.",
            });
            const effectiveCwd = (0, runtime_options_js_1.normalizeText)(handle.cwd) ?? requestedCwd;
            const effectiveRuntimeOptions = (0, runtime_options_js_1.normalizeRuntimeOptions)({
                ...initialRuntimeOptions,
                ...(effectiveCwd ? { cwd: effectiveCwd } : {}),
            });
            const identityNow = Date.now();
            const initializedIdentity = (0, session_identity_js_1.mergeSessionIdentity)({
                current: undefined,
                incoming: (0, session_identity_js_1.createIdentityFromEnsure)({
                    handle,
                    now: identityNow,
                }),
                now: identityNow,
            }) ??
                {
                    state: "pending",
                    source: "ensure",
                    lastUpdatedAt: identityNow,
                };
            const meta = {
                backend: handle.backend || backend.id,
                agent,
                runtimeSessionName: handle.runtimeSessionName,
                identity: initializedIdentity,
                mode: input.mode,
                ...(Object.keys(effectiveRuntimeOptions).length > 0
                    ? { runtimeOptions: effectiveRuntimeOptions }
                    : {}),
                cwd: effectiveCwd,
                state: "idle",
                lastActivityAt: Date.now(),
            };
            let persisted = null;
            try {
                persisted = await this.writeSessionMeta({
                    cfg: input.cfg,
                    sessionKey,
                    mutate: () => meta,
                    failOnError: true,
                });
            }
            catch (error) {
                await runtime
                    .close({
                    handle,
                    reason: "init-meta-failed",
                })
                    .catch((closeError) => {
                    (0, globals_js_1.logVerbose)(`acp-manager: cleanup close failed after metadata write error for ${sessionKey}: ${String(closeError)}`);
                });
                throw error;
            }
            if (!persisted?.acp) {
                await runtime
                    .close({
                    handle,
                    reason: "init-meta-failed",
                })
                    .catch((closeError) => {
                    (0, globals_js_1.logVerbose)(`acp-manager: cleanup close failed after metadata write error for ${sessionKey}: ${String(closeError)}`);
                });
                throw new errors_js_2.AcpRuntimeError("ACP_SESSION_INIT_FAILED", `Could not persist ACP metadata for ${sessionKey}.`);
            }
            this.setCachedRuntimeState(sessionKey, {
                runtime,
                handle,
                backend: handle.backend || backend.id,
                agent,
                mode: input.mode,
                cwd: effectiveCwd,
            });
            return {
                runtime,
                handle,
                meta,
            };
        });
    }
    async getSessionStatus(params) {
        const sessionKey = (0, manager_utils_js_1.canonicalizeAcpSessionKey)(params);
        if (!sessionKey) {
            throw new errors_js_2.AcpRuntimeError("ACP_SESSION_INIT_FAILED", "ACP session key is required.");
        }
        this.throwIfAborted(params.signal);
        await this.evictIdleRuntimeHandles({ cfg: params.cfg });
        return await this.withSessionActor(sessionKey, async () => {
            this.throwIfAborted(params.signal);
            const resolution = this.resolveSession({
                cfg: params.cfg,
                sessionKey,
            });
            const resolvedMeta = (0, manager_utils_js_1.requireReadySessionMeta)(resolution);
            const { runtime, handle: ensuredHandle, meta: ensuredMeta, } = await this.ensureRuntimeHandle({
                cfg: params.cfg,
                sessionKey,
                meta: resolvedMeta,
            });
            let handle = ensuredHandle;
            let meta = ensuredMeta;
            const capabilities = await this.resolveRuntimeCapabilities({ runtime, handle });
            let runtimeStatus;
            if (runtime.getStatus) {
                runtimeStatus = await (0, errors_js_2.withAcpRuntimeErrorBoundary)({
                    run: async () => {
                        this.throwIfAborted(params.signal);
                        const status = await runtime.getStatus({
                            handle,
                            ...(params.signal ? { signal: params.signal } : {}),
                        });
                        this.throwIfAborted(params.signal);
                        return status;
                    },
                    fallbackCode: "ACP_TURN_FAILED",
                    fallbackMessage: "Could not read ACP runtime status.",
                });
            }
            ({ handle, meta, runtimeStatus } = await this.reconcileRuntimeSessionIdentifiers({
                cfg: params.cfg,
                sessionKey,
                runtime,
                handle,
                meta,
                runtimeStatus,
                failOnStatusError: true,
            }));
            const identity = (0, session_identity_js_1.resolveSessionIdentityFromMeta)(meta);
            return {
                sessionKey,
                backend: handle.backend || meta.backend,
                agent: meta.agent,
                ...(identity ? { identity } : {}),
                state: meta.state,
                mode: meta.mode,
                runtimeOptions: (0, runtime_options_js_1.resolveRuntimeOptionsFromMeta)(meta),
                capabilities,
                runtimeStatus,
                lastActivityAt: meta.lastActivityAt,
                lastError: meta.lastError,
            };
        }, params.signal);
    }
    async setSessionRuntimeMode(params) {
        const sessionKey = (0, manager_utils_js_1.canonicalizeAcpSessionKey)(params);
        if (!sessionKey) {
            throw new errors_js_2.AcpRuntimeError("ACP_SESSION_INIT_FAILED", "ACP session key is required.");
        }
        const runtimeMode = (0, runtime_options_js_1.validateRuntimeModeInput)(params.runtimeMode);
        await this.evictIdleRuntimeHandles({ cfg: params.cfg });
        return await this.withSessionActor(sessionKey, async () => {
            const resolution = this.resolveSession({
                cfg: params.cfg,
                sessionKey,
            });
            const resolvedMeta = (0, manager_utils_js_1.requireReadySessionMeta)(resolution);
            const { runtime, handle, meta } = await this.ensureRuntimeHandle({
                cfg: params.cfg,
                sessionKey,
                meta: resolvedMeta,
            });
            const capabilities = await this.resolveRuntimeCapabilities({ runtime, handle });
            if (!capabilities.controls.includes("session/set_mode") || !runtime.setMode) {
                throw (0, manager_utils_js_1.createUnsupportedControlError)({
                    backend: handle.backend || meta.backend,
                    control: "session/set_mode",
                });
            }
            await (0, errors_js_2.withAcpRuntimeErrorBoundary)({
                run: async () => await runtime.setMode({
                    handle,
                    mode: runtimeMode,
                }),
                fallbackCode: "ACP_TURN_FAILED",
                fallbackMessage: "Could not update ACP runtime mode.",
            });
            const nextOptions = (0, runtime_options_js_1.mergeRuntimeOptions)({
                current: (0, runtime_options_js_1.resolveRuntimeOptionsFromMeta)(meta),
                patch: { runtimeMode },
            });
            await this.persistRuntimeOptions({
                cfg: params.cfg,
                sessionKey,
                options: nextOptions,
            });
            return nextOptions;
        });
    }
    async setSessionConfigOption(params) {
        const sessionKey = (0, manager_utils_js_1.canonicalizeAcpSessionKey)(params);
        if (!sessionKey) {
            throw new errors_js_2.AcpRuntimeError("ACP_SESSION_INIT_FAILED", "ACP session key is required.");
        }
        const normalizedOption = (0, runtime_options_js_1.validateRuntimeConfigOptionInput)(params.key, params.value);
        const key = normalizedOption.key;
        const value = normalizedOption.value;
        await this.evictIdleRuntimeHandles({ cfg: params.cfg });
        return await this.withSessionActor(sessionKey, async () => {
            const resolution = this.resolveSession({
                cfg: params.cfg,
                sessionKey,
            });
            const resolvedMeta = (0, manager_utils_js_1.requireReadySessionMeta)(resolution);
            const { runtime, handle, meta } = await this.ensureRuntimeHandle({
                cfg: params.cfg,
                sessionKey,
                meta: resolvedMeta,
            });
            const inferredPatch = (0, runtime_options_js_1.inferRuntimeOptionPatchFromConfigOption)(key, value);
            const capabilities = await this.resolveRuntimeCapabilities({ runtime, handle });
            if (!capabilities.controls.includes("session/set_config_option") ||
                !runtime.setConfigOption) {
                throw (0, manager_utils_js_1.createUnsupportedControlError)({
                    backend: handle.backend || meta.backend,
                    control: "session/set_config_option",
                });
            }
            const advertisedKeys = new Set((capabilities.configOptionKeys ?? [])
                .map((entry) => (0, runtime_options_js_1.normalizeText)(entry))
                .filter(Boolean));
            if (advertisedKeys.size > 0 && !advertisedKeys.has(key)) {
                throw new errors_js_2.AcpRuntimeError("ACP_BACKEND_UNSUPPORTED_CONTROL", `ACP backend "${handle.backend || meta.backend}" does not accept config key "${key}".`);
            }
            await (0, errors_js_2.withAcpRuntimeErrorBoundary)({
                run: async () => await runtime.setConfigOption({
                    handle,
                    key,
                    value,
                }),
                fallbackCode: "ACP_TURN_FAILED",
                fallbackMessage: "Could not update ACP runtime config option.",
            });
            const nextOptions = (0, runtime_options_js_1.mergeRuntimeOptions)({
                current: (0, runtime_options_js_1.resolveRuntimeOptionsFromMeta)(meta),
                patch: inferredPatch,
            });
            await this.persistRuntimeOptions({
                cfg: params.cfg,
                sessionKey,
                options: nextOptions,
            });
            return nextOptions;
        });
    }
    async updateSessionRuntimeOptions(params) {
        const sessionKey = (0, manager_utils_js_1.canonicalizeAcpSessionKey)(params);
        const validatedPatch = (0, runtime_options_js_1.validateRuntimeOptionPatch)(params.patch);
        if (!sessionKey) {
            throw new errors_js_2.AcpRuntimeError("ACP_SESSION_INIT_FAILED", "ACP session key is required.");
        }
        await this.evictIdleRuntimeHandles({ cfg: params.cfg });
        return await this.withSessionActor(sessionKey, async () => {
            const resolution = this.resolveSession({
                cfg: params.cfg,
                sessionKey,
            });
            const resolvedMeta = (0, manager_utils_js_1.requireReadySessionMeta)(resolution);
            const nextOptions = (0, runtime_options_js_1.mergeRuntimeOptions)({
                current: (0, runtime_options_js_1.resolveRuntimeOptionsFromMeta)(resolvedMeta),
                patch: validatedPatch,
            });
            await this.persistRuntimeOptions({
                cfg: params.cfg,
                sessionKey,
                options: nextOptions,
            });
            return nextOptions;
        });
    }
    async resetSessionRuntimeOptions(params) {
        const sessionKey = (0, manager_utils_js_1.canonicalizeAcpSessionKey)(params);
        if (!sessionKey) {
            throw new errors_js_2.AcpRuntimeError("ACP_SESSION_INIT_FAILED", "ACP session key is required.");
        }
        await this.evictIdleRuntimeHandles({ cfg: params.cfg });
        return await this.withSessionActor(sessionKey, async () => {
            const resolution = this.resolveSession({
                cfg: params.cfg,
                sessionKey,
            });
            const resolvedMeta = (0, manager_utils_js_1.requireReadySessionMeta)(resolution);
            const { runtime, handle } = await this.ensureRuntimeHandle({
                cfg: params.cfg,
                sessionKey,
                meta: resolvedMeta,
            });
            await (0, errors_js_2.withAcpRuntimeErrorBoundary)({
                run: async () => await runtime.close({
                    handle,
                    reason: "reset-runtime-options",
                }),
                fallbackCode: "ACP_TURN_FAILED",
                fallbackMessage: "Could not reset ACP runtime options.",
            });
            this.clearCachedRuntimeState(sessionKey);
            await this.persistRuntimeOptions({
                cfg: params.cfg,
                sessionKey,
                options: {},
            });
            return {};
        });
    }
    async runTurn(input) {
        const sessionKey = (0, manager_utils_js_1.canonicalizeAcpSessionKey)({
            cfg: input.cfg,
            sessionKey: input.sessionKey,
        });
        if (!sessionKey) {
            throw new errors_js_2.AcpRuntimeError("ACP_SESSION_INIT_FAILED", "ACP session key is required.");
        }
        await this.evictIdleRuntimeHandles({ cfg: input.cfg });
        await this.withSessionActor(sessionKey, async () => {
            const turnStartedAt = Date.now();
            const actorKey = (0, manager_utils_js_1.normalizeActorKey)(sessionKey);
            const taskContext = input.mode === "prompt"
                ? this.resolveBackgroundTaskContext({
                    cfg: input.cfg,
                    sessionKey,
                    requestId: input.requestId,
                    text: input.text,
                })
                : null;
            if (taskContext) {
                this.createBackgroundTaskRecord(taskContext, turnStartedAt);
            }
            let taskProgressSummary = "";
            for (let attempt = 0; attempt < 2; attempt += 1) {
                const resolution = this.resolveSession({
                    cfg: input.cfg,
                    sessionKey,
                });
                const resolvedMeta = (0, manager_utils_js_1.requireReadySessionMeta)(resolution);
                let runtime;
                let handle;
                let meta;
                let activeTurn;
                let internalAbortController;
                let onCallerAbort;
                let activeTurnStarted = false;
                let sawTurnOutput = false;
                let retryFreshHandle = false;
                let skipPostTurnCleanup = false;
                try {
                    const ensured = await this.ensureRuntimeHandle({
                        cfg: input.cfg,
                        sessionKey,
                        meta: resolvedMeta,
                    });
                    runtime = ensured.runtime;
                    handle = ensured.handle;
                    meta = ensured.meta;
                    await this.applyRuntimeControls({
                        sessionKey,
                        runtime,
                        handle,
                        meta,
                    });
                    await this.setSessionState({
                        cfg: input.cfg,
                        sessionKey,
                        state: "running",
                        clearLastError: true,
                    });
                    internalAbortController = new AbortController();
                    onCallerAbort = () => {
                        internalAbortController?.abort();
                    };
                    if (input.signal?.aborted) {
                        internalAbortController.abort();
                    }
                    else if (input.signal) {
                        input.signal.addEventListener("abort", onCallerAbort, { once: true });
                    }
                    activeTurn = {
                        runtime,
                        handle,
                        abortController: internalAbortController,
                    };
                    this.activeTurnBySession.set(actorKey, activeTurn);
                    activeTurnStarted = true;
                    let streamError = null;
                    const combinedSignal = input.signal && typeof AbortSignal.any === "function"
                        ? AbortSignal.any([input.signal, internalAbortController.signal])
                        : internalAbortController.signal;
                    const eventGate = { open: true };
                    const turnPromise = (async () => {
                        for await (const event of runtime.runTurn({
                            handle,
                            text: input.text,
                            attachments: input.attachments,
                            mode: input.mode,
                            requestId: input.requestId,
                            signal: combinedSignal,
                        })) {
                            if (!eventGate.open) {
                                continue;
                            }
                            if (event.type === "error") {
                                streamError = new errors_js_2.AcpRuntimeError((0, manager_utils_js_1.normalizeAcpErrorCode)(event.code), (0, runtime_options_js_1.normalizeText)(event.message) || "ACP turn failed before completion.");
                            }
                            else if (event.type === "text_delta" || event.type === "tool_call") {
                                sawTurnOutput = true;
                                if (event.type === "text_delta" && event.stream !== "thought" && event.text) {
                                    taskProgressSummary = appendBackgroundTaskProgressSummary(taskProgressSummary, event.text);
                                }
                                if (taskContext) {
                                    this.markBackgroundTaskRunning(taskContext.runId, {
                                        sessionKey,
                                        lastEventAt: Date.now(),
                                        progressSummary: taskProgressSummary || null,
                                    });
                                }
                            }
                            if (input.onEvent) {
                                await input.onEvent(event);
                            }
                        }
                        if (eventGate.open && streamError) {
                            throw streamError;
                        }
                    })();
                    const turnTimeoutMs = this.resolveTurnTimeoutMs({
                        cfg: input.cfg,
                        meta,
                    });
                    const sessionMode = meta.mode;
                    await this.awaitTurnWithTimeout({
                        sessionKey,
                        turnPromise,
                        timeoutMs: turnTimeoutMs + ACP_TURN_TIMEOUT_GRACE_MS,
                        timeoutLabelMs: turnTimeoutMs,
                        onTimeout: async () => {
                            eventGate.open = false;
                            skipPostTurnCleanup = true;
                            if (!activeTurn) {
                                return;
                            }
                            await this.cleanupTimedOutTurn({
                                sessionKey,
                                activeTurn,
                                mode: sessionMode,
                            });
                        },
                    });
                    if (streamError) {
                        throw streamError;
                    }
                    this.recordTurnCompletion({
                        startedAt: turnStartedAt,
                    });
                    if (taskContext) {
                        const terminalResult = resolveBackgroundTaskTerminalResult(taskProgressSummary);
                        this.markBackgroundTaskTerminal(taskContext.runId, {
                            sessionKey,
                            status: "succeeded",
                            endedAt: Date.now(),
                            lastEventAt: Date.now(),
                            error: undefined,
                            progressSummary: taskProgressSummary || null,
                            terminalSummary: terminalResult.terminalSummary ?? null,
                            terminalOutcome: terminalResult.terminalOutcome,
                        });
                    }
                    await this.setSessionState({
                        cfg: input.cfg,
                        sessionKey,
                        state: "idle",
                        clearLastError: true,
                    });
                    return;
                }
                catch (error) {
                    const acpError = (0, errors_js_2.toAcpRuntimeError)({
                        error,
                        fallbackCode: activeTurnStarted ? "ACP_TURN_FAILED" : "ACP_SESSION_INIT_FAILED",
                        fallbackMessage: activeTurnStarted
                            ? "ACP turn failed before completion."
                            : "Could not initialize ACP session runtime.",
                    });
                    retryFreshHandle = await this.prepareFreshHandleRetry({
                        attempt,
                        cfg: input.cfg,
                        sessionKey,
                        error: acpError,
                        sawTurnOutput,
                        runtime,
                        meta,
                    });
                    if (retryFreshHandle) {
                        continue;
                    }
                    this.recordTurnCompletion({
                        startedAt: turnStartedAt,
                        errorCode: acpError.code,
                    });
                    if (taskContext) {
                        this.markBackgroundTaskTerminal(taskContext.runId, {
                            sessionKey,
                            status: resolveBackgroundTaskFailureStatus(acpError),
                            endedAt: Date.now(),
                            lastEventAt: Date.now(),
                            error: acpError.message,
                            progressSummary: taskProgressSummary || null,
                            terminalSummary: null,
                        });
                    }
                    await this.setSessionState({
                        cfg: input.cfg,
                        sessionKey,
                        state: "error",
                        lastError: acpError.message,
                    });
                    throw acpError;
                }
                finally {
                    if (input.signal && onCallerAbort) {
                        input.signal.removeEventListener("abort", onCallerAbort);
                    }
                    if (activeTurn && this.activeTurnBySession.get(actorKey) === activeTurn) {
                        this.activeTurnBySession.delete(actorKey);
                    }
                    if (!retryFreshHandle &&
                        !skipPostTurnCleanup &&
                        runtime &&
                        handle &&
                        meta &&
                        meta.mode !== "oneshot") {
                        ({ handle } = await this.reconcileRuntimeSessionIdentifiers({
                            cfg: input.cfg,
                            sessionKey,
                            runtime,
                            handle,
                            meta,
                            failOnStatusError: false,
                        }));
                    }
                    if (!retryFreshHandle &&
                        !skipPostTurnCleanup &&
                        runtime &&
                        handle &&
                        meta &&
                        meta.mode === "oneshot") {
                        try {
                            await runtime.close({
                                handle,
                                reason: "oneshot-complete",
                            });
                        }
                        catch (error) {
                            (0, globals_js_1.logVerbose)(`acp-manager: ACP oneshot close failed for ${sessionKey}: ${String(error)}`);
                        }
                        finally {
                            this.clearCachedRuntimeState(sessionKey);
                        }
                    }
                }
                if (retryFreshHandle) {
                    continue;
                }
            }
        }, input.signal);
    }
    resolveTurnTimeoutMs(params) {
        const runtimeTimeoutSeconds = (0, runtime_options_js_1.resolveRuntimeOptionsFromMeta)(params.meta).timeoutSeconds;
        if (typeof runtimeTimeoutSeconds === "number" &&
            Number.isFinite(runtimeTimeoutSeconds) &&
            runtimeTimeoutSeconds > 0) {
            return Math.max(1000, Math.round(runtimeTimeoutSeconds * 1000));
        }
        return (0, timeout_js_1.resolveAgentTimeoutMs)({
            cfg: params.cfg,
            minMs: 1000,
        });
    }
    async awaitTurnWithTimeout(params) {
        const observedTurnPromise = params.turnPromise.then((value) => ({
            kind: "value",
            value,
        }), (error) => ({
            kind: "error",
            error,
        }));
        if (params.timeoutMs <= 0) {
            const outcome = await observedTurnPromise;
            if (outcome.kind === "error") {
                throw outcome.error;
            }
            return outcome.value;
        }
        const timeoutToken = Symbol("acp-turn-timeout");
        let timer;
        const timeoutPromise = new Promise((resolve) => {
            timer = setTimeout(() => resolve(timeoutToken), params.timeoutMs);
            timer.unref?.();
        });
        try {
            const outcome = await Promise.race([observedTurnPromise, timeoutPromise]);
            if (outcome === timeoutToken) {
                void observedTurnPromise.then((lateOutcome) => {
                    if (lateOutcome.kind === "error") {
                        (0, globals_js_1.logVerbose)(`acp-manager: detached late turn error after timeout for ${params.sessionKey}: ${String(lateOutcome.error)}`);
                    }
                });
                await params.onTimeout();
                throw new errors_js_2.AcpRuntimeError("ACP_TURN_FAILED", `ACP turn timed out after ${Math.max(1, Math.round(params.timeoutLabelMs / 1000))}s.`);
            }
            if (outcome.kind === "error") {
                throw outcome.error;
            }
            return outcome.value;
        }
        finally {
            if (timer) {
                clearTimeout(timer);
            }
        }
    }
    async cleanupTimedOutTurn(params) {
        params.activeTurn.abortController.abort();
        if (!params.activeTurn.cancelPromise) {
            params.activeTurn.cancelPromise = params.activeTurn.runtime.cancel({
                handle: params.activeTurn.handle,
                reason: ACP_TURN_TIMEOUT_REASON,
            });
        }
        const cancelFinished = await this.awaitCleanupWithGrace({
            sessionKey: params.sessionKey,
            label: "cancel",
            promise: params.activeTurn.cancelPromise,
        });
        if (params.mode !== "oneshot") {
            return;
        }
        const closePromise = params.activeTurn.runtime.close({
            handle: params.activeTurn.handle,
            reason: ACP_TURN_TIMEOUT_REASON,
        });
        const closeFinished = await this.awaitCleanupWithGrace({
            sessionKey: params.sessionKey,
            label: "close",
            promise: closePromise,
        });
        if (cancelFinished && closeFinished) {
            this.clearCachedRuntimeStateIfHandleMatches({
                sessionKey: params.sessionKey,
                handle: params.activeTurn.handle,
            });
            return;
        }
        void Promise.allSettled([params.activeTurn.cancelPromise, closePromise]).then(() => {
            this.clearCachedRuntimeStateIfHandleMatches({
                sessionKey: params.sessionKey,
                handle: params.activeTurn.handle,
            });
        });
    }
    async awaitCleanupWithGrace(params) {
        const observedCleanupPromise = params.promise.then(() => ({
            kind: "done",
        }), (error) => ({
            kind: "error",
            error,
        }));
        const timeoutToken = Symbol(`acp-timeout-${params.label}`);
        let timer;
        const timeoutPromise = new Promise((resolve) => {
            timer = setTimeout(() => resolve(timeoutToken), ACP_TURN_TIMEOUT_CLEANUP_GRACE_MS);
            timer.unref?.();
        });
        try {
            const outcome = await Promise.race([observedCleanupPromise, timeoutPromise]);
            if (outcome === timeoutToken) {
                void observedCleanupPromise.then((lateOutcome) => {
                    if (lateOutcome.kind === "error") {
                        (0, globals_js_1.logVerbose)(`acp-manager: detached timed-out turn ${params.label} cleanup failed for ${params.sessionKey}: ${String(lateOutcome.error)}`);
                    }
                });
                (0, globals_js_1.logVerbose)(`acp-manager: timed-out turn ${params.label} cleanup exceeded ${ACP_TURN_TIMEOUT_CLEANUP_GRACE_MS}ms for ${params.sessionKey}`);
                return false;
            }
            if (outcome.kind === "error") {
                (0, globals_js_1.logVerbose)(`acp-manager: timed-out turn ${params.label} cleanup failed for ${params.sessionKey}: ${String(outcome.error)}`);
            }
            return true;
        }
        finally {
            if (timer) {
                clearTimeout(timer);
            }
        }
    }
    async cancelSession(params) {
        const sessionKey = (0, manager_utils_js_1.canonicalizeAcpSessionKey)(params);
        if (!sessionKey) {
            throw new errors_js_2.AcpRuntimeError("ACP_SESSION_INIT_FAILED", "ACP session key is required.");
        }
        await this.evictIdleRuntimeHandles({ cfg: params.cfg });
        const actorKey = (0, manager_utils_js_1.normalizeActorKey)(sessionKey);
        const activeTurn = this.activeTurnBySession.get(actorKey);
        if (activeTurn) {
            activeTurn.abortController.abort();
            if (!activeTurn.cancelPromise) {
                activeTurn.cancelPromise = activeTurn.runtime.cancel({
                    handle: activeTurn.handle,
                    reason: params.reason,
                });
            }
            await (0, errors_js_2.withAcpRuntimeErrorBoundary)({
                run: async () => await activeTurn.cancelPromise,
                fallbackCode: "ACP_TURN_FAILED",
                fallbackMessage: "ACP cancel failed before completion.",
            });
            return;
        }
        await this.withSessionActor(sessionKey, async () => {
            const resolution = this.resolveSession({
                cfg: params.cfg,
                sessionKey,
            });
            const resolvedMeta = (0, manager_utils_js_1.requireReadySessionMeta)(resolution);
            const { runtime, handle } = await this.ensureRuntimeHandle({
                cfg: params.cfg,
                sessionKey,
                meta: resolvedMeta,
            });
            try {
                await (0, errors_js_2.withAcpRuntimeErrorBoundary)({
                    run: async () => await runtime.cancel({
                        handle,
                        reason: params.reason,
                    }),
                    fallbackCode: "ACP_TURN_FAILED",
                    fallbackMessage: "ACP cancel failed before completion.",
                });
                await this.setSessionState({
                    cfg: params.cfg,
                    sessionKey,
                    state: "idle",
                    clearLastError: true,
                });
            }
            catch (error) {
                const acpError = (0, errors_js_2.toAcpRuntimeError)({
                    error,
                    fallbackCode: "ACP_TURN_FAILED",
                    fallbackMessage: "ACP cancel failed before completion.",
                });
                await this.setSessionState({
                    cfg: params.cfg,
                    sessionKey,
                    state: "error",
                    lastError: acpError.message,
                });
                throw acpError;
            }
        });
    }
    async closeSession(input) {
        const sessionKey = (0, manager_utils_js_1.canonicalizeAcpSessionKey)({
            cfg: input.cfg,
            sessionKey: input.sessionKey,
        });
        if (!sessionKey) {
            throw new errors_js_2.AcpRuntimeError("ACP_SESSION_INIT_FAILED", "ACP session key is required.");
        }
        await this.evictIdleRuntimeHandles({ cfg: input.cfg });
        return await this.withSessionActor(sessionKey, async () => {
            const resolution = this.resolveSession({
                cfg: input.cfg,
                sessionKey,
            });
            const resolutionError = (0, manager_utils_js_1.resolveAcpSessionResolutionError)(resolution);
            if (resolutionError) {
                if (input.requireAcpSession ?? true) {
                    throw resolutionError;
                }
                return {
                    runtimeClosed: false,
                    metaCleared: false,
                };
            }
            const meta = (0, manager_utils_js_1.requireReadySessionMeta)(resolution);
            const currentIdentity = (0, session_identity_js_1.resolveSessionIdentityFromMeta)(meta);
            const shouldSkipRuntimeClose = input.discardPersistentState &&
                currentIdentity != null &&
                !(0, session_identity_js_1.identityHasStableSessionId)(currentIdentity);
            let runtimeClosed = false;
            let runtimeNotice;
            if (shouldSkipRuntimeClose) {
                if (input.discardPersistentState) {
                    const configuredBackend = (meta.backend || input.cfg.acp?.backend || "").trim();
                    try {
                        await this.deps
                            .getRuntimeBackend(configuredBackend || undefined)
                            ?.runtime.prepareFreshSession?.({
                            sessionKey,
                        });
                    }
                    catch (error) {
                        (0, globals_js_1.logVerbose)(`acp close fast-reset: unable to prepare fresh session for ${sessionKey}: ${error instanceof Error ? error.message : String(error)}`);
                    }
                }
                this.clearCachedRuntimeState(sessionKey);
            }
            else {
                try {
                    const { runtime: ensuredRuntime, handle } = await this.ensureRuntimeHandle({
                        cfg: input.cfg,
                        sessionKey,
                        meta,
                    });
                    await (0, errors_js_2.withAcpRuntimeErrorBoundary)({
                        run: async () => await ensuredRuntime.close({
                            handle,
                            reason: input.reason,
                            discardPersistentState: input.discardPersistentState,
                        }),
                        fallbackCode: "ACP_TURN_FAILED",
                        fallbackMessage: "ACP close failed before completion.",
                    });
                    runtimeClosed = true;
                    this.clearCachedRuntimeState(sessionKey);
                }
                catch (error) {
                    const acpError = (0, errors_js_2.toAcpRuntimeError)({
                        error,
                        fallbackCode: "ACP_TURN_FAILED",
                        fallbackMessage: "ACP close failed before completion.",
                    });
                    if (input.allowBackendUnavailable &&
                        (acpError.code === "ACP_BACKEND_MISSING" ||
                            acpError.code === "ACP_BACKEND_UNAVAILABLE" ||
                            (input.discardPersistentState && acpError.code === "ACP_SESSION_INIT_FAILED") ||
                            this.isRecoverableAcpxExitError(acpError.message))) {
                        if (input.discardPersistentState) {
                            const configuredBackend = (meta.backend || input.cfg.acp?.backend || "").trim();
                            try {
                                const runtimeBackend = this.deps.getRuntimeBackend(configuredBackend || undefined);
                                if (!runtimeBackend) {
                                    throw acpError;
                                }
                                await runtimeBackend.runtime.prepareFreshSession?.({
                                    sessionKey,
                                });
                            }
                            catch (recoveryError) {
                                (0, globals_js_1.logVerbose)(`acp close recovery: unable to prepare fresh session for ${sessionKey}: ${recoveryError instanceof Error ? recoveryError.message : String(recoveryError)}`);
                            }
                        }
                        // Treat unavailable backends as terminal for this cached handle so it
                        // cannot continue counting against maxConcurrentSessions.
                        this.clearCachedRuntimeState(sessionKey);
                        runtimeNotice = acpError.message;
                    }
                    else {
                        throw acpError;
                    }
                }
            }
            let metaCleared = false;
            if (input.discardPersistentState && !input.clearMeta) {
                await this.discardPersistedRuntimeState({
                    cfg: input.cfg,
                    sessionKey,
                });
            }
            if (input.clearMeta) {
                await this.writeSessionMeta({
                    cfg: input.cfg,
                    sessionKey,
                    mutate: (_current, entry) => {
                        if (!entry) {
                            return null;
                        }
                        return null;
                    },
                    failOnError: true,
                });
                metaCleared = true;
            }
            return {
                runtimeClosed,
                runtimeNotice,
                metaCleared,
            };
        });
    }
    async ensureRuntimeHandle(params) {
        const agent = (0, runtime_options_js_1.normalizeText)(params.meta.agent) || (0, manager_utils_js_1.resolveAcpAgentFromSessionKey)(params.sessionKey, "main");
        const mode = params.meta.mode;
        const runtimeOptions = (0, runtime_options_js_1.resolveRuntimeOptionsFromMeta)(params.meta);
        const cwd = runtimeOptions.cwd ?? (0, runtime_options_js_1.normalizeText)(params.meta.cwd);
        const configuredBackend = (params.meta.backend || params.cfg.acp?.backend || "").trim();
        const cached = this.getCachedRuntimeState(params.sessionKey);
        if (cached) {
            const backendMatches = !configuredBackend || cached.backend === configuredBackend;
            const agentMatches = cached.agent === agent;
            const modeMatches = cached.mode === mode;
            const cwdMatches = (cached.cwd ?? "") === (cwd ?? "");
            const handleMatchesMeta = this.runtimeHandleMatchesMeta({
                handle: cached.handle,
                meta: params.meta,
            });
            if (backendMatches &&
                agentMatches &&
                modeMatches &&
                cwdMatches &&
                handleMatchesMeta &&
                (await this.isCachedRuntimeHandleReusable({
                    sessionKey: params.sessionKey,
                    runtime: cached.runtime,
                    handle: cached.handle,
                }))) {
                return {
                    runtime: cached.runtime,
                    handle: cached.handle,
                    meta: params.meta,
                };
            }
            this.clearCachedRuntimeState(params.sessionKey);
        }
        this.enforceConcurrentSessionLimit({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
        });
        const backend = this.deps.requireRuntimeBackend(configuredBackend || undefined);
        const runtime = backend.runtime;
        const previousMeta = params.meta;
        const previousIdentity = (0, session_identity_js_1.resolveSessionIdentityFromMeta)(previousMeta);
        let identityForEnsure = previousIdentity;
        const persistedResumeSessionId = mode === "persistent" ? (0, session_identity_js_1.resolveRuntimeResumeSessionId)(previousIdentity) : undefined;
        const shouldPrepareFreshPersistentSession = mode === "persistent" &&
            previousIdentity != null &&
            !(0, session_identity_js_1.identityHasStableSessionId)(previousIdentity);
        const ensureSession = async (resumeSessionId) => await (0, errors_js_2.withAcpRuntimeErrorBoundary)({
            run: async () => await runtime.ensureSession({
                sessionKey: params.sessionKey,
                agent,
                mode,
                ...(resumeSessionId ? { resumeSessionId } : {}),
                cwd,
            }),
            fallbackCode: "ACP_SESSION_INIT_FAILED",
            fallbackMessage: "Could not initialize ACP session runtime.",
        });
        let ensured;
        if (shouldPrepareFreshPersistentSession) {
            await runtime.prepareFreshSession?.({
                sessionKey: params.sessionKey,
            });
        }
        if (persistedResumeSessionId) {
            try {
                ensured = await ensureSession(persistedResumeSessionId);
            }
            catch (error) {
                const acpError = (0, errors_js_2.toAcpRuntimeError)({
                    error,
                    fallbackCode: "ACP_SESSION_INIT_FAILED",
                    fallbackMessage: "Could not initialize ACP session runtime.",
                });
                if (acpError.code !== "ACP_SESSION_INIT_FAILED") {
                    throw acpError;
                }
                (0, globals_js_1.logVerbose)(`acp-manager: resume init failed for ${params.sessionKey}; retrying without persisted ACP session id: ${acpError.message}`);
                if (identityForEnsure) {
                    const { acpxSessionId: _staleAcpxSessionId, agentSessionId: _staleAgentSessionId, ...retryIdentity } = identityForEnsure;
                    // The persisted resume identifiers already failed, so do not merge them back into the
                    // fresh named-session handle returned by the retry path.
                    identityForEnsure = {
                        ...retryIdentity,
                        state: "pending",
                    };
                }
                ensured = await ensureSession();
            }
        }
        else {
            ensured = await ensureSession();
        }
        const now = Date.now();
        const effectiveCwd = (0, runtime_options_js_1.normalizeText)(ensured.cwd) ?? cwd;
        const nextRuntimeOptions = (0, runtime_options_js_1.normalizeRuntimeOptions)({
            ...runtimeOptions,
            ...(effectiveCwd ? { cwd: effectiveCwd } : {}),
        });
        const nextIdentity = (0, session_identity_js_1.mergeSessionIdentity)({
            current: identityForEnsure,
            incoming: (0, session_identity_js_1.createIdentityFromEnsure)({
                handle: ensured,
                now,
            }),
            now,
        }) ?? identityForEnsure;
        const nextHandleIdentifiers = (0, session_identity_js_1.resolveRuntimeHandleIdentifiersFromIdentity)(nextIdentity);
        const nextHandle = {
            ...ensured,
            ...(nextHandleIdentifiers.backendSessionId
                ? { backendSessionId: nextHandleIdentifiers.backendSessionId }
                : {}),
            ...(nextHandleIdentifiers.agentSessionId
                ? { agentSessionId: nextHandleIdentifiers.agentSessionId }
                : {}),
        };
        const nextMeta = {
            backend: ensured.backend || backend.id,
            agent,
            runtimeSessionName: ensured.runtimeSessionName,
            ...(nextIdentity ? { identity: nextIdentity } : {}),
            mode: params.meta.mode,
            ...(Object.keys(nextRuntimeOptions).length > 0 ? { runtimeOptions: nextRuntimeOptions } : {}),
            ...(effectiveCwd ? { cwd: effectiveCwd } : {}),
            state: previousMeta.state,
            lastActivityAt: now,
            ...(previousMeta.lastError ? { lastError: previousMeta.lastError } : {}),
        };
        const shouldPersistMeta = previousMeta.backend !== nextMeta.backend ||
            previousMeta.runtimeSessionName !== nextMeta.runtimeSessionName ||
            !(0, session_identity_js_1.identityEquals)(previousIdentity, nextIdentity) ||
            previousMeta.agent !== nextMeta.agent ||
            previousMeta.cwd !== nextMeta.cwd ||
            !(0, runtime_options_js_1.runtimeOptionsEqual)(previousMeta.runtimeOptions, nextMeta.runtimeOptions) ||
            (0, manager_utils_js_1.hasLegacyAcpIdentityProjection)(previousMeta);
        if (shouldPersistMeta) {
            await this.writeSessionMeta({
                cfg: params.cfg,
                sessionKey: params.sessionKey,
                mutate: (_current, entry) => {
                    if (!entry) {
                        return null;
                    }
                    return nextMeta;
                },
            });
        }
        this.setCachedRuntimeState(params.sessionKey, {
            runtime,
            handle: nextHandle,
            backend: ensured.backend || backend.id,
            agent,
            mode,
            cwd: effectiveCwd,
            appliedControlSignature: undefined,
        });
        return {
            runtime,
            handle: nextHandle,
            meta: nextMeta,
        };
    }
    async isCachedRuntimeHandleReusable(params) {
        if (!params.runtime.getStatus) {
            return true;
        }
        try {
            const status = await params.runtime.getStatus({
                handle: params.handle,
            });
            if (this.isRuntimeStatusUnavailable(status)) {
                this.clearCachedRuntimeState(params.sessionKey);
                (0, globals_js_1.logVerbose)(`acp-manager: evicting cached runtime handle for ${params.sessionKey} after unhealthy status probe: ${status.summary ?? "status unavailable"}`);
                return false;
            }
            return true;
        }
        catch (error) {
            this.clearCachedRuntimeState(params.sessionKey);
            (0, globals_js_1.logVerbose)(`acp-manager: evicting cached runtime handle for ${params.sessionKey} after status probe failed: ${String(error)}`);
            return false;
        }
    }
    isRuntimeStatusUnavailable(status) {
        if (!status) {
            return false;
        }
        const detailsStatus = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(status.details?.status);
        if (detailsStatus === "dead" || detailsStatus === "no-session") {
            return true;
        }
        const summaryMatch = status.summary?.match(/\bstatus=([^\s]+)/i);
        const summaryStatus = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(summaryMatch?.[1]);
        return summaryStatus === "dead" || summaryStatus === "no-session";
    }
    async persistRuntimeOptions(params) {
        const normalized = (0, runtime_options_js_1.normalizeRuntimeOptions)(params.options);
        const hasOptions = Object.keys(normalized).length > 0;
        await this.writeSessionMeta({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
            mutate: (current, entry) => {
                if (!entry) {
                    return null;
                }
                const base = current ?? entry.acp;
                if (!base) {
                    return null;
                }
                return {
                    backend: base.backend,
                    agent: base.agent,
                    runtimeSessionName: base.runtimeSessionName,
                    ...(base.identity ? { identity: base.identity } : {}),
                    mode: base.mode,
                    runtimeOptions: hasOptions ? normalized : undefined,
                    cwd: normalized.cwd,
                    state: base.state,
                    lastActivityAt: Date.now(),
                    ...(base.lastError ? { lastError: base.lastError } : {}),
                };
            },
            failOnError: true,
        });
        const cached = this.getCachedRuntimeState(params.sessionKey);
        if (!cached) {
            return;
        }
        if ((cached.cwd ?? "") !== (normalized.cwd ?? "")) {
            this.clearCachedRuntimeState(params.sessionKey);
            return;
        }
        // Persisting options does not guarantee this process pushed all controls to the runtime.
        // Force the next turn to reconcile runtime controls from persisted metadata.
        cached.appliedControlSignature = undefined;
    }
    enforceConcurrentSessionLimit(params) {
        const configuredLimit = params.cfg.acp?.maxConcurrentSessions;
        if (typeof configuredLimit !== "number" || !Number.isFinite(configuredLimit)) {
            return;
        }
        const limit = Math.max(1, Math.floor(configuredLimit));
        const actorKey = (0, manager_utils_js_1.normalizeActorKey)(params.sessionKey);
        if (this.runtimeCache.has(actorKey)) {
            return;
        }
        const activeCount = this.runtimeCache.size();
        if (activeCount >= limit) {
            throw new errors_js_2.AcpRuntimeError("ACP_SESSION_INIT_FAILED", `ACP max concurrent sessions reached (${activeCount}/${limit}).`);
        }
    }
    recordTurnCompletion(params) {
        const durationMs = Math.max(0, Date.now() - params.startedAt);
        this.turnLatencyStats.totalMs += durationMs;
        this.turnLatencyStats.maxMs = Math.max(this.turnLatencyStats.maxMs, durationMs);
        if (params.errorCode) {
            this.turnLatencyStats.failed += 1;
            this.recordErrorCode(params.errorCode);
            return;
        }
        this.turnLatencyStats.completed += 1;
    }
    recordErrorCode(code) {
        const normalized = (0, manager_utils_js_1.normalizeAcpErrorCode)(code);
        this.errorCountsByCode.set(normalized, (this.errorCountsByCode.get(normalized) ?? 0) + 1);
    }
    async prepareFreshHandleRetry(params) {
        if (params.attempt > 0 || params.sawTurnOutput) {
            return false;
        }
        if (this.isRecoverableAcpxExitError(params.error.message)) {
            this.clearCachedRuntimeState(params.sessionKey);
            (0, globals_js_1.logVerbose)(`acp-manager: retrying ${params.sessionKey} with a fresh runtime handle after early turn failure: ${params.error.message}`);
            return true;
        }
        if (!params.runtime ||
            !params.meta ||
            params.meta.mode !== "persistent" ||
            !this.isRecoverableMissingPersistentSessionError(params.error.message)) {
            return false;
        }
        const cleared = await this.clearPersistedRuntimeResumeState({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
        });
        if (!cleared) {
            return false;
        }
        if (params.runtime.prepareFreshSession) {
            try {
                await params.runtime.prepareFreshSession({
                    sessionKey: params.sessionKey,
                });
            }
            catch (error) {
                (0, globals_js_1.logVerbose)(`acp-manager: failed preparing a fresh persistent session for ${params.sessionKey}: ${(0, errors_js_1.formatErrorMessage)(error)}`);
                return false;
            }
        }
        this.clearCachedRuntimeState(params.sessionKey);
        (0, globals_js_1.logVerbose)(`acp-manager: retrying ${params.sessionKey} with a fresh persistent session after missing backend resume target: ${params.error.message}`);
        return true;
    }
    isRecoverableAcpxExitError(message) {
        return /^acpx exited with (code \d+|signal [a-z0-9]+)/i.test(message.trim());
    }
    isRecoverableMissingPersistentSessionError(message) {
        const normalized = message.trim();
        return (/persistent acp session .* could not be resumed/i.test(normalized) &&
            /(resource not found|no matching session)/i.test(normalized));
    }
    async clearPersistedRuntimeResumeState(params) {
        const now = Date.now();
        const updated = await this.writeSessionMeta({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
            mutate: (current, entry) => {
                if (!entry) {
                    return null;
                }
                const base = current ?? entry.acp;
                if (!base) {
                    return null;
                }
                const currentIdentity = (0, session_identity_js_1.resolveSessionIdentityFromMeta)(base);
                if (!currentIdentity?.acpxSessionId && !currentIdentity?.agentSessionId) {
                    return base;
                }
                const nextIdentity = {
                    state: "pending",
                    ...(currentIdentity.acpxRecordId ? { acpxRecordId: currentIdentity.acpxRecordId } : {}),
                    source: currentIdentity.source,
                    lastUpdatedAt: now,
                };
                return {
                    backend: base.backend,
                    agent: base.agent,
                    runtimeSessionName: base.runtimeSessionName,
                    identity: nextIdentity,
                    mode: base.mode,
                    ...(base.runtimeOptions ? { runtimeOptions: base.runtimeOptions } : {}),
                    ...(base.cwd ? { cwd: base.cwd } : {}),
                    state: base.state,
                    lastActivityAt: now,
                    ...(base.lastError ? { lastError: base.lastError } : {}),
                };
            },
        });
        if (!updated) {
            (0, globals_js_1.logVerbose)(`acp-manager: unable to clear persisted runtime resume state for ${params.sessionKey}`);
            return false;
        }
        return true;
    }
    async discardPersistedRuntimeState(params) {
        const now = Date.now();
        await this.writeSessionMeta({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
            mutate: (current, entry) => {
                if (!entry) {
                    return null;
                }
                const base = current ?? entry.acp;
                if (!base) {
                    return null;
                }
                const currentIdentity = (0, session_identity_js_1.resolveSessionIdentityFromMeta)(base);
                const nextIdentity = currentIdentity
                    ? {
                        state: "pending",
                        ...(currentIdentity.acpxRecordId
                            ? { acpxRecordId: currentIdentity.acpxRecordId }
                            : {}),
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
            },
            failOnError: true,
        });
    }
    async evictIdleRuntimeHandles(params) {
        const idleTtlMs = (0, manager_utils_js_1.resolveRuntimeIdleTtlMs)(params.cfg);
        if (idleTtlMs <= 0 || this.runtimeCache.size() === 0) {
            return;
        }
        const now = Date.now();
        const candidates = this.runtimeCache.collectIdleCandidates({
            maxIdleMs: idleTtlMs,
            now,
        });
        if (candidates.length === 0) {
            return;
        }
        for (const candidate of candidates) {
            await this.actorQueue.run(candidate.actorKey, async () => {
                if (this.activeTurnBySession.has(candidate.actorKey)) {
                    return;
                }
                const lastTouchedAt = this.runtimeCache.getLastTouchedAt(candidate.actorKey);
                if (lastTouchedAt == null || now - lastTouchedAt < idleTtlMs) {
                    return;
                }
                const cached = this.runtimeCache.peek(candidate.actorKey);
                if (!cached) {
                    return;
                }
                this.runtimeCache.clear(candidate.actorKey);
                this.evictedRuntimeCount += 1;
                this.lastEvictedAt = Date.now();
                try {
                    await cached.runtime.close({
                        handle: cached.handle,
                        reason: "idle-evicted",
                    });
                }
                catch (error) {
                    (0, globals_js_1.logVerbose)(`acp-manager: idle eviction close failed for ${candidate.state.handle.sessionKey}: ${String(error)}`);
                }
            });
        }
    }
    async resolveRuntimeCapabilities(params) {
        return await (0, manager_runtime_controls_js_1.resolveManagerRuntimeCapabilities)(params);
    }
    async applyRuntimeControls(params) {
        await (0, manager_runtime_controls_js_1.applyManagerRuntimeControls)({
            ...params,
            getCachedRuntimeState: (sessionKey) => this.getCachedRuntimeState(sessionKey),
        });
    }
    async setSessionState(params) {
        await this.writeSessionMeta({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
            mutate: (current, entry) => {
                if (!entry) {
                    return null;
                }
                const base = current ?? entry.acp;
                if (!base) {
                    return null;
                }
                const next = {
                    backend: base.backend,
                    agent: base.agent,
                    runtimeSessionName: base.runtimeSessionName,
                    ...(base.identity ? { identity: base.identity } : {}),
                    mode: base.mode,
                    ...(base.runtimeOptions ? { runtimeOptions: base.runtimeOptions } : {}),
                    ...(base.cwd ? { cwd: base.cwd } : {}),
                    state: params.state,
                    lastActivityAt: Date.now(),
                    ...(base.lastError ? { lastError: base.lastError } : {}),
                };
                const lastError = (0, runtime_options_js_1.normalizeText)(params.lastError);
                if (lastError) {
                    next.lastError = lastError;
                }
                else if (params.clearLastError) {
                    delete next.lastError;
                }
                return next;
            },
        });
    }
    async reconcileRuntimeSessionIdentifiers(params) {
        return await (0, manager_identity_reconcile_js_1.reconcileManagerRuntimeSessionIdentifiers)({
            ...params,
            setCachedHandle: (sessionKey, handle) => {
                const cached = this.getCachedRuntimeState(sessionKey);
                if (cached) {
                    cached.handle = handle;
                }
            },
            writeSessionMeta: async (writeParams) => await this.writeSessionMeta(writeParams),
        });
    }
    async writeSessionMeta(params) {
        try {
            return await this.deps.upsertSessionMeta({
                cfg: params.cfg,
                sessionKey: params.sessionKey,
                mutate: params.mutate,
            });
        }
        catch (error) {
            if (params.failOnError) {
                throw error;
            }
            (0, globals_js_1.logVerbose)(`acp-manager: failed persisting ACP metadata for ${params.sessionKey}: ${String(error)}`);
            return null;
        }
    }
    async withSessionActor(sessionKey, op, signal) {
        const actorKey = (0, manager_utils_js_1.normalizeActorKey)(sessionKey);
        this.throwIfAborted(signal);
        let actorStarted = false;
        const queued = this.actorQueue.run(actorKey, async () => {
            actorStarted = true;
            this.throwIfAborted(signal);
            return await op();
        });
        if (!signal) {
            return await queued;
        }
        return await new Promise((resolve, reject) => {
            let settled = false;
            const cleanup = () => {
                signal.removeEventListener("abort", onAbort);
            };
            const settleValue = (value) => {
                if (settled) {
                    return;
                }
                settled = true;
                cleanup();
                resolve(value);
            };
            const settleError = (error) => {
                if (settled) {
                    return;
                }
                settled = true;
                cleanup();
                reject(error);
            };
            const onAbort = () => {
                if (actorStarted) {
                    return;
                }
                try {
                    this.throwIfAborted(signal);
                }
                catch (error) {
                    settleError(error);
                }
            };
            signal.addEventListener("abort", onAbort, { once: true });
            queued.then(settleValue, settleError);
            if (signal.aborted) {
                onAbort();
            }
        });
    }
    throwIfAborted(signal) {
        if (!signal?.aborted) {
            return;
        }
        throw new errors_js_2.AcpRuntimeError("ACP_TURN_FAILED", "ACP operation aborted.");
    }
    getCachedRuntimeState(sessionKey) {
        return this.runtimeCache.get((0, manager_utils_js_1.normalizeActorKey)(sessionKey));
    }
    setCachedRuntimeState(sessionKey, state) {
        this.runtimeCache.set((0, manager_utils_js_1.normalizeActorKey)(sessionKey), state);
    }
    clearCachedRuntimeState(sessionKey) {
        this.runtimeCache.clear((0, manager_utils_js_1.normalizeActorKey)(sessionKey));
    }
    clearCachedRuntimeStateIfHandleMatches(params) {
        const cached = this.getCachedRuntimeState(params.sessionKey);
        if (!cached || !this.runtimeHandlesMatch(cached.handle, params.handle)) {
            return;
        }
        this.clearCachedRuntimeState(params.sessionKey);
    }
    runtimeHandlesMatch(a, b) {
        return (a.sessionKey === b.sessionKey &&
            a.backend === b.backend &&
            a.runtimeSessionName === b.runtimeSessionName &&
            (a.cwd ?? "") === (b.cwd ?? "") &&
            (a.acpxRecordId ?? "") === (b.acpxRecordId ?? "") &&
            (a.backendSessionId ?? "") === (b.backendSessionId ?? "") &&
            (a.agentSessionId ?? "") === (b.agentSessionId ?? ""));
    }
    runtimeHandleMatchesMeta(params) {
        const identity = (0, session_identity_js_1.resolveSessionIdentityFromMeta)(params.meta);
        const expectedHandleIds = (0, session_identity_js_1.resolveRuntimeHandleIdentifiersFromIdentity)(identity);
        if ((params.handle.backendSessionId ?? "") !== (expectedHandleIds.backendSessionId ?? "")) {
            return false;
        }
        if ((params.handle.agentSessionId ?? "") !== (expectedHandleIds.agentSessionId ?? "")) {
            return false;
        }
        const expectedAcpxRecordId = identity?.acpxRecordId ?? "";
        const actualAcpxRecordId = (0, runtime_options_js_1.normalizeText)(params.handle.acpxRecordId) ?? "";
        return actualAcpxRecordId === expectedAcpxRecordId;
    }
    resolveBackgroundTaskContext(params) {
        const childEntry = this.deps.readSessionEntry({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
        })?.entry;
        const requesterSessionKey = (0, runtime_options_js_1.normalizeText)(childEntry?.spawnedBy) ?? (0, runtime_options_js_1.normalizeText)(childEntry?.parentSessionKey);
        if (!requesterSessionKey) {
            return null;
        }
        const parentEntry = this.deps.readSessionEntry({
            cfg: params.cfg,
            sessionKey: requesterSessionKey,
        })?.entry;
        return {
            requesterSessionKey,
            requesterOrigin: parentEntry?.deliveryContext ?? childEntry?.deliveryContext,
            childSessionKey: params.sessionKey,
            runId: params.requestId,
            label: (0, runtime_options_js_1.normalizeText)(childEntry?.label),
            task: summarizeBackgroundTaskText(params.text),
        };
    }
    createBackgroundTaskRecord(context, startedAt) {
        try {
            (0, task_executor_js_1.createRunningTaskRun)({
                runtime: "acp",
                sourceId: context.runId,
                ownerKey: context.requesterSessionKey,
                scopeKind: "session",
                requesterOrigin: context.requesterOrigin,
                childSessionKey: context.childSessionKey,
                runId: context.runId,
                label: context.label,
                task: context.task,
                startedAt,
            });
        }
        catch (error) {
            (0, globals_js_1.logVerbose)(`acp-manager: failed creating background task for ${context.runId}: ${String(error)}`);
        }
    }
    markBackgroundTaskRunning(runId, params) {
        try {
            (0, task_executor_js_1.startTaskRunByRunId)({
                runId,
                runtime: "acp",
                sessionKey: params.sessionKey,
                lastEventAt: params.lastEventAt,
                progressSummary: params.progressSummary,
            });
        }
        catch (error) {
            (0, globals_js_1.logVerbose)(`acp-manager: failed updating background task for ${runId}: ${String(error)}`);
        }
    }
    markBackgroundTaskTerminal(runId, params) {
        try {
            if (params.status === "succeeded") {
                (0, task_executor_js_1.completeTaskRunByRunId)({
                    runId,
                    runtime: "acp",
                    sessionKey: params.sessionKey,
                    endedAt: params.endedAt,
                    lastEventAt: params.lastEventAt,
                    progressSummary: params.progressSummary,
                    terminalSummary: params.terminalSummary,
                    terminalOutcome: params.terminalOutcome,
                });
                return;
            }
            (0, task_executor_js_1.failTaskRunByRunId)({
                runId,
                runtime: "acp",
                sessionKey: params.sessionKey,
                status: params.status,
                endedAt: params.endedAt,
                lastEventAt: params.lastEventAt,
                error: params.error,
                progressSummary: params.progressSummary,
                terminalSummary: params.terminalSummary,
            });
        }
        catch (error) {
            (0, globals_js_1.logVerbose)(`acp-manager: failed updating background task for ${runId}: ${String(error)}`);
        }
    }
}
exports.AcpSessionManager = AcpSessionManager;
