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
exports.getToolResult = getToolResult;
exports.runMessageAction = runMessageAction;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const common_js_1 = require("../../agents/tools/common.js");
const reply_directives_js_1 = require("../../auto-reply/reply/reply-directives.js");
const index_js_1 = require("../../channels/plugins/index.js");
const message_action_dispatch_js_1 = require("../../channels/plugins/message-action-dispatch.js");
const payload_js_1 = require("../../interactive/payload.js");
const local_roots_js_1 = require("../../media/local-roots.js");
const read_capability_js_1 = require("../../media/read-capability.js");
const poll_params_js_1 = require("../../poll-params.js");
const polls_js_1 = require("../../polls.js");
const bindings_js_1 = require("../../routing/bindings.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const errors_js_1 = require("../errors.js");
const abort_js_1 = require("./abort.js");
const channel_resolution_js_1 = require("./channel-resolution.js");
const channel_selection_js_1 = require("./channel-selection.js");
const message_action_normalization_js_1 = require("./message-action-normalization.js");
const message_action_params_js_1 = require("./message-action-params.js");
const message_action_threading_js_1 = require("./message-action-threading.js");
const outbound_policy_js_1 = require("./outbound-policy.js");
const outbound_send_service_js_1 = require("./outbound-send-service.js");
const outbound_session_js_1 = require("./outbound-session.js");
const target_resolver_js_1 = require("./target-resolver.js");
const tool_payload_js_1 = require("./tool-payload.js");
let messageActionGatewayRuntimePromise = null;
function loadMessageActionGatewayRuntime() {
    messageActionGatewayRuntimePromise ?? (messageActionGatewayRuntimePromise = Promise.resolve().then(() => __importStar(require("./message.gateway.runtime.js"))));
    return messageActionGatewayRuntimePromise;
}
function getToolResult(result) {
    return "toolResult" in result ? result.toolResult : undefined;
}
function resolveGatewayActionOptions(gateway) {
    return {
        url: gateway?.url,
        token: gateway?.token,
        timeoutMs: typeof gateway?.timeoutMs === "number" && Number.isFinite(gateway.timeoutMs)
            ? Math.max(1, Math.floor(gateway.timeoutMs))
            : 10000,
        clientName: gateway?.clientName ?? message_channel_js_1.GATEWAY_CLIENT_NAMES.CLI,
        clientDisplayName: gateway?.clientDisplayName,
        mode: gateway?.mode ?? message_channel_js_1.GATEWAY_CLIENT_MODES.CLI,
    };
}
async function callGatewayMessageAction(params) {
    const { callGatewayLeastPrivilege } = await loadMessageActionGatewayRuntime();
    const gateway = resolveGatewayActionOptions(params.gateway);
    return await callGatewayLeastPrivilege({
        url: gateway.url,
        token: gateway.token,
        method: "message.action",
        params: params.actionParams,
        timeoutMs: gateway.timeoutMs,
        clientName: gateway.clientName,
        clientDisplayName: gateway.clientDisplayName,
        mode: gateway.mode,
    });
}
async function resolveGatewayActionIdempotencyKey(idempotencyKey) {
    if (idempotencyKey) {
        return idempotencyKey;
    }
    const { randomIdempotencyKey } = await loadMessageActionGatewayRuntime();
    return randomIdempotencyKey();
}
function applyCrossContextMessageDecoration({ params, message, decoration, preferComponents, }) {
    const applied = (0, outbound_policy_js_1.applyCrossContextDecoration)({
        message,
        decoration,
        preferComponents,
    });
    params.message = applied.message;
    if (applied.componentsBuilder) {
        params.components = applied.componentsBuilder;
    }
    return applied.message;
}
async function maybeApplyCrossContextMarker(params) {
    if (!(0, outbound_policy_js_1.shouldApplyCrossContextMarker)(params.action) || !params.toolContext) {
        return params.message;
    }
    const decoration = await (0, outbound_policy_js_1.buildCrossContextDecoration)({
        cfg: params.cfg,
        channel: params.channel,
        target: params.target,
        toolContext: params.toolContext,
        accountId: params.accountId ?? undefined,
    });
    if (!decoration) {
        return params.message;
    }
    return applyCrossContextMessageDecoration({
        params: params.args,
        message: params.message,
        decoration,
        preferComponents: params.preferComponents,
    });
}
async function resolveChannel(cfg, params, toolContext) {
    const selection = await (0, channel_selection_js_1.resolveMessageChannelSelection)({
        cfg,
        channel: (0, common_js_1.readStringParam)(params, "channel"),
        fallbackChannel: toolContext?.currentChannelProvider,
    });
    if (selection.source === "tool-context-fallback") {
        params.channel = selection.channel;
    }
    return selection.channel;
}
async function resolveActionTarget(params) {
    let resolvedTarget;
    const toRaw = (0, string_coerce_js_1.normalizeOptionalString)(params.args.to) ?? "";
    if (toRaw) {
        const resolved = await resolveResolvedTargetOrThrow({
            cfg: params.cfg,
            channel: params.channel,
            input: toRaw,
            accountId: params.accountId ?? undefined,
        });
        params.args.to = resolved.to;
        resolvedTarget = resolved;
    }
    const channelIdRaw = (0, string_coerce_js_1.normalizeOptionalString)(params.args.channelId) ?? "";
    if (channelIdRaw) {
        const resolved = await resolveResolvedTargetOrThrow({
            cfg: params.cfg,
            channel: params.channel,
            input: channelIdRaw,
            accountId: params.accountId ?? undefined,
            preferredKind: "group",
            validateResolvedTarget: (target) => target.kind === "user"
                ? `Channel id "${channelIdRaw}" resolved to a user target.`
                : undefined,
        });
        params.args.channelId = sanitizeGroupTargetId(resolved.to);
    }
    return resolvedTarget;
}
function sanitizeGroupTargetId(target) {
    return target.replace(/^(channel|group):/i, "");
}
async function resolveResolvedTargetOrThrow(params) {
    const resolved = await (0, target_resolver_js_1.resolveChannelTarget)({
        cfg: params.cfg,
        channel: params.channel,
        input: params.input,
        accountId: params.accountId,
        preferredKind: params.preferredKind,
    });
    if (!resolved.ok) {
        throw resolved.error;
    }
    const validationError = params.validateResolvedTarget?.(resolved.target);
    if (validationError) {
        throw new Error(validationError);
    }
    return resolved.target;
}
function resolveGateway(input) {
    if (!input.gateway) {
        return undefined;
    }
    return {
        url: input.gateway.url,
        token: input.gateway.token,
        timeoutMs: input.gateway.timeoutMs,
        clientName: input.gateway.clientName,
        clientDisplayName: input.gateway.clientDisplayName,
        mode: input.gateway.mode,
    };
}
async function handleBroadcastAction(input, params) {
    (0, abort_js_1.throwIfAborted)(input.abortSignal);
    const broadcastEnabled = input.cfg.tools?.message?.broadcast?.enabled !== false;
    if (!broadcastEnabled) {
        throw new Error("Broadcast is disabled. Set tools.message.broadcast.enabled to true.");
    }
    const rawTargets = (0, common_js_1.readStringArrayParam)(params, "targets", { required: true });
    if (rawTargets.length === 0) {
        throw new Error("Broadcast requires at least one target in --targets.");
    }
    const channelHint = (0, common_js_1.readStringParam)(params, "channel");
    const targetChannels = channelHint && (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channelHint) !== "all"
        ? [await resolveChannel(input.cfg, { channel: channelHint }, input.toolContext)]
        : await (async () => {
            const configured = await (0, channel_selection_js_1.listConfiguredMessageChannels)(input.cfg);
            if (configured.length === 0) {
                throw new Error("Broadcast requires at least one configured channel.");
            }
            return configured;
        })();
    const results = [];
    const isAbortError = (err) => err instanceof Error && err.name === "AbortError";
    for (const targetChannel of targetChannels) {
        (0, abort_js_1.throwIfAborted)(input.abortSignal);
        for (const target of rawTargets) {
            (0, abort_js_1.throwIfAborted)(input.abortSignal);
            try {
                const resolved = await resolveResolvedTargetOrThrow({
                    cfg: input.cfg,
                    channel: targetChannel,
                    input: target,
                });
                const sendResult = await runMessageAction({
                    ...input,
                    action: "send",
                    params: {
                        ...params,
                        channel: targetChannel,
                        target: resolved.to,
                    },
                });
                results.push({
                    channel: targetChannel,
                    to: resolved.to,
                    ok: true,
                    result: sendResult.kind === "send" ? sendResult.sendResult : undefined,
                });
            }
            catch (err) {
                if (isAbortError(err)) {
                    throw err;
                }
                results.push({
                    channel: targetChannel,
                    to: target,
                    ok: false,
                    error: (0, errors_js_1.formatErrorMessage)(err),
                });
            }
        }
    }
    return {
        kind: "broadcast",
        channel: targetChannels[0] ?? (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channelHint) ?? "unknown",
        action: "broadcast",
        handledBy: input.dryRun ? "dry-run" : "core",
        payload: { results },
        dryRun: Boolean(input.dryRun),
    };
}
async function handleSendAction(ctx) {
    const { cfg, params, channel, accountId, dryRun, gateway, input, agentId, resolvedTarget, abortSignal, } = ctx;
    (0, abort_js_1.throwIfAborted)(abortSignal);
    const action = "send";
    const to = (0, common_js_1.readStringParam)(params, "to", { required: true });
    // Support media, path, and filePath parameters for attachments
    const mediaHint = (0, common_js_1.readStringParam)(params, "media", { trim: false }) ??
        (0, common_js_1.readStringParam)(params, "mediaUrl", { trim: false }) ??
        (0, common_js_1.readStringParam)(params, "path", { trim: false }) ??
        (0, common_js_1.readStringParam)(params, "filePath", { trim: false }) ??
        (0, common_js_1.readStringParam)(params, "fileUrl", { trim: false });
    const hasButtons = Array.isArray(params.buttons) && params.buttons.length > 0;
    const hasCard = params.card != null && typeof params.card === "object";
    const hasComponents = params.components != null && typeof params.components === "object";
    const hasInteractive = (0, payload_js_1.hasInteractiveReplyBlocks)(params.interactive);
    const hasBlocks = (Array.isArray(params.blocks) && params.blocks.length > 0) ||
        (typeof params.blocks === "string" && params.blocks.trim().length > 0);
    const caption = (0, common_js_1.readStringParam)(params, "caption", { allowEmpty: true }) ?? "";
    let message = (0, common_js_1.readStringParam)(params, "message", {
        required: !mediaHint && !hasButtons && !hasCard && !hasComponents && !hasInteractive && !hasBlocks,
        allowEmpty: true,
    }) ?? "";
    if (message.includes("\\n")) {
        message = message.replaceAll("\\n", "\n");
    }
    if (!message.trim() && caption.trim()) {
        message = caption;
    }
    const parsed = (0, reply_directives_js_1.parseReplyDirectives)(message);
    const mergedMediaUrls = [];
    const seenMedia = new Set();
    const pushMedia = (value) => {
        const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
        if (!trimmed) {
            return;
        }
        if (seenMedia.has(trimmed)) {
            return;
        }
        seenMedia.add(trimmed);
        mergedMediaUrls.push(trimmed);
    };
    pushMedia(mediaHint);
    for (const url of parsed.mediaUrls ?? []) {
        pushMedia(url);
    }
    pushMedia(parsed.mediaUrl);
    const normalizedMediaUrls = await (0, message_action_params_js_1.normalizeSandboxMediaList)({
        values: mergedMediaUrls,
        sandboxRoot: input.sandboxRoot,
    });
    mergedMediaUrls.length = 0;
    mergedMediaUrls.push(...normalizedMediaUrls);
    message = parsed.text;
    params.message = message;
    if (!params.replyTo && parsed.replyToId) {
        params.replyTo = parsed.replyToId;
    }
    if (!params.media) {
        // Use path/filePath if media not set, then fall back to parsed directives
        params.media = mergedMediaUrls[0] || undefined;
    }
    message = await maybeApplyCrossContextMarker({
        cfg,
        channel,
        action,
        target: to,
        toolContext: input.toolContext,
        accountId,
        args: params,
        message,
        preferComponents: true,
    });
    const mediaUrl = (0, common_js_1.readStringParam)(params, "media", { trim: false });
    if (!(0, payload_js_1.hasReplyPayloadContent)({
        text: message,
        mediaUrl,
        mediaUrls: mergedMediaUrls,
        interactive: params.interactive,
    }, {
        extraContent: hasButtons || hasCard || hasComponents || hasBlocks,
    })) {
        throw new Error("send requires text or media");
    }
    params.message = message;
    const gifPlayback = (0, message_action_params_js_1.readBooleanParam)(params, "gifPlayback") ?? false;
    const forceDocument = (0, message_action_params_js_1.readBooleanParam)(params, "forceDocument") ?? (0, message_action_params_js_1.readBooleanParam)(params, "asDocument") ?? false;
    const bestEffort = (0, message_action_params_js_1.readBooleanParam)(params, "bestEffort");
    const silent = (0, message_action_params_js_1.readBooleanParam)(params, "silent");
    const replyToId = (0, common_js_1.readStringParam)(params, "replyTo");
    const { resolvedThreadId, outboundRoute } = await (0, message_action_threading_js_1.prepareOutboundMirrorRoute)({
        cfg,
        channel,
        to,
        actionParams: params,
        accountId,
        toolContext: input.toolContext,
        agentId,
        currentSessionKey: input.sessionKey,
        dryRun,
        resolvedTarget,
        resolveAutoThreadId: (0, index_js_1.getChannelPlugin)(channel)?.threading?.resolveAutoThreadId,
        resolveOutboundSessionRoute: outbound_session_js_1.resolveOutboundSessionRoute,
        ensureOutboundSessionEntry: outbound_session_js_1.ensureOutboundSessionEntry,
    });
    const mirrorMediaUrls = mergedMediaUrls.length > 0 ? mergedMediaUrls : mediaUrl ? [mediaUrl] : undefined;
    (0, abort_js_1.throwIfAborted)(abortSignal);
    const send = await (0, outbound_send_service_js_1.executeSendAction)({
        ctx: {
            cfg,
            channel,
            params,
            agentId,
            sessionKey: input.sessionKey,
            requesterAccountId: input.requesterAccountId ?? undefined,
            requesterSenderId: input.requesterSenderId ?? undefined,
            requesterSenderName: input.requesterSenderName ?? undefined,
            requesterSenderUsername: input.requesterSenderUsername ?? undefined,
            requesterSenderE164: input.requesterSenderE164 ?? undefined,
            mediaAccess: ctx.mediaAccess,
            accountId: accountId ?? undefined,
            senderIsOwner: input.senderIsOwner,
            sessionId: input.sessionId,
            gateway,
            toolContext: input.toolContext,
            deps: input.deps,
            dryRun,
            mirror: outboundRoute && !dryRun
                ? {
                    sessionKey: outboundRoute.sessionKey,
                    agentId,
                    text: message,
                    mediaUrls: mirrorMediaUrls,
                }
                : undefined,
            abortSignal,
            silent: silent ?? undefined,
        },
        to,
        message,
        mediaUrl: mediaUrl || undefined,
        mediaUrls: mergedMediaUrls.length ? mergedMediaUrls : undefined,
        gifPlayback,
        forceDocument,
        bestEffort: bestEffort ?? undefined,
        replyToId: replyToId ?? undefined,
        threadId: resolvedThreadId ?? undefined,
    });
    return {
        kind: "send",
        channel,
        action,
        to,
        handledBy: send.handledBy,
        payload: send.payload,
        toolResult: send.toolResult,
        sendResult: send.sendResult,
        dryRun,
    };
}
async function handlePollAction(ctx) {
    const { cfg, params, channel, accountId, dryRun, gateway, input, agentId, abortSignal } = ctx;
    (0, abort_js_1.throwIfAborted)(abortSignal);
    const action = "poll";
    const to = (0, common_js_1.readStringParam)(params, "to", { required: true });
    const silent = (0, message_action_params_js_1.readBooleanParam)(params, "silent");
    const resolvedThreadId = (0, message_action_threading_js_1.resolveAndApplyOutboundThreadId)(params, {
        cfg,
        to,
        accountId,
        toolContext: input.toolContext,
        resolveAutoThreadId: (0, index_js_1.getChannelPlugin)(channel)?.threading?.resolveAutoThreadId,
    });
    const base = typeof params.message === "string" ? params.message : "";
    await maybeApplyCrossContextMarker({
        cfg,
        channel,
        action,
        target: to,
        toolContext: input.toolContext,
        accountId,
        args: params,
        message: base,
        preferComponents: false,
    });
    const poll = await (0, outbound_send_service_js_1.executePollAction)({
        ctx: {
            cfg,
            channel,
            params,
            accountId: accountId ?? undefined,
            agentId,
            requesterSenderId: input.requesterSenderId ?? undefined,
            senderIsOwner: input.senderIsOwner,
            sessionKey: input.sessionKey,
            sessionId: input.sessionId,
            gateway,
            toolContext: input.toolContext,
            dryRun,
            silent: silent ?? undefined,
        },
        resolveCorePoll: () => {
            const question = (0, common_js_1.readStringParam)(params, "pollQuestion", {
                required: true,
            });
            const options = (0, common_js_1.readStringArrayParam)(params, "pollOption", { required: true });
            if (options.length < 2) {
                throw new Error("pollOption requires at least two values");
            }
            const allowMultiselect = (0, message_action_params_js_1.readBooleanParam)(params, "pollMulti") ?? false;
            const durationHours = (0, common_js_1.readNumberParam)(params, "pollDurationHours", {
                integer: true,
                strict: true,
            });
            return {
                to,
                question,
                options,
                maxSelections: (0, polls_js_1.resolvePollMaxSelections)(options.length, allowMultiselect),
                durationHours: durationHours ?? undefined,
                threadId: resolvedThreadId ?? undefined,
            };
        },
    });
    return {
        kind: "poll",
        channel,
        action,
        to,
        handledBy: poll.handledBy,
        payload: poll.payload,
        toolResult: poll.toolResult,
        pollResult: poll.pollResult,
        dryRun,
    };
}
async function handlePluginAction(ctx) {
    const { cfg, params, channel, mediaAccess, accountId, dryRun, gateway, input, abortSignal, agentId, } = ctx;
    (0, abort_js_1.throwIfAborted)(abortSignal);
    const action = input.action;
    if (dryRun) {
        return {
            kind: "action",
            channel,
            action,
            handledBy: "dry-run",
            payload: { ok: true, dryRun: true, channel, action },
            dryRun: true,
        };
    }
    const plugin = (0, channel_resolution_js_1.resolveOutboundChannelPlugin)({ channel, cfg });
    if (!plugin?.actions?.handleAction) {
        throw new Error(`Channel ${channel} is unavailable for message actions (plugin not loaded).`);
    }
    const executionMode = plugin.actions.resolveExecutionMode?.({ action }) ?? "local";
    if (executionMode === "gateway" && gateway) {
        // Gateway-owned actions must execute where the live channel runtime exists.
        const payload = await callGatewayMessageAction({
            gateway,
            actionParams: {
                channel,
                action,
                params,
                accountId: accountId ?? undefined,
                requesterSenderId: input.requesterSenderId ?? undefined,
                senderIsOwner: input.senderIsOwner,
                sessionKey: input.sessionKey,
                sessionId: input.sessionId,
                agentId,
                toolContext: input.toolContext,
                idempotencyKey: await resolveGatewayActionIdempotencyKey((0, string_coerce_js_1.normalizeOptionalString)(params.idempotencyKey)),
            },
        });
        return {
            kind: "action",
            channel,
            action,
            handledBy: "plugin",
            payload,
            dryRun,
        };
    }
    const handled = await (0, message_action_dispatch_js_1.dispatchChannelMessageAction)({
        channel,
        action,
        cfg,
        params,
        mediaAccess,
        mediaLocalRoots: mediaAccess.localRoots,
        mediaReadFile: mediaAccess.readFile,
        accountId: accountId ?? undefined,
        requesterSenderId: input.requesterSenderId ?? undefined,
        senderIsOwner: input.senderIsOwner,
        sessionKey: input.sessionKey,
        sessionId: input.sessionId,
        agentId,
        gateway,
        toolContext: input.toolContext,
        dryRun,
    });
    if (!handled) {
        throw new Error(`Message action ${action} not supported for channel ${channel}.`);
    }
    return {
        kind: "action",
        channel,
        action,
        handledBy: "plugin",
        payload: (0, tool_payload_js_1.extractToolPayload)(handled),
        toolResult: handled,
        dryRun,
    };
}
async function runMessageAction(input) {
    const cfg = input.cfg;
    let params = { ...input.params };
    const resolvedAgentId = input.agentId ??
        (input.sessionKey
            ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: input.sessionKey, config: cfg })
            : undefined);
    (0, message_action_params_js_1.parseButtonsParam)(params);
    (0, message_action_params_js_1.parseCardParam)(params);
    (0, message_action_params_js_1.parseComponentsParam)(params);
    (0, message_action_params_js_1.parseInteractiveParam)(params);
    const action = input.action;
    if (action === "broadcast") {
        return handleBroadcastAction(input, params);
    }
    params = (0, message_action_normalization_js_1.normalizeMessageActionInput)({
        action,
        args: params,
        toolContext: input.toolContext,
    });
    const channel = await resolveChannel(cfg, params, input.toolContext);
    let accountId = (0, common_js_1.readStringParam)(params, "accountId") ?? input.defaultAccountId;
    if (!accountId && resolvedAgentId) {
        const byAgent = (0, bindings_js_1.buildChannelAccountBindings)(cfg).get(channel);
        const boundAccountIds = byAgent?.get((0, session_key_js_1.normalizeAgentId)(resolvedAgentId));
        if (boundAccountIds && boundAccountIds.length > 0) {
            accountId = boundAccountIds[0];
        }
    }
    if (accountId) {
        params.accountId = accountId;
    }
    const dryRun = Boolean(input.dryRun ?? (0, message_action_params_js_1.readBooleanParam)(params, "dryRun"));
    const normalizationPolicy = (0, message_action_params_js_1.resolveAttachmentMediaPolicy)({
        sandboxRoot: input.sandboxRoot,
        mediaLocalRoots: (0, local_roots_js_1.getAgentScopedMediaLocalRoots)(cfg, resolvedAgentId),
    });
    const extraActionMediaSourceParamKeys = (0, message_action_params_js_1.resolveExtraActionMediaSourceParamKeys)({
        cfg,
        action,
        channel,
        accountId,
        sessionKey: input.sessionKey,
        sessionId: input.sessionId,
        agentId: resolvedAgentId,
        requesterSenderId: input.requesterSenderId,
        senderIsOwner: input.senderIsOwner,
    });
    await (0, message_action_params_js_1.normalizeSandboxMediaParams)({
        args: params,
        mediaPolicy: normalizationPolicy,
        extraParamKeys: extraActionMediaSourceParamKeys,
    });
    const mediaAccess = (0, read_capability_js_1.resolveAgentScopedOutboundMediaAccess)({
        cfg,
        agentId: resolvedAgentId,
        mediaSources: (0, message_action_params_js_1.collectActionMediaSourceHints)(params, extraActionMediaSourceParamKeys),
        sessionKey: input.sessionKey,
        messageProvider: input.sessionKey ? undefined : channel,
        accountId: input.sessionKey ? (input.requesterAccountId ?? accountId) : accountId,
        requesterSenderId: input.requesterSenderId,
        requesterSenderName: input.requesterSenderName,
        requesterSenderUsername: input.requesterSenderUsername,
        requesterSenderE164: input.requesterSenderE164,
    });
    const mediaPolicy = (0, message_action_params_js_1.resolveAttachmentMediaPolicy)({
        sandboxRoot: input.sandboxRoot,
        mediaAccess,
    });
    await (0, message_action_params_js_1.hydrateAttachmentParamsForAction)({
        cfg,
        channel,
        accountId,
        args: params,
        action,
        dryRun,
        mediaPolicy,
    });
    const resolvedTarget = await resolveActionTarget({
        cfg,
        channel,
        action,
        args: params,
        accountId,
    });
    (0, outbound_policy_js_1.enforceCrossContextPolicy)({
        channel,
        action,
        args: params,
        toolContext: input.toolContext,
        cfg,
    });
    if (action === "send" && (0, poll_params_js_1.hasPollCreationParams)(params)) {
        throw new Error('Poll fields require action "poll"; use action "poll" instead of "send".');
    }
    const gateway = resolveGateway(input);
    if (action === "send") {
        return handleSendAction({
            cfg,
            params,
            channel,
            mediaAccess,
            accountId,
            dryRun,
            gateway,
            input,
            agentId: resolvedAgentId,
            resolvedTarget,
            abortSignal: input.abortSignal,
        });
    }
    if (action === "poll") {
        return handlePollAction({
            cfg,
            params,
            channel,
            mediaAccess,
            accountId,
            dryRun,
            gateway,
            input,
            abortSignal: input.abortSignal,
        });
    }
    return handlePluginAction({
        cfg,
        params,
        channel,
        mediaAccess,
        accountId,
        dryRun,
        gateway,
        input,
        agentId: resolvedAgentId,
        abortSignal: input.abortSignal,
    });
}
