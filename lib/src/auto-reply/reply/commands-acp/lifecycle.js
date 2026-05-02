"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleAcpSpawnAction = handleAcpSpawnAction;
exports.handleAcpCancelAction = handleAcpCancelAction;
exports.handleAcpSteerAction = handleAcpSteerAction;
exports.handleAcpCloseAction = handleAcpCloseAction;
const node_crypto_1 = require("node:crypto");
const manager_js_1 = require("../../../acp/control-plane/manager.js");
const manager_utils_js_1 = require("../../../acp/control-plane/manager.utils.js");
const spawn_js_1 = require("../../../acp/control-plane/spawn.js");
const policy_js_1 = require("../../../acp/policy.js");
const session_identifiers_js_1 = require("../../../acp/runtime/session-identifiers.js");
const acp_spawn_js_1 = require("../../../agents/acp-spawn.js");
const index_js_1 = require("../../../channels/plugins/index.js");
const thread_bindings_messages_js_1 = require("../../../channels/thread-bindings-messages.js");
const thread_bindings_policy_js_1 = require("../../../channels/thread-bindings-policy.js");
const sessions_js_1 = require("../../../config/sessions.js");
const errors_js_1 = require("../../../infra/errors.js");
const session_binding_normalization_js_1 = require("../../../infra/outbound/session-binding-normalization.js");
const session_binding_service_js_1 = require("../../../infra/outbound/session-binding-service.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const context_js_1 = require("./context.js");
const shared_js_1 = require("./shared.js");
const targets_js_1 = require("./targets.js");
function resolveAcpBindingLabelNoun(params) {
    if (params.placement === "child") {
        return "thread";
    }
    if (!params.threadId) {
        return "conversation";
    }
    return params.conversationId === params.threadId ? "thread" : "conversation";
}
async function resolveBoundReplyChannelData(params) {
    const channelId = (0, index_js_1.normalizeChannelId)(params.binding.conversation.channel);
    if (!channelId) {
        return undefined;
    }
    const buildChannelData = (0, index_js_1.getChannelPlugin)(channelId)?.conversationBindings?.buildBoundReplyChannelData;
    if (!buildChannelData) {
        return undefined;
    }
    const resolved = await buildChannelData({
        operation: "acp-spawn",
        placement: params.placement,
        conversation: params.binding.conversation,
    });
    return resolved ?? undefined;
}
function buildSpawnedAcpBindingMetadata(params) {
    return {
        threadName: (0, thread_bindings_messages_js_1.resolveThreadBindingThreadName)({
            agentId: params.agentId,
            label: params.label,
        }),
        agentId: params.agentId,
        label: params.label,
        boundBy: params.senderId || "unknown",
        introText: (0, thread_bindings_messages_js_1.resolveThreadBindingIntroText)({
            agentId: params.agentId,
            label: params.label,
            idleTimeoutMs: (0, thread_bindings_policy_js_1.resolveThreadBindingIdleTimeoutMsForChannel)({
                cfg: params.cfg,
                channel: params.channel,
                accountId: params.accountId,
            }),
            maxAgeMs: (0, thread_bindings_policy_js_1.resolveThreadBindingMaxAgeMsForChannel)({
                cfg: params.cfg,
                channel: params.channel,
                accountId: params.accountId,
            }),
            sessionCwd: (0, session_identifiers_js_1.resolveAcpSessionCwd)(params.sessionMeta),
            sessionDetails: (0, session_identifiers_js_1.resolveAcpThreadSessionDetailLines)({
                sessionKey: params.sessionKey,
                meta: params.sessionMeta,
            }),
        }),
    };
}
async function bindSpawnedAcpSession(params) {
    try {
        const binding = await params.bindingService.bind({
            targetSessionKey: params.sessionKey,
            targetKind: "session",
            conversation: params.conversationRef,
            placement: params.placement,
            metadata: buildSpawnedAcpBindingMetadata({
                cfg: params.cfg,
                channel: params.channel,
                accountId: params.accountId,
                sessionKey: params.sessionKey,
                agentId: params.agentId,
                label: params.label,
                senderId: params.senderId,
                sessionMeta: params.sessionMeta,
            }),
        });
        return {
            ok: true,
            binding,
        };
    }
    catch (error) {
        const message = (0, errors_js_1.formatErrorMessage)(error);
        return {
            ok: false,
            error: message || params.bindError,
        };
    }
}
async function bindSpawnedAcpSessionToCurrentConversation(params) {
    if (params.bindMode === "off") {
        return {
            ok: false,
            error: "internal: conversation binding is disabled for this spawn",
        };
    }
    const bindingContext = (0, context_js_1.resolveAcpCommandBindingContext)(params.commandParams);
    const channel = bindingContext.channel;
    if (!channel) {
        return {
            ok: false,
            error: "ACP current-conversation binding requires a channel context.",
        };
    }
    const accountId = (0, context_js_1.resolveAcpCommandAccountId)(params.commandParams);
    const bindingPolicy = (0, thread_bindings_policy_js_1.resolveThreadBindingSpawnPolicy)({
        cfg: params.commandParams.cfg,
        channel,
        accountId,
        kind: "acp",
    });
    if (!bindingPolicy.enabled) {
        return {
            ok: false,
            error: (0, thread_bindings_policy_js_1.formatThreadBindingDisabledError)({
                channel: bindingPolicy.channel,
                accountId: bindingPolicy.accountId,
                kind: "acp",
            }),
        };
    }
    const bindingService = (0, session_binding_service_js_1.getSessionBindingService)();
    const capabilities = bindingService.getCapabilities({
        channel: bindingPolicy.channel,
        accountId: bindingPolicy.accountId,
    });
    if (!capabilities.adapterAvailable || !capabilities.bindSupported) {
        return {
            ok: false,
            error: `Conversation bindings are unavailable for ${channel}.`,
        };
    }
    if (!capabilities.placements.includes("current")) {
        return {
            ok: false,
            error: `Conversation bindings do not support current placement for ${channel}.`,
        };
    }
    const currentConversationId = (0, string_coerce_js_1.normalizeOptionalString)(bindingContext.conversationId) ?? "";
    if (!currentConversationId) {
        return {
            ok: false,
            error: `--bind here requires running /acp spawn inside an active ${channel} conversation.`,
        };
    }
    const senderId = (0, string_coerce_js_1.normalizeOptionalString)(params.commandParams.command.senderId) ?? "";
    const conversationRef = (0, session_binding_normalization_js_1.normalizeConversationRef)({
        channel: bindingPolicy.channel,
        accountId: bindingPolicy.accountId,
        conversationId: currentConversationId,
        parentConversationId: bindingContext.parentConversationId,
    });
    const existingBinding = bindingService.resolveByConversation(conversationRef);
    const boundBy = (0, string_coerce_js_1.normalizeOptionalString)(existingBinding?.metadata?.boundBy) ?? "";
    if (existingBinding && boundBy && boundBy !== "system" && senderId && senderId !== boundBy) {
        const currentLabel = resolveAcpBindingLabelNoun({
            placement: "current",
            threadId: bindingContext.threadId,
            conversationId: currentConversationId,
        });
        return {
            ok: false,
            error: `Only ${boundBy} can rebind this ${currentLabel}.`,
        };
    }
    const label = params.label || params.agentId;
    return bindSpawnedAcpSession({
        bindingService,
        sessionKey: params.sessionKey,
        conversationRef,
        placement: "current",
        cfg: params.commandParams.cfg,
        channel: bindingPolicy.channel,
        accountId: bindingPolicy.accountId,
        agentId: params.agentId,
        label,
        senderId,
        sessionMeta: params.sessionMeta,
        bindError: `Failed to bind the current ${channel} conversation to the new ACP session.`,
    });
}
async function bindSpawnedAcpSessionToThread(params) {
    const { commandParams, threadMode } = params;
    if (threadMode === "off") {
        return {
            ok: false,
            error: "internal: thread binding is disabled for this spawn",
        };
    }
    const bindingContext = (0, context_js_1.resolveAcpCommandBindingContext)(commandParams);
    const channel = bindingContext.channel;
    if (!channel) {
        return {
            ok: false,
            error: "ACP thread binding requires a channel context.",
        };
    }
    const accountId = (0, context_js_1.resolveAcpCommandAccountId)(commandParams);
    const spawnPolicy = (0, thread_bindings_policy_js_1.resolveThreadBindingSpawnPolicy)({
        cfg: commandParams.cfg,
        channel,
        accountId,
        kind: "acp",
    });
    if (!spawnPolicy.enabled) {
        return {
            ok: false,
            error: (0, thread_bindings_policy_js_1.formatThreadBindingDisabledError)({
                channel: spawnPolicy.channel,
                accountId: spawnPolicy.accountId,
                kind: "acp",
            }),
        };
    }
    if (!spawnPolicy.spawnEnabled) {
        return {
            ok: false,
            error: (0, thread_bindings_policy_js_1.formatThreadBindingSpawnDisabledError)({
                channel: spawnPolicy.channel,
                accountId: spawnPolicy.accountId,
                kind: "acp",
            }),
        };
    }
    const bindingService = (0, session_binding_service_js_1.getSessionBindingService)();
    const capabilities = bindingService.getCapabilities({
        channel: spawnPolicy.channel,
        accountId: spawnPolicy.accountId,
    });
    if (!capabilities.adapterAvailable) {
        return {
            ok: false,
            error: `Thread bindings are unavailable for ${channel}.`,
        };
    }
    if (!capabilities.bindSupported) {
        return {
            ok: false,
            error: `Thread bindings are unavailable for ${channel}.`,
        };
    }
    const currentThreadId = bindingContext.threadId ?? "";
    const currentConversationId = (0, string_coerce_js_1.normalizeOptionalString)(bindingContext.conversationId) ?? "";
    const requiresThreadIdForHere = (0, thread_bindings_policy_js_1.requiresNativeThreadContextForThreadHere)(channel);
    if (threadMode === "here" &&
        ((requiresThreadIdForHere && !currentThreadId) ||
            (!requiresThreadIdForHere && !currentConversationId))) {
        return {
            ok: false,
            error: `--thread here requires running /acp spawn inside an active ${channel} thread/conversation.`,
        };
    }
    const placement = (0, thread_bindings_policy_js_1.resolveThreadBindingPlacementForCurrentContext)({
        channel,
        threadId: currentThreadId || undefined,
    });
    if (!capabilities.placements.includes(placement)) {
        return {
            ok: false,
            error: `Thread bindings do not support ${placement} placement for ${channel}.`,
        };
    }
    if (!currentConversationId) {
        return {
            ok: false,
            error: `Could not resolve a ${channel} conversation for ACP thread spawn.`,
        };
    }
    const senderId = (0, string_coerce_js_1.normalizeOptionalString)(commandParams.command.senderId) ?? "";
    const conversationRef = (0, session_binding_normalization_js_1.normalizeConversationRef)({
        channel: spawnPolicy.channel,
        accountId: spawnPolicy.accountId,
        conversationId: currentConversationId,
        parentConversationId: bindingContext.parentConversationId,
    });
    if (placement === "current") {
        const existingBinding = bindingService.resolveByConversation(conversationRef);
        const boundBy = (0, string_coerce_js_1.normalizeOptionalString)(existingBinding?.metadata?.boundBy) ?? "";
        if (existingBinding && boundBy && boundBy !== "system" && senderId && senderId !== boundBy) {
            const currentLabel = resolveAcpBindingLabelNoun({
                placement,
                threadId: currentThreadId || undefined,
                conversationId: currentConversationId,
            });
            return {
                ok: false,
                error: `Only ${boundBy} can rebind this ${currentLabel}.`,
            };
        }
    }
    const label = params.label || params.agentId;
    return bindSpawnedAcpSession({
        bindingService,
        sessionKey: params.sessionKey,
        conversationRef,
        placement,
        cfg: commandParams.cfg,
        channel: spawnPolicy.channel,
        accountId: spawnPolicy.accountId,
        agentId: params.agentId,
        label,
        senderId,
        sessionMeta: params.sessionMeta,
        bindError: `Failed to bind a ${channel} thread/conversation to the new ACP session.`,
    });
}
async function cleanupFailedSpawn(params) {
    await (0, spawn_js_1.cleanupFailedAcpSpawn)({
        cfg: params.cfg,
        sessionKey: params.sessionKey,
        shouldDeleteSession: params.shouldDeleteSession,
        deleteTranscript: false,
        runtimeCloseHandle: params.initializedRuntime,
    });
}
async function persistSpawnedSessionLabel(params) {
    const label = (0, string_coerce_js_1.normalizeOptionalString)(params.label);
    if (!label) {
        return;
    }
    const now = Date.now();
    if (params.commandParams.sessionStore) {
        const existing = params.commandParams.sessionStore[params.sessionKey];
        if (existing) {
            params.commandParams.sessionStore[params.sessionKey] = {
                ...existing,
                label,
                updatedAt: now,
            };
        }
    }
    if (!params.commandParams.storePath) {
        return;
    }
    await (0, sessions_js_1.updateSessionStore)(params.commandParams.storePath, (store) => {
        const existing = store[params.sessionKey];
        if (!existing) {
            return;
        }
        store[params.sessionKey] = {
            ...existing,
            label,
            updatedAt: now,
        };
    });
}
async function handleAcpSpawnAction(params, restTokens) {
    if (!(0, policy_js_1.isAcpEnabledByPolicy)(params.cfg)) {
        return (0, shared_js_1.stopWithText)("ACP is disabled by policy (`acp.enabled=false`).");
    }
    const parsed = (0, shared_js_1.parseSpawnInput)(params, restTokens);
    if (!parsed.ok) {
        return (0, shared_js_1.stopWithText)(`⚠️ ${parsed.error}`);
    }
    const spawn = parsed.value;
    const runtimePolicyError = (0, acp_spawn_js_1.resolveAcpSpawnRuntimePolicyError)({
        cfg: params.cfg,
        requesterSessionKey: params.sessionKey,
    });
    if (runtimePolicyError) {
        return (0, shared_js_1.stopWithText)(`⚠️ ${runtimePolicyError}`);
    }
    const agentPolicyError = (0, policy_js_1.resolveAcpAgentPolicyError)(params.cfg, spawn.agentId);
    if (agentPolicyError) {
        return (0, shared_js_1.stopWithText)((0, shared_js_1.collectAcpErrorText)({
            error: agentPolicyError,
            fallbackCode: "ACP_SESSION_INIT_FAILED",
            fallbackMessage: "ACP target agent is not allowed by policy.",
        }));
    }
    const acpManager = (0, manager_js_1.getAcpSessionManager)();
    const sessionKey = `agent:${spawn.agentId}:acp:${(0, node_crypto_1.randomUUID)()}`;
    let initializedBackend = "";
    let initializedMeta;
    let initializedRuntime;
    try {
        const initialized = await acpManager.initializeSession({
            cfg: params.cfg,
            sessionKey,
            agent: spawn.agentId,
            mode: spawn.mode,
            cwd: spawn.cwd,
        });
        initializedRuntime = {
            runtime: initialized.runtime,
            handle: initialized.handle,
        };
        initializedBackend = initialized.handle.backend || initialized.meta.backend;
        initializedMeta = initialized.meta;
    }
    catch (err) {
        return (0, shared_js_1.stopWithText)((0, shared_js_1.collectAcpErrorText)({
            error: err,
            fallbackCode: "ACP_SESSION_INIT_FAILED",
            fallbackMessage: "Could not initialize ACP session runtime.",
        }));
    }
    let binding = null;
    if (spawn.bind !== "off") {
        const bound = await bindSpawnedAcpSessionToCurrentConversation({
            commandParams: params,
            sessionKey,
            agentId: spawn.agentId,
            label: spawn.label,
            bindMode: spawn.bind,
            sessionMeta: initializedMeta,
        });
        if (!bound.ok) {
            await cleanupFailedSpawn({
                cfg: params.cfg,
                sessionKey,
                shouldDeleteSession: true,
                initializedRuntime,
            });
            return (0, shared_js_1.stopWithText)(`⚠️ ${bound.error}`);
        }
        binding = bound.binding;
    }
    else if (spawn.thread !== "off") {
        const bound = await bindSpawnedAcpSessionToThread({
            commandParams: params,
            sessionKey,
            agentId: spawn.agentId,
            label: spawn.label,
            threadMode: spawn.thread,
            sessionMeta: initializedMeta,
        });
        if (!bound.ok) {
            await cleanupFailedSpawn({
                cfg: params.cfg,
                sessionKey,
                shouldDeleteSession: true,
                initializedRuntime,
            });
            return (0, shared_js_1.stopWithText)(`⚠️ ${bound.error}`);
        }
        binding = bound.binding;
    }
    try {
        await persistSpawnedSessionLabel({
            commandParams: params,
            sessionKey,
            label: spawn.label,
        });
    }
    catch (err) {
        await cleanupFailedSpawn({
            cfg: params.cfg,
            sessionKey,
            shouldDeleteSession: true,
            initializedRuntime,
        });
        const message = (0, errors_js_1.formatErrorMessage)(err);
        return (0, shared_js_1.stopWithText)(`⚠️ ACP spawn failed: ${message}`);
    }
    const parts = [
        `✅ Spawned ACP session ${sessionKey} (${spawn.mode}, backend ${initializedBackend}).`,
    ];
    if (binding) {
        const currentConversationId = (0, string_coerce_js_1.normalizeOptionalString)((0, context_js_1.resolveAcpCommandConversationId)(params)) ?? "";
        const boundConversationId = binding.conversation.conversationId.trim();
        const bindingPlacement = currentConversationId && boundConversationId === currentConversationId ? "current" : "child";
        const placementLabel = resolveAcpBindingLabelNoun({
            conversationId: currentConversationId,
            placement: bindingPlacement,
            threadId: (0, context_js_1.resolveAcpCommandThreadId)(params),
        });
        if (bindingPlacement === "current") {
            parts.push(`Bound this ${placementLabel} to ${sessionKey}.`);
        }
        else {
            parts.push(`Created ${placementLabel} ${boundConversationId} and bound it to ${sessionKey}.`);
        }
        const channelData = await resolveBoundReplyChannelData({
            binding,
            placement: bindingPlacement,
        });
        if (channelData) {
            return {
                shouldContinue: false,
                reply: {
                    text: parts.join(" "),
                    channelData,
                },
            };
        }
    }
    else {
        parts.push("Session is unbound (use /acp spawn ... --bind here to bind this conversation, or /focus <session-key> where supported).");
    }
    const dispatchNote = (0, policy_js_1.resolveAcpDispatchPolicyMessage)(params.cfg);
    if (dispatchNote) {
        parts.push(`ℹ️ ${dispatchNote}`);
    }
    return (0, shared_js_1.stopWithText)(parts.join(" "));
}
function resolveAcpSessionForCommandOrStop(params) {
    const resolved = params.acpManager.resolveSession({
        cfg: params.cfg,
        sessionKey: params.sessionKey,
    });
    const error = (0, manager_utils_js_1.resolveAcpSessionResolutionError)(resolved);
    if (error) {
        return (0, shared_js_1.stopWithText)((0, shared_js_1.collectAcpErrorText)({
            error,
            fallbackCode: "ACP_SESSION_INIT_FAILED",
            fallbackMessage: error.message,
        }));
    }
    return null;
}
async function resolveAcpTokenTargetSessionKeyOrStop(params) {
    const token = (0, string_coerce_js_1.normalizeOptionalString)(params.restTokens.join(" "));
    const target = await (0, targets_js_1.resolveAcpTargetSessionKey)({
        commandParams: params.commandParams,
        token,
    });
    if (!target.ok) {
        return (0, shared_js_1.stopWithText)(`⚠️ ${target.error}`);
    }
    return target.sessionKey;
}
async function withResolvedAcpSessionTarget(params) {
    const acpManager = (0, manager_js_1.getAcpSessionManager)();
    const targetSessionKey = await resolveAcpTokenTargetSessionKeyOrStop({
        commandParams: params.commandParams,
        restTokens: params.restTokens,
    });
    if (typeof targetSessionKey !== "string") {
        return targetSessionKey;
    }
    const guardFailure = resolveAcpSessionForCommandOrStop({
        acpManager,
        cfg: params.commandParams.cfg,
        sessionKey: targetSessionKey,
    });
    if (guardFailure) {
        return guardFailure;
    }
    return await params.run({
        acpManager,
        sessionKey: targetSessionKey,
    });
}
async function handleAcpCancelAction(params, restTokens) {
    return await withResolvedAcpSessionTarget({
        commandParams: params,
        restTokens,
        run: async ({ acpManager, sessionKey }) => await (0, shared_js_1.withAcpCommandErrorBoundary)({
            run: async () => await acpManager.cancelSession({
                cfg: params.cfg,
                sessionKey,
                reason: "manual-cancel",
            }),
            fallbackCode: "ACP_TURN_FAILED",
            fallbackMessage: "ACP cancel failed before completion.",
            onSuccess: () => (0, shared_js_1.stopWithText)(`✅ Cancel requested for ACP session ${sessionKey}.`),
        }),
    });
}
async function runAcpSteer(params) {
    const acpManager = (0, manager_js_1.getAcpSessionManager)();
    let output = "";
    await acpManager.runTurn({
        cfg: params.cfg,
        sessionKey: params.sessionKey,
        text: params.instruction,
        mode: "steer",
        requestId: params.requestId,
        onEvent: (event) => {
            if (event.type !== "text_delta") {
                return;
            }
            if (event.stream && event.stream !== "output") {
                return;
            }
            if (event.text) {
                output += event.text;
                if (output.length > shared_js_1.ACP_STEER_OUTPUT_LIMIT) {
                    output = `${output.slice(0, shared_js_1.ACP_STEER_OUTPUT_LIMIT)}…`;
                }
            }
        },
    });
    return output.trim();
}
async function handleAcpSteerAction(params, restTokens) {
    const dispatchPolicyError = (0, policy_js_1.resolveAcpDispatchPolicyError)(params.cfg);
    if (dispatchPolicyError) {
        return (0, shared_js_1.stopWithText)((0, shared_js_1.collectAcpErrorText)({
            error: dispatchPolicyError,
            fallbackCode: "ACP_DISPATCH_DISABLED",
            fallbackMessage: dispatchPolicyError.message,
        }));
    }
    const parsed = (0, shared_js_1.parseSteerInput)(restTokens);
    if (!parsed.ok) {
        return (0, shared_js_1.stopWithText)(`⚠️ ${parsed.error}`);
    }
    const acpManager = (0, manager_js_1.getAcpSessionManager)();
    const target = await (0, targets_js_1.resolveAcpTargetSessionKey)({
        commandParams: params,
        token: parsed.value.sessionToken,
    });
    if (!target.ok) {
        return (0, shared_js_1.stopWithText)(`⚠️ ${target.error}`);
    }
    const guardFailure = resolveAcpSessionForCommandOrStop({
        acpManager,
        cfg: params.cfg,
        sessionKey: target.sessionKey,
    });
    if (guardFailure) {
        return guardFailure;
    }
    return await (0, shared_js_1.withAcpCommandErrorBoundary)({
        run: async () => await runAcpSteer({
            cfg: params.cfg,
            sessionKey: target.sessionKey,
            instruction: parsed.value.instruction,
            requestId: `${(0, shared_js_1.resolveCommandRequestId)(params)}:steer`,
        }),
        fallbackCode: "ACP_TURN_FAILED",
        fallbackMessage: "ACP steer failed before completion.",
        onSuccess: (steerOutput) => {
            if (!steerOutput) {
                return (0, shared_js_1.stopWithText)(`✅ ACP steer sent to ${target.sessionKey}.`);
            }
            return (0, shared_js_1.stopWithText)(`✅ ACP steer sent to ${target.sessionKey}.\n${steerOutput}`);
        },
    });
}
async function handleAcpCloseAction(params, restTokens) {
    return await withResolvedAcpSessionTarget({
        commandParams: params,
        restTokens,
        run: async ({ acpManager, sessionKey }) => {
            let runtimeNotice = "";
            try {
                const closed = await acpManager.closeSession({
                    cfg: params.cfg,
                    sessionKey,
                    reason: "manual-close",
                    allowBackendUnavailable: true,
                    clearMeta: true,
                });
                runtimeNotice = closed.runtimeNotice ? ` (${closed.runtimeNotice})` : "";
            }
            catch (error) {
                return (0, shared_js_1.stopWithText)((0, shared_js_1.collectAcpErrorText)({
                    error,
                    fallbackCode: "ACP_TURN_FAILED",
                    fallbackMessage: "ACP close failed before completion.",
                }));
            }
            const removedBindings = await (0, session_binding_service_js_1.getSessionBindingService)().unbind({
                targetSessionKey: sessionKey,
                reason: "manual",
            });
            return (0, shared_js_1.stopWithText)(`✅ Closed ACP session ${sessionKey}${runtimeNotice}. Removed ${removedBindings.length} binding${removedBindings.length === 1 ? "" : "s"}.`);
        },
    });
}
