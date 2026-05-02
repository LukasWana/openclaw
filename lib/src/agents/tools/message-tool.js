"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createMessageTool = createMessageTool;
const typebox_1 = require("@sinclair/typebox");
const index_js_1 = require("../../channels/plugins/index.js");
const message_action_discovery_js_1 = require("../../channels/plugins/message-action-discovery.js");
const message_action_names_js_1 = require("../../channels/plugins/message-action-names.js");
const command_secret_gateway_js_1 = require("../../cli/command-secret-gateway.js");
const command_secret_targets_js_1 = require("../../cli/command-secret-targets.js");
const message_secret_scope_js_1 = require("../../cli/message-secret-scope.js");
const config_js_1 = require("../../config/config.js");
const client_info_js_1 = require("../../gateway/protocol/client-info.js");
const message_action_runner_js_1 = require("../../infra/outbound/message-action-runner.js");
const poll_params_js_1 = require("../../poll-params.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const reasoning_tags_js_1 = require("../../shared/text/reasoning-tags.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const agent_scope_js_1 = require("../agent-scope.js");
const channel_tools_js_1 = require("../channel-tools.js");
const typebox_js_1 = require("../schema/typebox.js");
const common_js_1 = require("./common.js");
const gateway_js_1 = require("./gateway.js");
const AllMessageActions = message_action_names_js_1.CHANNEL_MESSAGE_ACTION_NAMES;
const MESSAGE_TOOL_THREAD_READ_HINT = ' Use action="read" with threadId to fetch prior messages in a thread when you need conversation context you do not have yet.';
const EXPLICIT_TARGET_ACTIONS = new Set([
    "send",
    "sendWithEffect",
    "sendAttachment",
    "upload-file",
    "reply",
    "thread-reply",
    "broadcast",
]);
function actionNeedsExplicitTarget(action) {
    return EXPLICIT_TARGET_ACTIONS.has(action);
}
function buildRoutingSchema() {
    return {
        channel: typebox_1.Type.Optional(typebox_1.Type.String()),
        target: typebox_1.Type.Optional((0, typebox_js_1.channelTargetSchema)({ description: "Target channel/user id or name." })),
        targets: typebox_1.Type.Optional((0, typebox_js_1.channelTargetsSchema)()),
        accountId: typebox_1.Type.Optional(typebox_1.Type.String()),
        dryRun: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    };
}
const interactiveOptionSchema = typebox_1.Type.Object({
    label: typebox_1.Type.String(),
    value: typebox_1.Type.String(),
});
const interactiveButtonSchema = typebox_1.Type.Object({
    label: typebox_1.Type.String(),
    value: typebox_1.Type.String(),
    style: typebox_1.Type.Optional((0, typebox_js_1.stringEnum)(["primary", "secondary", "success", "danger"])),
});
const interactiveBlockSchema = typebox_1.Type.Object({
    type: (0, typebox_js_1.stringEnum)(["text", "buttons", "select"]),
    text: typebox_1.Type.Optional(typebox_1.Type.String()),
    buttons: typebox_1.Type.Optional(typebox_1.Type.Array(interactiveButtonSchema)),
    placeholder: typebox_1.Type.Optional(typebox_1.Type.String()),
    options: typebox_1.Type.Optional(typebox_1.Type.Array(interactiveOptionSchema)),
});
const interactiveMessageSchema = typebox_1.Type.Object({
    blocks: typebox_1.Type.Array(interactiveBlockSchema),
}, {
    description: "Shared interactive message payload for buttons and selects. Channels render this into their native components when supported.",
});
function buildSendSchema(options) {
    const props = {
        message: typebox_1.Type.Optional(typebox_1.Type.String()),
        effectId: typebox_1.Type.Optional(typebox_1.Type.String({
            description: "Message effect name/id for sendWithEffect (e.g., invisible ink).",
        })),
        effect: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Alias for effectId (e.g., invisible-ink, balloons)." })),
        media: typebox_1.Type.Optional(typebox_1.Type.String({
            description: "Media URL or local path. data: URLs are not supported here, use buffer.",
        })),
        filename: typebox_1.Type.Optional(typebox_1.Type.String()),
        buffer: typebox_1.Type.Optional(typebox_1.Type.String({
            description: "Base64 payload for attachments (optionally a data: URL).",
        })),
        contentType: typebox_1.Type.Optional(typebox_1.Type.String()),
        mimeType: typebox_1.Type.Optional(typebox_1.Type.String()),
        caption: typebox_1.Type.Optional(typebox_1.Type.String()),
        path: typebox_1.Type.Optional(typebox_1.Type.String()),
        filePath: typebox_1.Type.Optional(typebox_1.Type.String()),
        replyTo: typebox_1.Type.Optional(typebox_1.Type.String()),
        threadId: typebox_1.Type.Optional(typebox_1.Type.String()),
        asVoice: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        silent: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        quoteText: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Quote text for Telegram reply_parameters" })),
        bestEffort: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        gifPlayback: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        forceDocument: typebox_1.Type.Optional(typebox_1.Type.Boolean({
            description: "Send image/GIF as document to avoid Telegram compression (Telegram only).",
        })),
        asDocument: typebox_1.Type.Optional(typebox_1.Type.Boolean({
            description: "Send image/GIF as document to avoid Telegram compression. Alias for forceDocument (Telegram only).",
        })),
        interactive: typebox_1.Type.Optional(interactiveMessageSchema),
    };
    if (!options.includeInteractive) {
        delete props.interactive;
    }
    return props;
}
function buildReactionSchema() {
    return {
        messageId: typebox_1.Type.Optional(typebox_1.Type.String({
            description: "Target message id for reaction. If omitted, defaults to the current inbound message id when available.",
        })),
        message_id: typebox_1.Type.Optional(typebox_1.Type.String({
            // Intentional duplicate alias for tool-schema discoverability in LLMs.
            description: "snake_case alias of messageId. If omitted, defaults to the current inbound message id when available.",
        })),
        emoji: typebox_1.Type.Optional(typebox_1.Type.String()),
        remove: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        targetAuthor: typebox_1.Type.Optional(typebox_1.Type.String()),
        targetAuthorUuid: typebox_1.Type.Optional(typebox_1.Type.String()),
        groupId: typebox_1.Type.Optional(typebox_1.Type.String()),
    };
}
function buildFetchSchema() {
    return {
        limit: typebox_1.Type.Optional(typebox_1.Type.Number()),
        pageSize: typebox_1.Type.Optional(typebox_1.Type.Number()),
        pageToken: typebox_1.Type.Optional(typebox_1.Type.String()),
        before: typebox_1.Type.Optional(typebox_1.Type.String()),
        after: typebox_1.Type.Optional(typebox_1.Type.String()),
        around: typebox_1.Type.Optional(typebox_1.Type.String()),
        fromMe: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        includeArchived: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
    };
}
function buildPollSchema() {
    const props = {
        pollId: typebox_1.Type.Optional(typebox_1.Type.String()),
        pollOptionId: typebox_1.Type.Optional(typebox_1.Type.String({
            description: "Poll answer id to vote for. Use when the channel exposes stable answer ids.",
        })),
        pollOptionIds: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String({
            description: "Poll answer ids to vote for in a multiselect poll. Use when the channel exposes stable answer ids.",
        }))),
        pollOptionIndex: typebox_1.Type.Optional(typebox_1.Type.Number({
            description: "1-based poll option number to vote for, matching the rendered numbered poll choices.",
        })),
        pollOptionIndexes: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.Number({
            description: "1-based poll option numbers to vote for in a multiselect poll, matching the rendered numbered poll choices.",
        }))),
    };
    for (const name of poll_params_js_1.SHARED_POLL_CREATION_PARAM_NAMES) {
        const def = poll_params_js_1.POLL_CREATION_PARAM_DEFS[name];
        switch (def.kind) {
            case "string":
                props[name] = typebox_1.Type.Optional(typebox_1.Type.String());
                break;
            case "stringArray":
                props[name] = typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String()));
                break;
            case "number":
                props[name] = typebox_1.Type.Optional(typebox_1.Type.Number());
                break;
            case "boolean":
                props[name] = typebox_1.Type.Optional(typebox_1.Type.Boolean());
                break;
        }
    }
    return props;
}
function buildChannelTargetSchema() {
    return {
        channelId: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Channel id filter (search/thread list/event create)." })),
        chatId: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Chat id for chat-scoped metadata actions." })),
        channelIds: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String({ description: "Channel id filter (repeatable)." }))),
        memberId: typebox_1.Type.Optional(typebox_1.Type.String()),
        memberIdType: typebox_1.Type.Optional(typebox_1.Type.String()),
        guildId: typebox_1.Type.Optional(typebox_1.Type.String()),
        userId: typebox_1.Type.Optional(typebox_1.Type.String()),
        openId: typebox_1.Type.Optional(typebox_1.Type.String()),
        unionId: typebox_1.Type.Optional(typebox_1.Type.String()),
        authorId: typebox_1.Type.Optional(typebox_1.Type.String()),
        authorIds: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String())),
        roleId: typebox_1.Type.Optional(typebox_1.Type.String()),
        roleIds: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String())),
        participant: typebox_1.Type.Optional(typebox_1.Type.String()),
        includeMembers: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        members: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        scope: typebox_1.Type.Optional(typebox_1.Type.String()),
        kind: typebox_1.Type.Optional(typebox_1.Type.String()),
    };
}
function buildStickerSchema() {
    return {
        emojiName: typebox_1.Type.Optional(typebox_1.Type.String()),
        stickerId: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String())),
        stickerName: typebox_1.Type.Optional(typebox_1.Type.String()),
        stickerDesc: typebox_1.Type.Optional(typebox_1.Type.String()),
        stickerTags: typebox_1.Type.Optional(typebox_1.Type.String()),
    };
}
function buildThreadSchema() {
    return {
        threadName: typebox_1.Type.Optional(typebox_1.Type.String()),
        autoArchiveMin: typebox_1.Type.Optional(typebox_1.Type.Number()),
        appliedTags: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String())),
    };
}
function buildEventSchema() {
    return {
        query: typebox_1.Type.Optional(typebox_1.Type.String()),
        eventName: typebox_1.Type.Optional(typebox_1.Type.String()),
        eventType: typebox_1.Type.Optional(typebox_1.Type.String()),
        startTime: typebox_1.Type.Optional(typebox_1.Type.String()),
        endTime: typebox_1.Type.Optional(typebox_1.Type.String()),
        desc: typebox_1.Type.Optional(typebox_1.Type.String()),
        location: typebox_1.Type.Optional(typebox_1.Type.String()),
        image: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Cover image URL or local file path for the event." })),
        durationMin: typebox_1.Type.Optional(typebox_1.Type.Number()),
        until: typebox_1.Type.Optional(typebox_1.Type.String()),
    };
}
function buildModerationSchema() {
    return {
        reason: typebox_1.Type.Optional(typebox_1.Type.String()),
        deleteDays: typebox_1.Type.Optional(typebox_1.Type.Number()),
    };
}
function buildGatewaySchema() {
    return {
        gatewayUrl: typebox_1.Type.Optional(typebox_1.Type.String()),
        gatewayToken: typebox_1.Type.Optional(typebox_1.Type.String()),
        timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Number()),
    };
}
function buildPresenceSchema() {
    return {
        activityType: typebox_1.Type.Optional(typebox_1.Type.String({
            description: "Activity type: playing, streaming, listening, watching, competing, custom.",
        })),
        activityName: typebox_1.Type.Optional(typebox_1.Type.String({
            description: "Activity name shown in sidebar (e.g. 'with fire'). Ignored for custom type.",
        })),
        activityUrl: typebox_1.Type.Optional(typebox_1.Type.String({
            description: "Streaming URL (Twitch or YouTube). Only used with streaming type; may not render for bots.",
        })),
        activityState: typebox_1.Type.Optional(typebox_1.Type.String({
            description: "State text. For custom type this is the status text; for others it shows in the flyout.",
        })),
        status: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Bot status: online, dnd, idle, invisible." })),
    };
}
function buildChannelManagementSchema() {
    return {
        name: typebox_1.Type.Optional(typebox_1.Type.String()),
        type: typebox_1.Type.Optional(typebox_1.Type.Number()),
        parentId: typebox_1.Type.Optional(typebox_1.Type.String()),
        topic: typebox_1.Type.Optional(typebox_1.Type.String()),
        position: typebox_1.Type.Optional(typebox_1.Type.Number()),
        nsfw: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
        rateLimitPerUser: typebox_1.Type.Optional(typebox_1.Type.Number()),
        categoryId: typebox_1.Type.Optional(typebox_1.Type.String()),
        clearParent: typebox_1.Type.Optional(typebox_1.Type.Boolean({
            description: "Clear the parent/category when supported by the provider.",
        })),
    };
}
function buildMessageToolSchemaProps(options) {
    return {
        ...buildRoutingSchema(),
        ...buildSendSchema(options),
        ...buildReactionSchema(),
        ...buildFetchSchema(),
        ...buildPollSchema(),
        ...buildChannelTargetSchema(),
        ...buildStickerSchema(),
        ...buildThreadSchema(),
        ...buildEventSchema(),
        ...buildModerationSchema(),
        ...buildGatewaySchema(),
        ...buildChannelManagementSchema(),
        ...buildPresenceSchema(),
        ...options.extraProperties,
    };
}
function buildMessageToolSchemaFromActions(actions, options) {
    const props = buildMessageToolSchemaProps(options);
    return typebox_1.Type.Object({
        action: (0, typebox_js_1.stringEnum)(actions),
        ...props,
    });
}
const MessageToolSchema = buildMessageToolSchemaFromActions(AllMessageActions, {
    includeInteractive: true,
});
function buildMessageActionDiscoveryInput(params, channel) {
    return {
        cfg: params.cfg,
        ...(channel ? { channel } : {}),
        currentChannelId: params.currentChannelId,
        currentThreadTs: params.currentThreadTs,
        currentMessageId: params.currentMessageId,
        accountId: params.currentAccountId,
        sessionKey: params.sessionKey,
        sessionId: params.sessionId,
        agentId: params.agentId,
        requesterSenderId: params.requesterSenderId,
        senderIsOwner: params.senderIsOwner,
    };
}
function resolveMessageToolSchemaActions(params) {
    const currentChannel = (0, message_channel_js_1.normalizeMessageChannel)(params.currentChannelProvider);
    if (currentChannel) {
        const scopedActions = (0, channel_tools_js_1.listChannelSupportedActions)(buildMessageActionDiscoveryInput(params, currentChannel));
        const allActions = new Set(["send", ...scopedActions]);
        // Include actions from other configured channels so isolated/cron agents
        // can invoke cross-channel actions without validation errors.
        for (const plugin of (0, index_js_1.listChannelPlugins)()) {
            if (plugin.id === currentChannel) {
                continue;
            }
            for (const action of (0, channel_tools_js_1.listChannelSupportedActions)(buildMessageActionDiscoveryInput(params, plugin.id))) {
                allActions.add(action);
            }
        }
        return Array.from(allActions);
    }
    return listAllMessageToolActions(params);
}
function listAllMessageToolActions(params) {
    const pluginActions = (0, channel_tools_js_1.listAllChannelSupportedActions)(buildMessageActionDiscoveryInput(params));
    return Array.from(new Set(["send", "broadcast", ...pluginActions]));
}
function resolveIncludeCapability(params, capability) {
    const currentChannel = (0, message_channel_js_1.normalizeMessageChannel)(params.currentChannelProvider);
    if (currentChannel) {
        return (0, message_action_discovery_js_1.channelSupportsMessageCapabilityForChannel)(buildMessageActionDiscoveryInput(params, currentChannel), capability);
    }
    return (0, message_action_discovery_js_1.channelSupportsMessageCapability)(params.cfg, capability);
}
function resolveIncludeInteractive(params) {
    return resolveIncludeCapability(params, "interactive");
}
function buildMessageToolSchema(params) {
    const actions = resolveMessageToolSchemaActions(params);
    const includeInteractive = resolveIncludeInteractive(params);
    const extraProperties = (0, message_action_discovery_js_1.resolveChannelMessageToolSchemaProperties)(buildMessageActionDiscoveryInput(params, (0, message_channel_js_1.normalizeMessageChannel)(params.currentChannelProvider) ?? undefined));
    return buildMessageToolSchemaFromActions(actions.length > 0 ? actions : ["send"], {
        includeInteractive,
        extraProperties,
    });
}
function resolveAgentAccountId(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    return (0, session_key_js_1.normalizeAccountId)(trimmed);
}
function buildMessageToolDescription(options) {
    const baseDescription = "Send, delete, and manage messages via channel plugins.";
    const resolvedOptions = options ?? {};
    const currentChannel = (0, message_channel_js_1.normalizeMessageChannel)(resolvedOptions.currentChannel);
    const messageToolDiscoveryParams = resolvedOptions.config
        ? {
            cfg: resolvedOptions.config,
            currentChannelProvider: resolvedOptions.currentChannel,
            currentChannelId: resolvedOptions.currentChannelId,
            currentThreadTs: resolvedOptions.currentThreadTs,
            currentMessageId: resolvedOptions.currentMessageId,
            currentAccountId: resolvedOptions.currentAccountId,
            sessionKey: resolvedOptions.sessionKey,
            sessionId: resolvedOptions.sessionId,
            agentId: resolvedOptions.agentId,
            requesterSenderId: resolvedOptions.requesterSenderId,
            senderIsOwner: resolvedOptions.senderIsOwner,
        }
        : undefined;
    // If we have a current channel, show its actions and list other configured channels
    if (currentChannel && messageToolDiscoveryParams) {
        const channelActions = (0, channel_tools_js_1.listChannelSupportedActions)(buildMessageActionDiscoveryInput(messageToolDiscoveryParams, currentChannel));
        if (channelActions.length > 0) {
            // Always include "send" as a base action
            const allActions = new Set(["send", ...channelActions]);
            const actionList = Array.from(allActions).toSorted().join(", ");
            let desc = `${baseDescription} Current channel (${currentChannel}) supports: ${actionList}.`;
            // Include other configured channels so cron/isolated agents can discover them
            const otherChannels = [];
            for (const plugin of (0, index_js_1.listChannelPlugins)()) {
                if (plugin.id === currentChannel) {
                    continue;
                }
                const actions = (0, channel_tools_js_1.listChannelSupportedActions)(buildMessageActionDiscoveryInput(messageToolDiscoveryParams, plugin.id));
                if (actions.length > 0) {
                    const all = new Set(["send", ...actions]);
                    otherChannels.push(`${plugin.id} (${Array.from(all).toSorted().join(", ")})`);
                }
            }
            if (otherChannels.length > 0) {
                desc += ` Other configured channels: ${otherChannels.join(", ")}.`;
            }
            return appendMessageToolReadHint(desc, Array.from(allActions));
        }
    }
    // Fallback to generic description with all configured actions
    if (messageToolDiscoveryParams) {
        const actions = listAllMessageToolActions(messageToolDiscoveryParams);
        if (actions.length > 0) {
            return appendMessageToolReadHint(`${baseDescription} Supports actions: ${actions.join(", ")}.`, actions);
        }
    }
    return `${baseDescription} Supports actions: send, delete, react, poll, pin, threads, and more.`;
}
function appendMessageToolReadHint(description, actions) {
    for (const action of actions) {
        if (action === "read") {
            return `${description}${MESSAGE_TOOL_THREAD_READ_HINT}`;
        }
    }
    return description;
}
function createMessageTool(options) {
    const loadConfigForTool = options?.loadConfig ?? config_js_1.loadConfig;
    const getScopedSecretTargetsForTool = options?.getScopedChannelsCommandSecretTargets ?? command_secret_targets_js_1.getScopedChannelsCommandSecretTargets;
    const resolveSecretRefsForTool = options?.resolveCommandSecretRefsViaGateway ?? command_secret_gateway_js_1.resolveCommandSecretRefsViaGateway;
    const runMessageActionForTool = options?.runMessageAction ?? message_action_runner_js_1.runMessageAction;
    const agentAccountId = resolveAgentAccountId(options?.agentAccountId);
    const resolvedAgentId = options?.agentSessionKey
        ? (0, agent_scope_js_1.resolveSessionAgentId)({
            sessionKey: options.agentSessionKey,
            config: options?.config,
        })
        : undefined;
    const schema = options?.config
        ? buildMessageToolSchema({
            cfg: options.config,
            currentChannelProvider: options.currentChannelProvider,
            currentChannelId: options.currentChannelId,
            currentThreadTs: options.currentThreadTs,
            currentMessageId: options.currentMessageId,
            currentAccountId: agentAccountId,
            sessionKey: options.agentSessionKey,
            sessionId: options.sessionId,
            agentId: resolvedAgentId,
            requesterSenderId: options.requesterSenderId,
            senderIsOwner: options.senderIsOwner,
        })
        : MessageToolSchema;
    const description = buildMessageToolDescription({
        config: options?.config,
        currentChannel: options?.currentChannelProvider,
        currentChannelId: options?.currentChannelId,
        currentThreadTs: options?.currentThreadTs,
        currentMessageId: options?.currentMessageId,
        currentAccountId: agentAccountId,
        sessionKey: options?.agentSessionKey,
        sessionId: options?.sessionId,
        agentId: resolvedAgentId,
        requesterSenderId: options?.requesterSenderId,
        senderIsOwner: options?.senderIsOwner,
    });
    return {
        label: "Message",
        name: "message",
        displaySummary: "Send and manage messages across configured channels.",
        description,
        parameters: schema,
        execute: async (_toolCallId, args, signal) => {
            // Check if already aborted before doing any work
            if (signal?.aborted) {
                const err = new Error("Message send aborted");
                err.name = "AbortError";
                throw err;
            }
            // Shallow-copy so we don't mutate the original event args (used for logging/dedup).
            const params = { ...args };
            // Strip reasoning tags from text fields — models may include <think>…</think>
            // in tool arguments, and the messaging tool send path has no other tag filtering.
            for (const field of ["text", "content", "message", "caption"]) {
                if (typeof params[field] === "string") {
                    params[field] = (0, reasoning_tags_js_1.stripReasoningTagsFromText)(params[field]);
                }
            }
            const action = (0, common_js_1.readStringParam)(params, "action", {
                required: true,
            });
            const requireExplicitTarget = options?.requireExplicitTarget === true;
            if (requireExplicitTarget && actionNeedsExplicitTarget(action)) {
                const explicitTarget = (typeof params.target === "string" && params.target.trim().length > 0) ||
                    (typeof params.to === "string" && params.to.trim().length > 0) ||
                    (typeof params.channelId === "string" && params.channelId.trim().length > 0) ||
                    (Array.isArray(params.targets) &&
                        params.targets.some((value) => typeof value === "string" && value.trim().length > 0));
                if (!explicitTarget) {
                    throw new Error("Explicit message target required for this run. Provide target/targets (and channel when needed).");
                }
            }
            let cfg = options?.config;
            if (!cfg) {
                const loadedRaw = loadConfigForTool();
                const scope = (0, message_secret_scope_js_1.resolveMessageSecretScope)({
                    channel: params.channel,
                    target: params.target,
                    targets: params.targets,
                    fallbackChannel: options?.currentChannelProvider,
                    accountId: params.accountId,
                    fallbackAccountId: agentAccountId,
                });
                const scopedTargets = getScopedSecretTargetsForTool({
                    config: loadedRaw,
                    channel: scope.channel,
                    accountId: scope.accountId,
                });
                cfg = (await resolveSecretRefsForTool({
                    config: loadedRaw,
                    commandName: "tools.message",
                    targetIds: scopedTargets.targetIds,
                    ...(scopedTargets.allowedPaths ? { allowedPaths: scopedTargets.allowedPaths } : {}),
                    mode: "enforce_resolved",
                })).resolvedConfig;
            }
            const accountId = (0, common_js_1.readStringParam)(params, "accountId") ?? agentAccountId;
            if (accountId) {
                params.accountId = accountId;
            }
            const gatewayResolved = (0, gateway_js_1.resolveGatewayOptions)({
                gatewayUrl: (0, common_js_1.readStringParam)(params, "gatewayUrl", { trim: false }),
                gatewayToken: (0, common_js_1.readStringParam)(params, "gatewayToken", { trim: false }),
                timeoutMs: (0, common_js_1.readNumberParam)(params, "timeoutMs"),
            });
            const gateway = {
                url: gatewayResolved.url,
                token: gatewayResolved.token,
                timeoutMs: gatewayResolved.timeoutMs,
                clientName: client_info_js_1.GATEWAY_CLIENT_IDS.GATEWAY_CLIENT,
                clientDisplayName: "agent",
                mode: client_info_js_1.GATEWAY_CLIENT_MODES.BACKEND,
            };
            const hasCurrentMessageId = typeof options?.currentMessageId === "number" ||
                (typeof options?.currentMessageId === "string" &&
                    options.currentMessageId.trim().length > 0);
            const toolContext = options?.currentChannelId ||
                options?.currentChannelProvider ||
                options?.currentThreadTs ||
                hasCurrentMessageId ||
                options?.replyToMode ||
                options?.hasRepliedRef
                ? {
                    currentChannelId: options?.currentChannelId,
                    currentChannelProvider: options?.currentChannelProvider,
                    currentThreadTs: options?.currentThreadTs,
                    currentMessageId: options?.currentMessageId,
                    replyToMode: options?.replyToMode,
                    hasRepliedRef: options?.hasRepliedRef,
                    // Direct tool invocations should not add cross-context decoration.
                    // The agent is composing a message, not forwarding from another chat.
                    skipCrossContextDecoration: true,
                }
                : undefined;
            const result = await runMessageActionForTool({
                cfg,
                action,
                params,
                defaultAccountId: accountId ?? undefined,
                requesterSenderId: options?.requesterSenderId,
                senderIsOwner: options?.senderIsOwner,
                gateway,
                toolContext,
                sessionKey: options?.agentSessionKey,
                sessionId: options?.sessionId,
                agentId: resolvedAgentId,
                sandboxRoot: options?.sandboxRoot,
                abortSignal: signal,
            });
            const toolResult = (0, message_action_runner_js_1.getToolResult)(result);
            if (toolResult) {
                return toolResult;
            }
            return (0, common_js_1.jsonResult)(result.payload);
        },
    };
}
