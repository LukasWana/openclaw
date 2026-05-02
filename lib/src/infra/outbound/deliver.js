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
exports.resolveOutboundSendDep = exports.normalizeOutboundPayloads = void 0;
exports.deliverOutboundPayloads = deliverOutboundPayloads;
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const chunk_js_1 = require("../../auto-reply/chunk.js");
const load_js_1 = require("../../channels/plugins/outbound/load.js");
const transcript_mirror_js_1 = require("../../config/sessions/transcript-mirror.js");
const fire_and_forget_js_1 = require("../../hooks/fire-and-forget.js");
const internal_hooks_js_1 = require("../../hooks/internal-hooks.js");
const message_hook_mappers_js_1 = require("../../hooks/message-hook-mappers.js");
const payload_js_1 = require("../../interactive/payload.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const read_capability_js_1 = require("../../media/read-capability.js");
const hook_runner_global_js_1 = require("../../plugins/hook-runner-global.js");
const errors_js_1 = require("../errors.js");
const abort_js_1 = require("./abort.js");
const delivery_queue_js_1 = require("./delivery-queue.js");
const payloads_js_1 = require("./payloads.js");
var payloads_js_2 = require("./payloads.js");
Object.defineProperty(exports, "normalizeOutboundPayloads", { enumerable: true, get: function () { return payloads_js_2.normalizeOutboundPayloads; } });
var send_deps_js_1 = require("./send-deps.js");
Object.defineProperty(exports, "resolveOutboundSendDep", { enumerable: true, get: function () { return send_deps_js_1.resolveOutboundSendDep; } });
const log = (0, subsystem_js_1.createSubsystemLogger)("outbound/deliver");
let transcriptRuntimePromise;
async function loadTranscriptRuntime() {
    transcriptRuntimePromise ?? (transcriptRuntimePromise = Promise.resolve().then(() => __importStar(require("../../config/sessions/transcript.runtime.js"))));
    return await transcriptRuntimePromise;
}
let channelBootstrapRuntimePromise;
async function loadChannelBootstrapRuntime() {
    channelBootstrapRuntimePromise ?? (channelBootstrapRuntimePromise = Promise.resolve().then(() => __importStar(require("./channel-bootstrap.runtime.js"))));
    return await channelBootstrapRuntimePromise;
}
// Channel docking: outbound delivery delegates to plugin.outbound adapters.
async function createChannelHandler(params) {
    let outbound = await (0, load_js_1.loadChannelOutboundAdapter)(params.channel);
    if (!outbound) {
        const { bootstrapOutboundChannelPlugin } = await loadChannelBootstrapRuntime();
        bootstrapOutboundChannelPlugin({
            channel: params.channel,
            cfg: params.cfg,
        });
        outbound = await (0, load_js_1.loadChannelOutboundAdapter)(params.channel);
    }
    const handler = createPluginHandler({ ...params, outbound });
    if (!handler) {
        throw new Error(`Outbound not configured for channel: ${params.channel}`);
    }
    return handler;
}
function createPluginHandler(params) {
    const outbound = params.outbound;
    if (!outbound?.sendText) {
        return null;
    }
    const baseCtx = createChannelOutboundContextBase(params);
    const sendText = outbound.sendText;
    const sendMedia = outbound.sendMedia;
    const chunker = outbound.chunker ?? null;
    const chunkerMode = outbound.chunkerMode;
    const resolveCtx = (overrides) => ({
        ...baseCtx,
        replyToId: overrides?.replyToId ?? baseCtx.replyToId,
        threadId: overrides?.threadId ?? baseCtx.threadId,
        audioAsVoice: overrides?.audioAsVoice,
    });
    return {
        chunker,
        chunkerMode,
        textChunkLimit: outbound.textChunkLimit,
        supportsMedia: Boolean(sendMedia),
        sanitizeText: outbound.sanitizeText
            ? (payload) => outbound.sanitizeText({ text: payload.text ?? "", payload })
            : undefined,
        normalizePayload: outbound.normalizePayload
            ? (payload) => outbound.normalizePayload({ payload })
            : undefined,
        shouldSkipPlainTextSanitization: outbound.shouldSkipPlainTextSanitization
            ? (payload) => outbound.shouldSkipPlainTextSanitization({ payload })
            : undefined,
        resolveEffectiveTextChunkLimit: outbound.resolveEffectiveTextChunkLimit
            ? (fallbackLimit) => outbound.resolveEffectiveTextChunkLimit({
                cfg: params.cfg,
                accountId: params.accountId ?? undefined,
                fallbackLimit,
            })
            : undefined,
        sendPayload: outbound.sendPayload
            ? async (payload, overrides) => outbound.sendPayload({
                ...resolveCtx(overrides),
                text: payload.text ?? "",
                mediaUrl: payload.mediaUrl,
                payload,
            })
            : undefined,
        sendFormattedText: outbound.sendFormattedText
            ? async (text, overrides) => outbound.sendFormattedText({
                ...resolveCtx(overrides),
                text,
            })
            : undefined,
        sendFormattedMedia: outbound.sendFormattedMedia
            ? async (caption, mediaUrl, overrides) => outbound.sendFormattedMedia({
                ...resolveCtx(overrides),
                text: caption,
                mediaUrl,
            })
            : undefined,
        sendText: async (text, overrides) => sendText({
            ...resolveCtx(overrides),
            text,
        }),
        sendMedia: async (caption, mediaUrl, overrides) => {
            if (sendMedia) {
                return sendMedia({
                    ...resolveCtx(overrides),
                    text: caption,
                    mediaUrl,
                });
            }
            return sendText({
                ...resolveCtx(overrides),
                text: caption,
            });
        },
    };
}
function createChannelOutboundContextBase(params) {
    return {
        cfg: params.cfg,
        to: params.to,
        accountId: params.accountId,
        replyToId: params.replyToId,
        threadId: params.threadId,
        identity: params.identity,
        gifPlayback: params.gifPlayback,
        forceDocument: params.forceDocument,
        deps: params.deps,
        silent: params.silent,
        mediaAccess: params.mediaAccess,
        mediaLocalRoots: params.mediaAccess?.localRoots,
        mediaReadFile: params.mediaAccess?.readFile,
        gatewayClientScopes: params.gatewayClientScopes,
    };
}
const isAbortError = (err) => err instanceof Error && err.name === "AbortError";
function collectPayloadMediaSources(plan) {
    return plan.flatMap((entry) => entry.parts.mediaUrls);
}
function normalizeEmptyPayloadForDelivery(payload) {
    const text = typeof payload.text === "string" ? payload.text : "";
    if (!text.trim()) {
        if (!(0, payload_js_1.hasReplyPayloadContent)({ ...payload, text })) {
            return null;
        }
        if (text) {
            return {
                ...payload,
                text: "",
            };
        }
    }
    return payload;
}
function normalizePayloadsForChannelDelivery(plan, handler) {
    const normalizedPayloads = [];
    for (const payload of (0, payloads_js_1.projectOutboundPayloadPlanForDelivery)(plan)) {
        let sanitizedPayload = payload;
        if (handler.sanitizeText && sanitizedPayload.text) {
            if (!handler.shouldSkipPlainTextSanitization?.(sanitizedPayload)) {
                sanitizedPayload = {
                    ...sanitizedPayload,
                    text: handler.sanitizeText(sanitizedPayload),
                };
            }
        }
        const normalizedPayload = handler.normalizePayload
            ? handler.normalizePayload(sanitizedPayload)
            : sanitizedPayload;
        const normalized = normalizedPayload
            ? normalizeEmptyPayloadForDelivery(normalizedPayload)
            : null;
        if (normalized) {
            normalizedPayloads.push(normalized);
        }
    }
    return normalizedPayloads;
}
function buildPayloadSummary(payload) {
    return (0, payloads_js_1.summarizeOutboundPayloadForTransport)(payload);
}
function createMessageSentEmitter(params) {
    const hasMessageSentHooks = params.hookRunner?.hasHooks("message_sent") ?? false;
    const canEmitInternalHook = Boolean(params.sessionKeyForInternalHooks);
    const emitMessageSent = (event) => {
        if (!hasMessageSentHooks && !canEmitInternalHook) {
            return;
        }
        const canonical = (0, message_hook_mappers_js_1.buildCanonicalSentMessageHookContext)({
            to: params.to,
            content: event.content,
            success: event.success,
            error: event.error,
            channelId: params.channel,
            accountId: params.accountId ?? undefined,
            conversationId: params.to,
            messageId: event.messageId,
            isGroup: params.mirrorIsGroup,
            groupId: params.mirrorGroupId,
        });
        if (hasMessageSentHooks) {
            (0, fire_and_forget_js_1.fireAndForgetHook)(params.hookRunner.runMessageSent((0, message_hook_mappers_js_1.toPluginMessageSentEvent)(canonical), (0, message_hook_mappers_js_1.toPluginMessageContext)(canonical)), "deliverOutboundPayloads: message_sent plugin hook failed", (message) => {
                log.warn(message);
            });
        }
        if (!canEmitInternalHook) {
            return;
        }
        (0, fire_and_forget_js_1.fireAndForgetHook)((0, internal_hooks_js_1.triggerInternalHook)((0, internal_hooks_js_1.createInternalHookEvent)("message", "sent", params.sessionKeyForInternalHooks, (0, message_hook_mappers_js_1.toInternalMessageSentContext)(canonical))), "deliverOutboundPayloads: message:sent internal hook failed", (message) => {
            log.warn(message);
        });
    };
    return { emitMessageSent, hasMessageSentHooks };
}
async function applyMessageSendingHook(params) {
    if (!params.enabled) {
        return {
            cancelled: false,
            payload: params.payload,
            payloadSummary: params.payloadSummary,
        };
    }
    try {
        const sendingResult = await params.hookRunner.runMessageSending({
            to: params.to,
            content: params.payloadSummary.text,
            metadata: {
                channel: params.channel,
                accountId: params.accountId,
                mediaUrls: params.payloadSummary.mediaUrls,
            },
        }, {
            channelId: params.channel,
            accountId: params.accountId ?? undefined,
        });
        if (sendingResult?.cancel) {
            return {
                cancelled: true,
                payload: params.payload,
                payloadSummary: params.payloadSummary,
            };
        }
        if (sendingResult?.content == null) {
            return {
                cancelled: false,
                payload: params.payload,
                payloadSummary: params.payloadSummary,
            };
        }
        const payload = {
            ...params.payload,
            text: sendingResult.content,
        };
        return {
            cancelled: false,
            payload,
            payloadSummary: {
                ...params.payloadSummary,
                text: sendingResult.content,
            },
        };
    }
    catch {
        // Don't block delivery on hook failure.
        return {
            cancelled: false,
            payload: params.payload,
            payloadSummary: params.payloadSummary,
        };
    }
}
async function deliverOutboundPayloads(params) {
    const { channel, to, payloads } = params;
    // Write-ahead delivery queue: persist before sending, remove after success.
    const queueId = params.skipQueue
        ? null
        : await (0, delivery_queue_js_1.enqueueDelivery)({
            channel,
            to,
            accountId: params.accountId,
            payloads,
            threadId: params.threadId,
            replyToId: params.replyToId,
            bestEffort: params.bestEffort,
            gifPlayback: params.gifPlayback,
            forceDocument: params.forceDocument,
            silent: params.silent,
            mirror: params.mirror,
            session: params.session,
            gatewayClientScopes: params.gatewayClientScopes,
        }).catch(() => null); // Best-effort — don't block delivery if queue write fails.
    // Wrap onError to detect partial failures under bestEffort mode.
    // When bestEffort is true, per-payload errors are caught and passed to onError
    // without throwing — so the outer try/catch never fires. We track whether any
    // payload failed so we can call failDelivery instead of ackDelivery.
    let hadPartialFailure = false;
    const wrappedParams = params.onError
        ? {
            ...params,
            onError: (err, payload) => {
                hadPartialFailure = true;
                params.onError(err, payload);
            },
        }
        : params;
    try {
        const results = await deliverOutboundPayloadsCore(wrappedParams);
        if (queueId) {
            if (hadPartialFailure) {
                await (0, delivery_queue_js_1.failDelivery)(queueId, "partial delivery failure (bestEffort)").catch(() => { });
            }
            else {
                await (0, delivery_queue_js_1.ackDelivery)(queueId).catch(() => { }); // Best-effort cleanup.
            }
        }
        return results;
    }
    catch (err) {
        if (queueId) {
            if (isAbortError(err)) {
                await (0, delivery_queue_js_1.ackDelivery)(queueId).catch(() => { });
            }
            else {
                await (0, delivery_queue_js_1.failDelivery)(queueId, (0, errors_js_1.formatErrorMessage)(err)).catch(() => { });
            }
        }
        throw err;
    }
}
/** Core delivery logic (extracted for queue wrapper). */
async function deliverOutboundPayloadsCore(params) {
    const { cfg, channel, to, payloads } = params;
    const outboundPayloadPlan = (0, payloads_js_1.createOutboundPayloadPlan)(payloads);
    const accountId = params.accountId;
    const deps = params.deps;
    const abortSignal = params.abortSignal;
    const mediaAccess = (0, read_capability_js_1.resolveAgentScopedOutboundMediaAccess)({
        cfg,
        agentId: params.session?.agentId ?? params.mirror?.agentId,
        mediaSources: collectPayloadMediaSources(outboundPayloadPlan),
        sessionKey: params.session?.key,
        messageProvider: params.session?.key ? undefined : channel,
        accountId: params.session?.requesterAccountId ?? accountId,
        requesterSenderId: params.session?.requesterSenderId,
        requesterSenderName: params.session?.requesterSenderName,
        requesterSenderUsername: params.session?.requesterSenderUsername,
        requesterSenderE164: params.session?.requesterSenderE164,
    });
    const results = [];
    const handler = await createChannelHandler({
        cfg,
        channel,
        to,
        deps,
        accountId,
        replyToId: params.replyToId,
        threadId: params.threadId,
        identity: params.identity,
        gifPlayback: params.gifPlayback,
        forceDocument: params.forceDocument,
        silent: params.silent,
        mediaAccess,
        gatewayClientScopes: params.gatewayClientScopes,
    });
    const configuredTextLimit = handler.chunker
        ? (0, chunk_js_1.resolveTextChunkLimit)(cfg, channel, accountId, {
            fallbackLimit: handler.textChunkLimit,
        })
        : undefined;
    const textLimit = handler.resolveEffectiveTextChunkLimit
        ? handler.resolveEffectiveTextChunkLimit(configuredTextLimit)
        : configuredTextLimit;
    const chunkMode = handler.chunker ? (0, chunk_js_1.resolveChunkMode)(cfg, channel, accountId) : "length";
    const sendTextChunks = async (text, overrides) => {
        (0, abort_js_1.throwIfAborted)(abortSignal);
        if (!handler.chunker || textLimit === undefined) {
            results.push(await handler.sendText(text, overrides));
            return;
        }
        if (chunkMode === "newline") {
            const mode = handler.chunkerMode ?? "text";
            const blockChunks = mode === "markdown"
                ? (0, chunk_js_1.chunkMarkdownTextWithMode)(text, textLimit, "newline")
                : (0, chunk_js_1.chunkByParagraph)(text, textLimit);
            if (!blockChunks.length && text) {
                blockChunks.push(text);
            }
            for (const blockChunk of blockChunks) {
                const chunks = handler.chunker(blockChunk, textLimit);
                if (!chunks.length && blockChunk) {
                    chunks.push(blockChunk);
                }
                for (const chunk of chunks) {
                    (0, abort_js_1.throwIfAborted)(abortSignal);
                    results.push(await handler.sendText(chunk, overrides));
                }
            }
            return;
        }
        const chunks = handler.chunker(text, textLimit);
        for (const chunk of chunks) {
            (0, abort_js_1.throwIfAborted)(abortSignal);
            results.push(await handler.sendText(chunk, overrides));
        }
    };
    const normalizedPayloads = normalizePayloadsForChannelDelivery(outboundPayloadPlan, handler);
    const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
    const sessionKeyForInternalHooks = params.mirror?.sessionKey ?? params.session?.key;
    const mirrorIsGroup = params.mirror?.isGroup;
    const mirrorGroupId = params.mirror?.groupId;
    const { emitMessageSent, hasMessageSentHooks } = createMessageSentEmitter({
        hookRunner,
        channel,
        to,
        accountId,
        sessionKeyForInternalHooks,
        mirrorIsGroup,
        mirrorGroupId,
    });
    const hasMessageSendingHooks = hookRunner?.hasHooks("message_sending") ?? false;
    if (hasMessageSentHooks && params.session?.agentId && !sessionKeyForInternalHooks) {
        log.warn("deliverOutboundPayloads: session.agentId present without session key; internal message:sent hook will be skipped", {
            channel,
            to,
            agentId: params.session.agentId,
        });
    }
    for (const payload of normalizedPayloads) {
        let payloadSummary = buildPayloadSummary(payload);
        try {
            (0, abort_js_1.throwIfAborted)(abortSignal);
            // Run message_sending plugin hook (may modify content or cancel)
            const hookResult = await applyMessageSendingHook({
                hookRunner,
                enabled: hasMessageSendingHooks,
                payload,
                payloadSummary,
                to,
                channel,
                accountId,
            });
            if (hookResult.cancelled) {
                continue;
            }
            const effectivePayload = hookResult.payload;
            payloadSummary = hookResult.payloadSummary;
            params.onPayload?.(payloadSummary);
            const sendOverrides = {
                replyToId: effectivePayload.replyToId ?? params.replyToId ?? undefined,
                threadId: params.threadId ?? undefined,
                audioAsVoice: effectivePayload.audioAsVoice === true ? true : undefined,
                forceDocument: params.forceDocument,
            };
            if (handler.sendPayload &&
                (0, payload_js_1.hasReplyPayloadContent)({
                    interactive: effectivePayload.interactive,
                    channelData: effectivePayload.channelData,
                })) {
                const delivery = await handler.sendPayload(effectivePayload, sendOverrides);
                results.push(delivery);
                emitMessageSent({
                    success: true,
                    content: payloadSummary.text,
                    messageId: delivery.messageId,
                });
                continue;
            }
            if (payloadSummary.mediaUrls.length === 0) {
                const beforeCount = results.length;
                if (handler.sendFormattedText) {
                    results.push(...(await handler.sendFormattedText(payloadSummary.text, sendOverrides)));
                }
                else {
                    await sendTextChunks(payloadSummary.text, sendOverrides);
                }
                const messageId = results.at(-1)?.messageId;
                emitMessageSent({
                    success: results.length > beforeCount,
                    content: payloadSummary.text,
                    messageId,
                });
                continue;
            }
            if (!handler.supportsMedia) {
                log.warn("Plugin outbound adapter does not implement sendMedia; media URLs will be dropped and text fallback will be used", {
                    channel,
                    to,
                    mediaCount: payloadSummary.mediaUrls.length,
                });
                const fallbackText = payloadSummary.text.trim();
                if (!fallbackText) {
                    throw new Error("Plugin outbound adapter does not implement sendMedia and no text fallback is available for media payload");
                }
                const beforeCount = results.length;
                await sendTextChunks(fallbackText, sendOverrides);
                const messageId = results.at(-1)?.messageId;
                emitMessageSent({
                    success: results.length > beforeCount,
                    content: payloadSummary.text,
                    messageId,
                });
                continue;
            }
            let lastMessageId;
            await (0, reply_payload_1.sendMediaWithLeadingCaption)({
                mediaUrls: payloadSummary.mediaUrls,
                caption: payloadSummary.text,
                send: async ({ mediaUrl, caption }) => {
                    (0, abort_js_1.throwIfAborted)(abortSignal);
                    if (handler.sendFormattedMedia) {
                        const delivery = await handler.sendFormattedMedia(caption ?? "", mediaUrl, sendOverrides);
                        results.push(delivery);
                        lastMessageId = delivery.messageId;
                        return;
                    }
                    const delivery = await handler.sendMedia(caption ?? "", mediaUrl, sendOverrides);
                    results.push(delivery);
                    lastMessageId = delivery.messageId;
                },
            });
            emitMessageSent({
                success: true,
                content: payloadSummary.text,
                messageId: lastMessageId,
            });
        }
        catch (err) {
            emitMessageSent({
                success: false,
                content: payloadSummary.text,
                error: (0, errors_js_1.formatErrorMessage)(err),
            });
            if (!params.bestEffort) {
                throw err;
            }
            params.onError?.(err, payloadSummary);
        }
    }
    if (params.mirror && results.length > 0) {
        const mirrorText = (0, transcript_mirror_js_1.resolveMirroredTranscriptText)({
            text: params.mirror.text,
            mediaUrls: params.mirror.mediaUrls,
        });
        if (mirrorText) {
            const { appendAssistantMessageToSessionTranscript } = await loadTranscriptRuntime();
            await appendAssistantMessageToSessionTranscript({
                agentId: params.mirror.agentId,
                sessionKey: params.mirror.sessionKey,
                text: mirrorText,
                idempotencyKey: params.mirror.idempotencyKey,
            });
        }
    }
    return results;
}
