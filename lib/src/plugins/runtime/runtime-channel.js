"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRuntimeChannel = createRuntimeChannel;
const identity_js_1 = require("../../agents/identity.js");
const chunk_js_1 = require("../../auto-reply/chunk.js");
const command_detection_js_1 = require("../../auto-reply/command-detection.js");
const commands_registry_js_1 = require("../../auto-reply/commands-registry.js");
const dispatch_js_1 = require("../../auto-reply/dispatch.js");
const envelope_js_1 = require("../../auto-reply/envelope.js");
const inbound_debounce_js_1 = require("../../auto-reply/inbound-debounce.js");
const dispatch_from_config_js_1 = require("../../auto-reply/reply/dispatch-from-config.js");
const inbound_context_js_1 = require("../../auto-reply/reply/inbound-context.js");
const mentions_js_1 = require("../../auto-reply/reply/mentions.js");
const provider_dispatcher_js_1 = require("../../auto-reply/reply/provider-dispatcher.js");
const reply_dispatcher_js_1 = require("../../auto-reply/reply/reply-dispatcher.js");
const ack_reactions_js_1 = require("../../channels/ack-reactions.js");
const command_gating_js_1 = require("../../channels/command-gating.js");
const mention_gating_js_1 = require("../../channels/mention-gating.js");
const conversation_bindings_js_1 = require("../../channels/plugins/conversation-bindings.js");
const load_js_1 = require("../../channels/plugins/outbound/load.js");
const session_js_1 = require("../../channels/session.js");
const group_policy_js_1 = require("../../config/group-policy.js");
const markdown_tables_js_1 = require("../../config/markdown-tables.js");
const sessions_js_1 = require("../../config/sessions.js");
const channel_activity_js_1 = require("../../infra/channel-activity.js");
const logging_js_1 = require("../../logging.js");
const tables_js_1 = require("../../markdown/tables.js");
const fetch_js_1 = require("../../media/fetch.js");
const store_js_1 = require("../../media/store.js");
const pairing_messages_js_1 = require("../../pairing/pairing-messages.js");
const pairing_store_js_1 = require("../../pairing/pairing-store.js");
const resolve_route_js_1 = require("../../routing/resolve-route.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const log = (0, logging_js_1.createSubsystemLogger)("plugins/runtime-channel");
function normalizeRuntimeContextString(value) {
    return (0, string_coerce_js_1.normalizeOptionalString)(value) ?? "";
}
function normalizeRuntimeContextKey(params) {
    const channelId = normalizeRuntimeContextString(params.channelId);
    const capability = normalizeRuntimeContextString(params.capability);
    const accountId = normalizeRuntimeContextString(params.accountId);
    if (!channelId || !capability) {
        return null;
    }
    return {
        mapKey: `${channelId}\u0000${accountId}\u0000${capability}`,
        normalizedKey: {
            channelId,
            capability,
            ...(accountId ? { accountId } : {}),
        },
    };
}
function doesRuntimeContextWatcherMatch(params) {
    if (params.watcher.channelId && params.watcher.channelId !== params.event.key.channelId) {
        return false;
    }
    if (params.watcher.accountId !== undefined &&
        params.watcher.accountId !== (params.event.key.accountId ?? "")) {
        return false;
    }
    if (params.watcher.capability && params.watcher.capability !== params.event.key.capability) {
        return false;
    }
    return true;
}
function createRuntimeChannel() {
    const runtimeContexts = new Map();
    const runtimeContextWatchers = new Set();
    const emitRuntimeContextEvent = (event) => {
        for (const watcher of runtimeContextWatchers) {
            if (!doesRuntimeContextWatcherMatch({ watcher: watcher.filter, event })) {
                continue;
            }
            try {
                watcher.onEvent(event);
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                log.error(`runtime context watcher failed during ${event.type} ` +
                    `channel=${event.key.channelId} capability=${event.key.capability}` +
                    (event.key.accountId ? ` account=${event.key.accountId}` : "") +
                    `: ${message}`);
            }
        }
    };
    const channelRuntime = {
        text: {
            chunkByNewline: chunk_js_1.chunkByNewline,
            chunkMarkdownText: chunk_js_1.chunkMarkdownText,
            chunkMarkdownTextWithMode: chunk_js_1.chunkMarkdownTextWithMode,
            chunkText: chunk_js_1.chunkText,
            chunkTextWithMode: chunk_js_1.chunkTextWithMode,
            resolveChunkMode: chunk_js_1.resolveChunkMode,
            resolveTextChunkLimit: chunk_js_1.resolveTextChunkLimit,
            hasControlCommand: command_detection_js_1.hasControlCommand,
            resolveMarkdownTableMode: markdown_tables_js_1.resolveMarkdownTableMode,
            convertMarkdownTables: tables_js_1.convertMarkdownTables,
        },
        reply: {
            dispatchReplyWithBufferedBlockDispatcher: provider_dispatcher_js_1.dispatchReplyWithBufferedBlockDispatcher,
            createReplyDispatcherWithTyping: reply_dispatcher_js_1.createReplyDispatcherWithTyping,
            resolveEffectiveMessagesConfig: identity_js_1.resolveEffectiveMessagesConfig,
            resolveHumanDelayConfig: identity_js_1.resolveHumanDelayConfig,
            dispatchReplyFromConfig: dispatch_from_config_js_1.dispatchReplyFromConfig,
            withReplyDispatcher: dispatch_js_1.withReplyDispatcher,
            finalizeInboundContext: inbound_context_js_1.finalizeInboundContext,
            formatAgentEnvelope: envelope_js_1.formatAgentEnvelope,
            /** @deprecated Prefer `BodyForAgent` + structured user-context blocks (do not build plaintext envelopes for prompts). */
            formatInboundEnvelope: envelope_js_1.formatInboundEnvelope,
            resolveEnvelopeFormatOptions: envelope_js_1.resolveEnvelopeFormatOptions,
        },
        routing: {
            buildAgentSessionKey: resolve_route_js_1.buildAgentSessionKey,
            resolveAgentRoute: resolve_route_js_1.resolveAgentRoute,
        },
        pairing: {
            buildPairingReply: pairing_messages_js_1.buildPairingReply,
            readAllowFromStore: ({ channel, accountId, env }) => (0, pairing_store_js_1.readChannelAllowFromStore)(channel, env, accountId),
            upsertPairingRequest: ({ channel, id, accountId, meta, env, pairingAdapter }) => (0, pairing_store_js_1.upsertChannelPairingRequest)({
                channel,
                id,
                accountId,
                meta,
                env,
                pairingAdapter,
            }),
        },
        media: {
            fetchRemoteMedia: fetch_js_1.fetchRemoteMedia,
            saveMediaBuffer: store_js_1.saveMediaBuffer,
        },
        activity: {
            record: channel_activity_js_1.recordChannelActivity,
            get: channel_activity_js_1.getChannelActivity,
        },
        session: {
            resolveStorePath: sessions_js_1.resolveStorePath,
            readSessionUpdatedAt: sessions_js_1.readSessionUpdatedAt,
            recordSessionMetaFromInbound: sessions_js_1.recordSessionMetaFromInbound,
            recordInboundSession: session_js_1.recordInboundSession,
            updateLastRoute: sessions_js_1.updateLastRoute,
        },
        mentions: {
            buildMentionRegexes: mentions_js_1.buildMentionRegexes,
            matchesMentionPatterns: mentions_js_1.matchesMentionPatterns,
            matchesMentionWithExplicit: mentions_js_1.matchesMentionWithExplicit,
            implicitMentionKindWhen: mention_gating_js_1.implicitMentionKindWhen,
            resolveInboundMentionDecision: mention_gating_js_1.resolveInboundMentionDecision,
        },
        reactions: {
            shouldAckReaction: ack_reactions_js_1.shouldAckReaction,
            removeAckReactionAfterReply: ack_reactions_js_1.removeAckReactionAfterReply,
        },
        groups: {
            resolveGroupPolicy: group_policy_js_1.resolveChannelGroupPolicy,
            resolveRequireMention: group_policy_js_1.resolveChannelGroupRequireMention,
        },
        debounce: {
            createInboundDebouncer: inbound_debounce_js_1.createInboundDebouncer,
            resolveInboundDebounceMs: inbound_debounce_js_1.resolveInboundDebounceMs,
        },
        commands: {
            resolveCommandAuthorizedFromAuthorizers: command_gating_js_1.resolveCommandAuthorizedFromAuthorizers,
            isControlCommandMessage: command_detection_js_1.isControlCommandMessage,
            shouldComputeCommandAuthorized: command_detection_js_1.shouldComputeCommandAuthorized,
            shouldHandleTextCommands: commands_registry_js_1.shouldHandleTextCommands,
        },
        outbound: {
            loadAdapter: load_js_1.loadChannelOutboundAdapter,
        },
        threadBindings: {
            setIdleTimeoutBySessionKey: ({ channelId, targetSessionKey, accountId, idleTimeoutMs }) => (0, conversation_bindings_js_1.setChannelConversationBindingIdleTimeoutBySessionKey)({
                channelId,
                targetSessionKey,
                accountId,
                idleTimeoutMs,
            }),
            setMaxAgeBySessionKey: ({ channelId, targetSessionKey, accountId, maxAgeMs }) => (0, conversation_bindings_js_1.setChannelConversationBindingMaxAgeBySessionKey)({
                channelId,
                targetSessionKey,
                accountId,
                maxAgeMs,
            }),
        },
        runtimeContexts: {
            register: (params) => {
                const normalized = normalizeRuntimeContextKey(params);
                if (!normalized) {
                    return { dispose: () => { } };
                }
                if (params.abortSignal?.aborted) {
                    return { dispose: () => { } };
                }
                const token = Symbol(normalized.mapKey);
                let disposed = false;
                const dispose = () => {
                    if (disposed) {
                        return;
                    }
                    disposed = true;
                    const current = runtimeContexts.get(normalized.mapKey);
                    if (!current || current.token !== token) {
                        return;
                    }
                    runtimeContexts.delete(normalized.mapKey);
                    emitRuntimeContextEvent({
                        type: "unregistered",
                        key: normalized.normalizedKey,
                    });
                };
                params.abortSignal?.addEventListener("abort", dispose, { once: true });
                if (params.abortSignal?.aborted) {
                    dispose();
                    return { dispose };
                }
                runtimeContexts.set(normalized.mapKey, {
                    token,
                    context: params.context,
                    normalizedKey: normalized.normalizedKey,
                });
                if (disposed) {
                    return { dispose };
                }
                emitRuntimeContextEvent({
                    type: "registered",
                    key: normalized.normalizedKey,
                    context: params.context,
                });
                return { dispose };
            },
            get: (params) => {
                const normalized = normalizeRuntimeContextKey(params);
                if (!normalized) {
                    return undefined;
                }
                return runtimeContexts.get(normalized.mapKey)?.context;
            },
            watch: (params) => {
                const watcher = {
                    filter: {
                        ...(params.channelId?.trim() ? { channelId: params.channelId.trim() } : {}),
                        ...(params.accountId != null ? { accountId: params.accountId.trim() } : {}),
                        ...(params.capability?.trim() ? { capability: params.capability.trim() } : {}),
                    },
                    onEvent: params.onEvent,
                };
                runtimeContextWatchers.add(watcher);
                return () => {
                    runtimeContextWatchers.delete(watcher);
                };
            },
        },
    };
    return channelRuntime;
}
