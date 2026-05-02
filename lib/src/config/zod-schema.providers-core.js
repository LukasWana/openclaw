"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MSTeamsConfigSchema = exports.MSTeamsTeamSchema = exports.MSTeamsChannelSchema = exports.BlueBubblesConfigSchema = exports.BlueBubblesAccountSchema = exports.BlueBubblesAccountSchemaBase = exports.IMessageConfigSchema = exports.IMessageAccountSchema = exports.IMessageAccountSchemaBase = exports.IrcConfigSchema = exports.IrcAccountSchema = exports.IrcAccountSchemaBase = exports.IrcNickServSchema = exports.IrcGroupSchema = exports.SignalConfigSchema = exports.SignalAccountSchema = exports.SignalAccountSchemaBase = exports.SlackConfigSchema = exports.SlackAccountSchema = exports.SlackThreadSchema = exports.SlackChannelSchema = exports.SlackDmSchema = exports.GoogleChatConfigSchema = exports.GoogleChatAccountSchema = exports.GoogleChatGroupSchema = exports.GoogleChatDmSchema = exports.DiscordConfigSchema = exports.DiscordAccountSchema = exports.DiscordGuildSchema = exports.DiscordGuildChannelSchema = exports.DiscordDmSchema = exports.TelegramConfigSchema = exports.TelegramAccountSchema = exports.TelegramAccountSchemaBase = exports.TelegramDirectSchema = exports.TelegramGroupSchema = exports.TelegramTopicSchema = void 0;
const zod_1 = require("zod");
const scp_host_js_1 = require("../infra/scp-host.js");
const inbound_path_policy_js_1 = require("../media/inbound-path-policy.js");
const telegram_command_config_js_1 = require("../plugin-sdk/telegram-command-config.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const zod_schema_agent_runtime_js_1 = require("./zod-schema.agent-runtime.js");
const zod_schema_channels_js_1 = require("./zod-schema.channels.js");
const zod_schema_core_js_1 = require("./zod-schema.core.js");
const zod_schema_secret_input_validation_js_1 = require("./zod-schema.secret-input-validation.js");
const zod_schema_sensitive_js_1 = require("./zod-schema.sensitive.js");
const ToolPolicyBySenderSchema = zod_1.z.record(zod_1.z.string(), zod_schema_agent_runtime_js_1.ToolPolicySchema).optional();
const DiscordIdSchema = zod_1.z
    .union([zod_1.z.string(), zod_1.z.number()])
    .transform((value, ctx) => {
    if (typeof value === "number") {
        if (!Number.isSafeInteger(value) || value < 0) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                message: `Discord ID "${String(value)}" is not a valid non-negative safe integer. ` +
                    `Wrap it in quotes in your config file.`,
            });
            return zod_1.z.NEVER;
        }
        return String(value);
    }
    return value;
})
    .pipe(zod_1.z.string());
const DiscordIdListSchema = zod_1.z.array(DiscordIdSchema);
const TelegramInlineButtonsScopeSchema = zod_1.z.enum(["off", "dm", "group", "all", "allowlist"]);
const TelegramIdListSchema = zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()]));
const TelegramCapabilitiesSchema = zod_1.z.union([
    zod_1.z.array(zod_1.z.string()),
    zod_1.z
        .object({
        inlineButtons: TelegramInlineButtonsScopeSchema.optional(),
    })
        .strict(),
]);
const TextChunkModeSchema = zod_1.z.enum(["length", "newline"]);
const UnifiedStreamingModeSchema = zod_1.z.enum(["off", "partial", "block", "progress"]);
const ChannelStreamingBlockSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    coalesce: zod_schema_core_js_1.BlockStreamingCoalesceSchema.optional(),
})
    .strict();
const ChannelStreamingPreviewSchema = zod_1.z
    .object({
    chunk: zod_schema_core_js_1.BlockStreamingChunkSchema.optional(),
})
    .strict();
const ChannelPreviewStreamingConfigSchema = zod_1.z
    .object({
    mode: UnifiedStreamingModeSchema.optional(),
    chunkMode: TextChunkModeSchema.optional(),
    preview: ChannelStreamingPreviewSchema.optional(),
    block: ChannelStreamingBlockSchema.optional(),
})
    .strict();
const SlackStreamingConfigSchema = ChannelPreviewStreamingConfigSchema.extend({
    nativeTransport: zod_1.z.boolean().optional(),
}).strict();
const SlackCapabilitiesSchema = zod_1.z.union([
    zod_1.z.array(zod_1.z.string()),
    zod_1.z
        .object({
        interactiveReplies: zod_1.z.boolean().optional(),
    })
        .strict(),
]);
const TelegramErrorPolicySchema = zod_1.z.enum(["always", "once", "silent"]).optional();
exports.TelegramTopicSchema = zod_1.z
    .object({
    requireMention: zod_1.z.boolean().optional(),
    ingest: zod_1.z.boolean().optional(),
    disableAudioPreflight: zod_1.z.boolean().optional(),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional(),
    skills: zod_1.z.array(zod_1.z.string()).optional(),
    enabled: zod_1.z.boolean().optional(),
    allowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    systemPrompt: zod_1.z.string().optional(),
    agentId: zod_1.z.string().optional(),
    errorPolicy: TelegramErrorPolicySchema,
    errorCooldownMs: zod_1.z.number().int().nonnegative().optional(),
})
    .strict();
exports.TelegramGroupSchema = zod_1.z
    .object({
    requireMention: zod_1.z.boolean().optional(),
    ingest: zod_1.z.boolean().optional(),
    disableAudioPreflight: zod_1.z.boolean().optional(),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional(),
    tools: zod_schema_agent_runtime_js_1.ToolPolicySchema,
    toolsBySender: ToolPolicyBySenderSchema,
    skills: zod_1.z.array(zod_1.z.string()).optional(),
    enabled: zod_1.z.boolean().optional(),
    allowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    systemPrompt: zod_1.z.string().optional(),
    topics: zod_1.z.record(zod_1.z.string(), exports.TelegramTopicSchema.optional()).optional(),
    errorPolicy: TelegramErrorPolicySchema,
    errorCooldownMs: zod_1.z.number().int().nonnegative().optional(),
})
    .strict();
const AutoTopicLabelSchema = zod_1.z
    .union([
    zod_1.z.boolean(),
    zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        prompt: zod_1.z.string().optional(),
    })
        .strict(),
])
    .optional();
exports.TelegramDirectSchema = zod_1.z
    .object({
    dmPolicy: zod_schema_core_js_1.DmPolicySchema.optional(),
    tools: zod_schema_agent_runtime_js_1.ToolPolicySchema,
    toolsBySender: ToolPolicyBySenderSchema,
    skills: zod_1.z.array(zod_1.z.string()).optional(),
    enabled: zod_1.z.boolean().optional(),
    allowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    systemPrompt: zod_1.z.string().optional(),
    topics: zod_1.z.record(zod_1.z.string(), exports.TelegramTopicSchema.optional()).optional(),
    errorPolicy: TelegramErrorPolicySchema,
    errorCooldownMs: zod_1.z.number().int().nonnegative().optional(),
    requireTopic: zod_1.z.boolean().optional(),
    autoTopicLabel: AutoTopicLabelSchema,
})
    .strict();
const TelegramCustomCommandSchema = zod_1.z
    .object({
    command: zod_1.z.string().overwrite(telegram_command_config_js_1.normalizeTelegramCommandName),
    description: zod_1.z.string().overwrite(telegram_command_config_js_1.normalizeTelegramCommandDescription),
})
    .strict();
const validateTelegramCustomCommands = (value, ctx) => {
    if (!value.customCommands || value.customCommands.length === 0) {
        return;
    }
    const { issues } = (0, telegram_command_config_js_1.resolveTelegramCustomCommands)({
        commands: value.customCommands,
        checkReserved: false,
        checkDuplicates: false,
    });
    for (const issue of issues) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["customCommands", issue.index, issue.field],
            message: issue.message,
        });
    }
};
exports.TelegramAccountSchemaBase = zod_1.z
    .object({
    name: zod_1.z.string().optional(),
    capabilities: TelegramCapabilitiesSchema.optional(),
    execApprovals: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        approvers: TelegramIdListSchema.optional(),
        agentFilter: zod_1.z.array(zod_1.z.string()).optional(),
        sessionFilter: zod_1.z.array(zod_1.z.string()).optional(),
        target: zod_1.z.enum(["dm", "channel", "both"]).optional(),
    })
        .strict()
        .optional(),
    markdown: zod_schema_core_js_1.MarkdownConfigSchema,
    enabled: zod_1.z.boolean().optional(),
    commands: zod_schema_core_js_1.ProviderCommandsSchema,
    customCommands: zod_1.z.array(TelegramCustomCommandSchema).optional(),
    configWrites: zod_1.z.boolean().optional(),
    dmPolicy: zod_schema_core_js_1.DmPolicySchema.optional().default("pairing"),
    botToken: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    tokenFile: zod_1.z.string().optional(),
    replyToMode: zod_schema_core_js_1.ReplyToModeSchema.optional(),
    groups: zod_1.z.record(zod_1.z.string(), exports.TelegramGroupSchema.optional()).optional(),
    allowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    defaultTo: zod_1.z.union([zod_1.z.string(), zod_1.z.number()]).optional(),
    groupAllowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional().default("allowlist"),
    contextVisibility: zod_schema_core_js_1.ContextVisibilityModeSchema.optional(),
    historyLimit: zod_1.z.number().int().min(0).optional(),
    dmHistoryLimit: zod_1.z.number().int().min(0).optional(),
    dms: zod_1.z.record(zod_1.z.string(), zod_schema_core_js_1.DmConfigSchema.optional()).optional(),
    direct: zod_1.z.record(zod_1.z.string(), exports.TelegramDirectSchema.optional()).optional(),
    textChunkLimit: zod_1.z.number().int().positive().optional(),
    streaming: ChannelPreviewStreamingConfigSchema.optional(),
    mediaMaxMb: zod_1.z.number().positive().optional(),
    timeoutSeconds: zod_1.z.number().int().positive().optional(),
    retry: zod_schema_core_js_1.RetryConfigSchema,
    network: zod_1.z
        .object({
        autoSelectFamily: zod_1.z.boolean().optional(),
        dnsResultOrder: zod_1.z.enum(["ipv4first", "verbatim"]).optional(),
        dangerouslyAllowPrivateNetwork: zod_1.z
            .boolean()
            .optional()
            .describe("Dangerous opt-in for trusted Telegram fake-IP or transparent-proxy environments where api.telegram.org resolves to private/internal/special-use addresses during media downloads."),
    })
        .strict()
        .optional(),
    proxy: zod_1.z.string().optional(),
    webhookUrl: zod_1.z
        .string()
        .optional()
        .describe("Public HTTPS webhook URL registered with Telegram for inbound updates. This must be internet-reachable and requires channels.telegram.webhookSecret."),
    webhookSecret: zod_schema_core_js_1.SecretInputSchema.optional()
        .describe("Secret token sent to Telegram during webhook registration and verified on inbound webhook requests. Telegram returns this value for verification; this is not the gateway auth token and not the bot token.")
        .register(zod_schema_sensitive_js_1.sensitive),
    webhookPath: zod_1.z
        .string()
        .optional()
        .describe("Local webhook route path served by the gateway listener. Defaults to /telegram-webhook."),
    webhookHost: zod_1.z
        .string()
        .optional()
        .describe("Local bind host for the webhook listener. Defaults to 127.0.0.1; keep loopback unless you intentionally expose direct ingress."),
    webhookPort: zod_1.z
        .number()
        .int()
        .nonnegative()
        .optional()
        .describe("Local bind port for the webhook listener. Defaults to 8787; set to 0 to let the OS assign an ephemeral port."),
    webhookCertPath: zod_1.z
        .string()
        .optional()
        .describe("Path to the self-signed certificate (PEM) to upload to Telegram during webhook registration. Required for self-signed certs (direct IP or no domain)."),
    actions: zod_1.z
        .object({
        reactions: zod_1.z.boolean().optional(),
        sendMessage: zod_1.z.boolean().optional(),
        poll: zod_1.z.boolean().optional(),
        deleteMessage: zod_1.z.boolean().optional(),
        editMessage: zod_1.z.boolean().optional(),
        sticker: zod_1.z.boolean().optional(),
        createForumTopic: zod_1.z.boolean().optional(),
        editForumTopic: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    threadBindings: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        idleHours: zod_1.z.number().nonnegative().optional(),
        maxAgeHours: zod_1.z.number().nonnegative().optional(),
        spawnSubagentSessions: zod_1.z.boolean().optional(),
        spawnAcpSessions: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    reactionNotifications: zod_1.z.enum(["off", "own", "all"]).optional(),
    reactionLevel: zod_1.z.enum(["off", "ack", "minimal", "extensive"]).optional(),
    heartbeat: zod_schema_channels_js_1.ChannelHeartbeatVisibilitySchema,
    healthMonitor: zod_schema_channels_js_1.ChannelHealthMonitorSchema,
    linkPreview: zod_1.z.boolean().optional(),
    silentErrorReplies: zod_1.z.boolean().optional(),
    responsePrefix: zod_1.z.string().optional(),
    ackReaction: zod_1.z.string().optional(),
    errorPolicy: TelegramErrorPolicySchema,
    errorCooldownMs: zod_1.z.number().int().nonnegative().optional(),
    apiRoot: zod_1.z.string().url().optional(),
    trustedLocalFileRoots: zod_1.z
        .array(zod_1.z.string())
        .optional()
        .describe("Trusted local filesystem roots for self-hosted Telegram Bot API absolute file_path values. Only absolute paths under these roots are read directly; all other absolute paths are rejected."),
    autoTopicLabel: AutoTopicLabelSchema,
})
    .strict();
exports.TelegramAccountSchema = exports.TelegramAccountSchemaBase.superRefine((value, ctx) => {
    // Account-level schemas skip allowFrom validation because accounts inherit
    // allowFrom from the parent channel config at runtime (resolveTelegramAccount
    // shallow-merges top-level and account values in src/telegram/accounts.ts).
    // Validation is enforced at the top-level TelegramConfigSchema instead.
    validateTelegramCustomCommands(value, ctx);
});
exports.TelegramConfigSchema = exports.TelegramAccountSchemaBase.extend({
    accounts: zod_1.z.record(zod_1.z.string(), exports.TelegramAccountSchema.optional()).optional(),
    defaultAccount: zod_1.z.string().optional(),
}).superRefine((value, ctx) => {
    (0, zod_schema_core_js_1.requireOpenAllowFrom)({
        policy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.telegram.dmPolicy="open" requires channels.telegram.allowFrom to include "*"',
    });
    (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
        policy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.telegram.dmPolicy="allowlist" requires channels.telegram.allowFrom to contain at least one sender ID',
    });
    validateTelegramCustomCommands(value, ctx);
    if (value.accounts) {
        for (const [accountId, account] of Object.entries(value.accounts)) {
            if (!account) {
                continue;
            }
            const effectivePolicy = account.dmPolicy ?? value.dmPolicy;
            const effectiveAllowFrom = account.allowFrom ?? value.allowFrom;
            (0, zod_schema_core_js_1.requireOpenAllowFrom)({
                policy: effectivePolicy,
                allowFrom: effectiveAllowFrom,
                ctx,
                path: ["accounts", accountId, "allowFrom"],
                message: 'channels.telegram.accounts.*.dmPolicy="open" requires channels.telegram.accounts.*.allowFrom (or channels.telegram.allowFrom) to include "*"',
            });
            (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
                policy: effectivePolicy,
                allowFrom: effectiveAllowFrom,
                ctx,
                path: ["accounts", accountId, "allowFrom"],
                message: 'channels.telegram.accounts.*.dmPolicy="allowlist" requires channels.telegram.accounts.*.allowFrom (or channels.telegram.allowFrom) to contain at least one sender ID',
            });
        }
    }
    if (!value.accounts) {
        (0, zod_schema_secret_input_validation_js_1.validateTelegramWebhookSecretRequirements)(value, ctx);
        return;
    }
    for (const [accountId, account] of Object.entries(value.accounts)) {
        if (!account) {
            continue;
        }
        if (account.enabled === false) {
            continue;
        }
        const effectiveDmPolicy = account.dmPolicy ?? value.dmPolicy;
        const effectiveAllowFrom = Array.isArray(account.allowFrom)
            ? account.allowFrom
            : value.allowFrom;
        (0, zod_schema_core_js_1.requireOpenAllowFrom)({
            policy: effectiveDmPolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.telegram.accounts.*.dmPolicy="open" requires channels.telegram.allowFrom or channels.telegram.accounts.*.allowFrom to include "*"',
        });
        (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
            policy: effectiveDmPolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.telegram.accounts.*.dmPolicy="allowlist" requires channels.telegram.allowFrom or channels.telegram.accounts.*.allowFrom to contain at least one sender ID',
        });
    }
    (0, zod_schema_secret_input_validation_js_1.validateTelegramWebhookSecretRequirements)(value, ctx);
});
exports.DiscordDmSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    policy: zod_schema_core_js_1.DmPolicySchema.optional(),
    allowFrom: DiscordIdListSchema.optional(),
    groupEnabled: zod_1.z.boolean().optional(),
    groupChannels: DiscordIdListSchema.optional(),
})
    .strict();
exports.DiscordGuildChannelSchema = zod_1.z
    .object({
    requireMention: zod_1.z.boolean().optional(),
    ignoreOtherMentions: zod_1.z.boolean().optional(),
    tools: zod_schema_agent_runtime_js_1.ToolPolicySchema,
    toolsBySender: ToolPolicyBySenderSchema,
    skills: zod_1.z.array(zod_1.z.string()).optional(),
    enabled: zod_1.z.boolean().optional(),
    users: DiscordIdListSchema.optional(),
    roles: DiscordIdListSchema.optional(),
    systemPrompt: zod_1.z.string().optional(),
    includeThreadStarter: zod_1.z.boolean().optional(),
    autoThread: zod_1.z.boolean().optional(),
    /** Naming strategy for auto-created threads. "message" uses message text; "generated" creates an LLM title after thread creation. */
    autoThreadName: zod_1.z.enum(["message", "generated"]).optional(),
    /** Archive duration for auto-created threads in minutes. Discord supports 60, 1440 (1 day), 4320 (3 days), 10080 (1 week). Default: 60. */
    autoArchiveDuration: zod_1.z
        .union([
        zod_1.z.enum(["60", "1440", "4320", "10080"]),
        zod_1.z.literal(60),
        zod_1.z.literal(1440),
        zod_1.z.literal(4320),
        zod_1.z.literal(10080),
    ])
        .optional(),
})
    .strict();
exports.DiscordGuildSchema = zod_1.z
    .object({
    slug: zod_1.z.string().optional(),
    requireMention: zod_1.z.boolean().optional(),
    ignoreOtherMentions: zod_1.z.boolean().optional(),
    tools: zod_schema_agent_runtime_js_1.ToolPolicySchema,
    toolsBySender: ToolPolicyBySenderSchema,
    reactionNotifications: zod_1.z.enum(["off", "own", "all", "allowlist"]).optional(),
    users: DiscordIdListSchema.optional(),
    roles: DiscordIdListSchema.optional(),
    channels: zod_1.z.record(zod_1.z.string(), exports.DiscordGuildChannelSchema.optional()).optional(),
})
    .strict();
const DiscordUiSchema = zod_1.z
    .object({
    components: zod_1.z
        .object({
        accentColor: zod_schema_core_js_1.HexColorSchema.optional(),
    })
        .strict()
        .optional(),
})
    .strict()
    .optional();
const DiscordVoiceAutoJoinSchema = zod_1.z
    .object({
    guildId: zod_1.z.string().min(1),
    channelId: zod_1.z.string().min(1),
})
    .strict();
const DiscordVoiceSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    autoJoin: zod_1.z.array(DiscordVoiceAutoJoinSchema).optional(),
    daveEncryption: zod_1.z.boolean().optional(),
    decryptionFailureTolerance: zod_1.z.number().int().min(0).optional(),
    tts: zod_schema_core_js_1.TtsConfigSchema.optional(),
})
    .strict()
    .optional();
exports.DiscordAccountSchema = zod_1.z
    .object({
    name: zod_1.z.string().optional(),
    capabilities: zod_1.z.array(zod_1.z.string()).optional(),
    markdown: zod_schema_core_js_1.MarkdownConfigSchema,
    enabled: zod_1.z.boolean().optional(),
    commands: zod_schema_core_js_1.ProviderCommandsSchema,
    configWrites: zod_1.z.boolean().optional(),
    token: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    proxy: zod_1.z.string().optional(),
    allowBots: zod_1.z.union([zod_1.z.boolean(), zod_1.z.literal("mentions")]).optional(),
    dangerouslyAllowNameMatching: zod_1.z.boolean().optional(),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional().default("allowlist"),
    contextVisibility: zod_schema_core_js_1.ContextVisibilityModeSchema.optional(),
    historyLimit: zod_1.z.number().int().min(0).optional(),
    dmHistoryLimit: zod_1.z.number().int().min(0).optional(),
    dms: zod_1.z.record(zod_1.z.string(), zod_schema_core_js_1.DmConfigSchema.optional()).optional(),
    textChunkLimit: zod_1.z.number().int().positive().optional(),
    streaming: ChannelPreviewStreamingConfigSchema.optional(),
    maxLinesPerMessage: zod_1.z.number().int().positive().optional(),
    mediaMaxMb: zod_1.z.number().positive().optional(),
    retry: zod_schema_core_js_1.RetryConfigSchema,
    actions: zod_1.z
        .object({
        reactions: zod_1.z.boolean().optional(),
        stickers: zod_1.z.boolean().optional(),
        emojiUploads: zod_1.z.boolean().optional(),
        stickerUploads: zod_1.z.boolean().optional(),
        polls: zod_1.z.boolean().optional(),
        permissions: zod_1.z.boolean().optional(),
        messages: zod_1.z.boolean().optional(),
        threads: zod_1.z.boolean().optional(),
        pins: zod_1.z.boolean().optional(),
        search: zod_1.z.boolean().optional(),
        memberInfo: zod_1.z.boolean().optional(),
        roleInfo: zod_1.z.boolean().optional(),
        roles: zod_1.z.boolean().optional(),
        channelInfo: zod_1.z.boolean().optional(),
        voiceStatus: zod_1.z.boolean().optional(),
        events: zod_1.z.boolean().optional(),
        moderation: zod_1.z.boolean().optional(),
        channels: zod_1.z.boolean().optional(),
        presence: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    replyToMode: zod_schema_core_js_1.ReplyToModeSchema.optional(),
    // Aliases for channels.discord.dm.policy / channels.discord.dm.allowFrom. Prefer these for
    // inheritance in multi-account setups (shallow merge works; nested dm object doesn't).
    dmPolicy: zod_schema_core_js_1.DmPolicySchema.optional(),
    allowFrom: DiscordIdListSchema.optional(),
    defaultTo: zod_1.z.string().optional(),
    dm: exports.DiscordDmSchema.optional(),
    guilds: zod_1.z.record(zod_1.z.string(), exports.DiscordGuildSchema.optional()).optional(),
    heartbeat: zod_schema_channels_js_1.ChannelHeartbeatVisibilitySchema,
    healthMonitor: zod_schema_channels_js_1.ChannelHealthMonitorSchema,
    execApprovals: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        approvers: DiscordIdListSchema.optional(),
        agentFilter: zod_1.z.array(zod_1.z.string()).optional(),
        sessionFilter: zod_1.z.array(zod_1.z.string()).optional(),
        cleanupAfterResolve: zod_1.z.boolean().optional(),
        target: zod_1.z.enum(["dm", "channel", "both"]).optional(),
    })
        .strict()
        .optional(),
    agentComponents: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    ui: DiscordUiSchema,
    slashCommand: zod_1.z
        .object({
        ephemeral: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    threadBindings: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        idleHours: zod_1.z.number().nonnegative().optional(),
        maxAgeHours: zod_1.z.number().nonnegative().optional(),
        spawnSubagentSessions: zod_1.z.boolean().optional(),
        spawnAcpSessions: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    intents: zod_1.z
        .object({
        presence: zod_1.z.boolean().optional(),
        guildMembers: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    voice: DiscordVoiceSchema,
    pluralkit: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        token: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    })
        .strict()
        .optional(),
    responsePrefix: zod_1.z.string().optional(),
    ackReaction: zod_1.z.string().optional(),
    ackReactionScope: zod_1.z
        .enum(["group-mentions", "group-all", "direct", "all", "off", "none"])
        .optional(),
    activity: zod_1.z.string().optional(),
    status: zod_1.z.enum(["online", "dnd", "idle", "invisible"]).optional(),
    autoPresence: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        intervalMs: zod_1.z.number().int().positive().optional(),
        minUpdateIntervalMs: zod_1.z.number().int().positive().optional(),
        healthyText: zod_1.z.string().optional(),
        degradedText: zod_1.z.string().optional(),
        exhaustedText: zod_1.z.string().optional(),
    })
        .strict()
        .optional(),
    activityType: zod_1.z
        .union([zod_1.z.literal(0), zod_1.z.literal(1), zod_1.z.literal(2), zod_1.z.literal(3), zod_1.z.literal(4), zod_1.z.literal(5)])
        .optional(),
    activityUrl: zod_1.z.string().url().optional(),
    inboundWorker: zod_1.z
        .object({
        runTimeoutMs: zod_1.z.number().int().nonnegative().optional(),
    })
        .strict()
        .optional(),
    eventQueue: zod_1.z
        .object({
        listenerTimeout: zod_1.z.number().int().positive().optional(),
        maxQueueSize: zod_1.z.number().int().positive().optional(),
        maxConcurrency: zod_1.z.number().int().positive().optional(),
    })
        .strict()
        .optional(),
})
    .strict()
    .superRefine((value, ctx) => {
    const activityText = (0, string_coerce_js_1.normalizeOptionalString)(value.activity) ?? "";
    const hasActivity = Boolean(activityText);
    const hasActivityType = value.activityType !== undefined;
    const activityUrl = (0, string_coerce_js_1.normalizeOptionalString)(value.activityUrl) ?? "";
    const hasActivityUrl = Boolean(activityUrl);
    if ((hasActivityType || hasActivityUrl) && !hasActivity) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: "channels.discord.activity is required when activityType or activityUrl is set",
            path: ["activity"],
        });
    }
    if (value.activityType === 1 && !hasActivityUrl) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: "channels.discord.activityUrl is required when activityType is 1 (Streaming)",
            path: ["activityUrl"],
        });
    }
    if (hasActivityUrl && value.activityType !== 1) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: "channels.discord.activityType must be 1 (Streaming) when activityUrl is set",
            path: ["activityType"],
        });
    }
    const autoPresenceInterval = value.autoPresence?.intervalMs;
    const autoPresenceMinUpdate = value.autoPresence?.minUpdateIntervalMs;
    if (typeof autoPresenceInterval === "number" &&
        typeof autoPresenceMinUpdate === "number" &&
        autoPresenceMinUpdate > autoPresenceInterval) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: "channels.discord.autoPresence.minUpdateIntervalMs must be less than or equal to channels.discord.autoPresence.intervalMs",
            path: ["autoPresence", "minUpdateIntervalMs"],
        });
    }
    // DM allowlist validation is enforced at DiscordConfigSchema so account entries
    // can inherit top-level allowFrom via runtime shallow merge.
});
exports.DiscordConfigSchema = exports.DiscordAccountSchema.extend({
    accounts: zod_1.z.record(zod_1.z.string(), exports.DiscordAccountSchema.optional()).optional(),
    defaultAccount: zod_1.z.string().optional(),
}).superRefine((value, ctx) => {
    const dmPolicy = value.dmPolicy ?? value.dm?.policy ?? "pairing";
    const allowFrom = value.allowFrom ?? value.dm?.allowFrom;
    const allowFromPath = value.allowFrom !== undefined ? ["allowFrom"] : ["dm", "allowFrom"];
    (0, zod_schema_core_js_1.requireOpenAllowFrom)({
        policy: dmPolicy,
        allowFrom,
        ctx,
        path: [...allowFromPath],
        message: 'channels.discord.dmPolicy="open" requires channels.discord.allowFrom (or channels.discord.dm.allowFrom) to include "*"',
    });
    (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
        policy: dmPolicy,
        allowFrom,
        ctx,
        path: [...allowFromPath],
        message: 'channels.discord.dmPolicy="allowlist" requires channels.discord.allowFrom (or channels.discord.dm.allowFrom) to contain at least one sender ID',
    });
    if (!value.accounts) {
        return;
    }
    for (const [accountId, account] of Object.entries(value.accounts)) {
        if (!account) {
            continue;
        }
        const effectivePolicy = account.dmPolicy ?? account.dm?.policy ?? value.dmPolicy ?? value.dm?.policy ?? "pairing";
        const effectiveAllowFrom = account.allowFrom ?? account.dm?.allowFrom ?? value.allowFrom ?? value.dm?.allowFrom;
        (0, zod_schema_core_js_1.requireOpenAllowFrom)({
            policy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.discord.accounts.*.dmPolicy="open" requires channels.discord.accounts.*.allowFrom (or channels.discord.allowFrom) to include "*"',
        });
        (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
            policy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.discord.accounts.*.dmPolicy="allowlist" requires channels.discord.accounts.*.allowFrom (or channels.discord.allowFrom) to contain at least one sender ID',
        });
    }
});
exports.GoogleChatDmSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    policy: zod_schema_core_js_1.DmPolicySchema.optional().default("pairing"),
    allowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
})
    .strict()
    .superRefine((value, ctx) => {
    (0, zod_schema_core_js_1.requireOpenAllowFrom)({
        policy: value.policy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.googlechat.dm.policy="open" requires channels.googlechat.dm.allowFrom to include "*"',
    });
    (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
        policy: value.policy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.googlechat.dm.policy="allowlist" requires channels.googlechat.dm.allowFrom to contain at least one sender ID',
    });
});
exports.GoogleChatGroupSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    requireMention: zod_1.z.boolean().optional(),
    users: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    systemPrompt: zod_1.z.string().optional(),
})
    .strict();
exports.GoogleChatAccountSchema = zod_1.z
    .object({
    name: zod_1.z.string().optional(),
    capabilities: zod_1.z.array(zod_1.z.string()).optional(),
    enabled: zod_1.z.boolean().optional(),
    configWrites: zod_1.z.boolean().optional(),
    allowBots: zod_1.z.boolean().optional(),
    dangerouslyAllowNameMatching: zod_1.z.boolean().optional(),
    requireMention: zod_1.z.boolean().optional(),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional().default("allowlist"),
    groupAllowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    groups: zod_1.z.record(zod_1.z.string(), exports.GoogleChatGroupSchema.optional()).optional(),
    defaultTo: zod_1.z.string().optional(),
    serviceAccount: zod_1.z
        .union([zod_1.z.string(), zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()), zod_schema_core_js_1.SecretRefSchema])
        .optional()
        .register(zod_schema_sensitive_js_1.sensitive),
    serviceAccountRef: zod_schema_core_js_1.SecretRefSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    serviceAccountFile: zod_1.z.string().optional(),
    audienceType: zod_1.z.enum(["app-url", "project-number"]).optional(),
    audience: zod_1.z.string().optional(),
    appPrincipal: zod_1.z.string().optional(),
    webhookPath: zod_1.z.string().optional(),
    webhookUrl: zod_1.z.string().optional(),
    botUser: zod_1.z.string().optional(),
    historyLimit: zod_1.z.number().int().min(0).optional(),
    dmHistoryLimit: zod_1.z.number().int().min(0).optional(),
    dms: zod_1.z.record(zod_1.z.string(), zod_schema_core_js_1.DmConfigSchema.optional()).optional(),
    textChunkLimit: zod_1.z.number().int().positive().optional(),
    chunkMode: zod_1.z.enum(["length", "newline"]).optional(),
    blockStreaming: zod_1.z.boolean().optional(),
    blockStreamingCoalesce: zod_schema_core_js_1.BlockStreamingCoalesceSchema.optional(),
    mediaMaxMb: zod_1.z.number().positive().optional(),
    replyToMode: zod_schema_core_js_1.ReplyToModeSchema.optional(),
    actions: zod_1.z
        .object({
        reactions: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    dm: exports.GoogleChatDmSchema.optional(),
    healthMonitor: zod_schema_channels_js_1.ChannelHealthMonitorSchema,
    typingIndicator: zod_1.z.enum(["none", "message", "reaction"]).optional(),
    responsePrefix: zod_1.z.string().optional(),
})
    .strict();
exports.GoogleChatConfigSchema = exports.GoogleChatAccountSchema.extend({
    accounts: zod_1.z.record(zod_1.z.string(), exports.GoogleChatAccountSchema.optional()).optional(),
    defaultAccount: zod_1.z.string().optional(),
});
exports.SlackDmSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    policy: zod_schema_core_js_1.DmPolicySchema.optional(),
    allowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    groupEnabled: zod_1.z.boolean().optional(),
    groupChannels: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    replyToMode: zod_schema_core_js_1.ReplyToModeSchema.optional(),
})
    .strict();
exports.SlackChannelSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    requireMention: zod_1.z.boolean().optional(),
    tools: zod_schema_agent_runtime_js_1.ToolPolicySchema,
    toolsBySender: ToolPolicyBySenderSchema,
    allowBots: zod_1.z.boolean().optional(),
    users: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    skills: zod_1.z.array(zod_1.z.string()).optional(),
    systemPrompt: zod_1.z.string().optional(),
})
    .strict();
exports.SlackThreadSchema = zod_1.z
    .object({
    historyScope: zod_1.z.enum(["thread", "channel"]).optional(),
    inheritParent: zod_1.z.boolean().optional(),
    initialHistoryLimit: zod_1.z.number().int().min(0).optional(),
    requireExplicitMention: zod_1.z.boolean().optional(),
})
    .strict();
const SlackReplyToModeByChatTypeSchema = zod_1.z
    .object({
    direct: zod_schema_core_js_1.ReplyToModeSchema.optional(),
    group: zod_schema_core_js_1.ReplyToModeSchema.optional(),
    channel: zod_schema_core_js_1.ReplyToModeSchema.optional(),
})
    .strict();
exports.SlackAccountSchema = zod_1.z
    .object({
    name: zod_1.z.string().optional(),
    mode: zod_1.z.enum(["socket", "http"]).optional(),
    signingSecret: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    webhookPath: zod_1.z.string().optional(),
    capabilities: SlackCapabilitiesSchema.optional(),
    execApprovals: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        approvers: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
        agentFilter: zod_1.z.array(zod_1.z.string()).optional(),
        sessionFilter: zod_1.z.array(zod_1.z.string()).optional(),
        target: zod_1.z.enum(["dm", "channel", "both"]).optional(),
    })
        .strict()
        .optional(),
    markdown: zod_schema_core_js_1.MarkdownConfigSchema,
    enabled: zod_1.z.boolean().optional(),
    commands: zod_schema_core_js_1.ProviderCommandsSchema,
    configWrites: zod_1.z.boolean().optional(),
    botToken: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    appToken: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    userToken: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    userTokenReadOnly: zod_1.z.boolean().optional().default(true),
    allowBots: zod_1.z.boolean().optional(),
    dangerouslyAllowNameMatching: zod_1.z.boolean().optional(),
    requireMention: zod_1.z.boolean().optional(),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional(),
    contextVisibility: zod_schema_core_js_1.ContextVisibilityModeSchema.optional(),
    historyLimit: zod_1.z.number().int().min(0).optional(),
    dmHistoryLimit: zod_1.z.number().int().min(0).optional(),
    dms: zod_1.z.record(zod_1.z.string(), zod_schema_core_js_1.DmConfigSchema.optional()).optional(),
    textChunkLimit: zod_1.z.number().int().positive().optional(),
    streaming: SlackStreamingConfigSchema.optional(),
    mediaMaxMb: zod_1.z.number().positive().optional(),
    reactionNotifications: zod_1.z.enum(["off", "own", "all", "allowlist"]).optional(),
    reactionAllowlist: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    replyToMode: zod_schema_core_js_1.ReplyToModeSchema.optional(),
    replyToModeByChatType: SlackReplyToModeByChatTypeSchema.optional(),
    thread: exports.SlackThreadSchema.optional(),
    actions: zod_1.z
        .object({
        reactions: zod_1.z.boolean().optional(),
        messages: zod_1.z.boolean().optional(),
        pins: zod_1.z.boolean().optional(),
        search: zod_1.z.boolean().optional(),
        permissions: zod_1.z.boolean().optional(),
        memberInfo: zod_1.z.boolean().optional(),
        channelInfo: zod_1.z.boolean().optional(),
        emojiList: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    slashCommand: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        name: zod_1.z.string().optional(),
        sessionPrefix: zod_1.z.string().optional(),
        ephemeral: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    // Aliases for channels.slack.dm.policy / channels.slack.dm.allowFrom. Prefer these for
    // inheritance in multi-account setups (shallow merge works; nested dm object doesn't).
    dmPolicy: zod_schema_core_js_1.DmPolicySchema.optional(),
    allowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    defaultTo: zod_1.z.string().optional(),
    dm: exports.SlackDmSchema.optional(),
    channels: zod_1.z.record(zod_1.z.string(), exports.SlackChannelSchema.optional()).optional(),
    heartbeat: zod_schema_channels_js_1.ChannelHeartbeatVisibilitySchema,
    healthMonitor: zod_schema_channels_js_1.ChannelHealthMonitorSchema,
    responsePrefix: zod_1.z.string().optional(),
    ackReaction: zod_1.z.string().optional(),
    typingReaction: zod_1.z.string().optional(),
})
    .strict()
    .superRefine(() => {
    // DM allowlist validation is enforced at SlackConfigSchema so account entries
    // can inherit top-level allowFrom via runtime shallow merge.
});
exports.SlackConfigSchema = exports.SlackAccountSchema.safeExtend({
    mode: zod_1.z.enum(["socket", "http"]).optional().default("socket"),
    signingSecret: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    webhookPath: zod_1.z.string().optional().default("/slack/events"),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional().default("allowlist"),
    contextVisibility: zod_schema_core_js_1.ContextVisibilityModeSchema.optional(),
    accounts: zod_1.z.record(zod_1.z.string(), exports.SlackAccountSchema.optional()).optional(),
    defaultAccount: zod_1.z.string().optional(),
}).superRefine((value, ctx) => {
    const dmPolicy = value.dmPolicy ?? value.dm?.policy ?? "pairing";
    const allowFrom = value.allowFrom ?? value.dm?.allowFrom;
    const allowFromPath = value.allowFrom !== undefined ? ["allowFrom"] : ["dm", "allowFrom"];
    (0, zod_schema_core_js_1.requireOpenAllowFrom)({
        policy: dmPolicy,
        allowFrom,
        ctx,
        path: [...allowFromPath],
        message: 'channels.slack.dmPolicy="open" requires channels.slack.allowFrom (or channels.slack.dm.allowFrom) to include "*"',
    });
    (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
        policy: dmPolicy,
        allowFrom,
        ctx,
        path: [...allowFromPath],
        message: 'channels.slack.dmPolicy="allowlist" requires channels.slack.allowFrom (or channels.slack.dm.allowFrom) to contain at least one sender ID',
    });
    const baseMode = value.mode ?? "socket";
    if (!value.accounts) {
        (0, zod_schema_secret_input_validation_js_1.validateSlackSigningSecretRequirements)(value, ctx);
        return;
    }
    for (const [accountId, account] of Object.entries(value.accounts)) {
        if (!account) {
            continue;
        }
        if (account.enabled === false) {
            continue;
        }
        const accountMode = account.mode ?? baseMode;
        const effectivePolicy = account.dmPolicy ?? account.dm?.policy ?? value.dmPolicy ?? value.dm?.policy ?? "pairing";
        const effectiveAllowFrom = account.allowFrom ?? account.dm?.allowFrom ?? value.allowFrom ?? value.dm?.allowFrom;
        (0, zod_schema_core_js_1.requireOpenAllowFrom)({
            policy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.slack.accounts.*.dmPolicy="open" requires channels.slack.accounts.*.allowFrom (or channels.slack.allowFrom) to include "*"',
        });
        (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
            policy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.slack.accounts.*.dmPolicy="allowlist" requires channels.slack.accounts.*.allowFrom (or channels.slack.allowFrom) to contain at least one sender ID',
        });
        if (accountMode !== "http") {
            continue;
        }
    }
    (0, zod_schema_secret_input_validation_js_1.validateSlackSigningSecretRequirements)(value, ctx);
});
const SignalGroupEntrySchema = zod_1.z
    .object({
    requireMention: zod_1.z.boolean().optional(),
    ingest: zod_1.z.boolean().optional(),
    tools: zod_schema_agent_runtime_js_1.ToolPolicySchema,
    toolsBySender: ToolPolicyBySenderSchema,
})
    .strict();
const SignalGroupsSchema = zod_1.z.record(zod_1.z.string(), SignalGroupEntrySchema.optional()).optional();
exports.SignalAccountSchemaBase = zod_1.z
    .object({
    name: zod_1.z.string().optional(),
    capabilities: zod_1.z.array(zod_1.z.string()).optional(),
    markdown: zod_schema_core_js_1.MarkdownConfigSchema,
    enabled: zod_1.z.boolean().optional(),
    configWrites: zod_1.z.boolean().optional(),
    account: zod_1.z.string().optional(),
    accountUuid: zod_1.z.string().optional(),
    httpUrl: zod_1.z.string().optional(),
    httpHost: zod_1.z.string().optional(),
    httpPort: zod_1.z.number().int().positive().optional(),
    cliPath: zod_schema_core_js_1.ExecutableTokenSchema.optional(),
    autoStart: zod_1.z.boolean().optional(),
    startupTimeoutMs: zod_1.z.number().int().min(1000).max(120000).optional(),
    receiveMode: zod_1.z.union([zod_1.z.literal("on-start"), zod_1.z.literal("manual")]).optional(),
    ignoreAttachments: zod_1.z.boolean().optional(),
    ignoreStories: zod_1.z.boolean().optional(),
    sendReadReceipts: zod_1.z.boolean().optional(),
    dmPolicy: zod_schema_core_js_1.DmPolicySchema.optional().default("pairing"),
    allowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    defaultTo: zod_1.z.string().optional(),
    groupAllowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional().default("allowlist"),
    contextVisibility: zod_schema_core_js_1.ContextVisibilityModeSchema.optional(),
    groups: SignalGroupsSchema,
    historyLimit: zod_1.z.number().int().min(0).optional(),
    dmHistoryLimit: zod_1.z.number().int().min(0).optional(),
    dms: zod_1.z.record(zod_1.z.string(), zod_schema_core_js_1.DmConfigSchema.optional()).optional(),
    textChunkLimit: zod_1.z.number().int().positive().optional(),
    chunkMode: zod_1.z.enum(["length", "newline"]).optional(),
    blockStreaming: zod_1.z.boolean().optional(),
    blockStreamingCoalesce: zod_schema_core_js_1.BlockStreamingCoalesceSchema.optional(),
    mediaMaxMb: zod_1.z.number().int().positive().optional(),
    reactionNotifications: zod_1.z.enum(["off", "own", "all", "allowlist"]).optional(),
    reactionAllowlist: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    actions: zod_1.z
        .object({
        reactions: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    reactionLevel: zod_1.z.enum(["off", "ack", "minimal", "extensive"]).optional(),
    heartbeat: zod_schema_channels_js_1.ChannelHeartbeatVisibilitySchema,
    healthMonitor: zod_schema_channels_js_1.ChannelHealthMonitorSchema,
    responsePrefix: zod_1.z.string().optional(),
})
    .strict();
// Account-level schemas skip allowFrom validation because accounts inherit
// allowFrom from the parent channel config at runtime.
// Validation is enforced at the top-level SignalConfigSchema instead.
exports.SignalAccountSchema = exports.SignalAccountSchemaBase;
exports.SignalConfigSchema = exports.SignalAccountSchemaBase.extend({
    accounts: zod_1.z.record(zod_1.z.string(), exports.SignalAccountSchema.optional()).optional(),
    defaultAccount: zod_1.z.string().optional(),
}).superRefine((value, ctx) => {
    (0, zod_schema_core_js_1.requireOpenAllowFrom)({
        policy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.signal.dmPolicy="open" requires channels.signal.allowFrom to include "*"',
    });
    (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
        policy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.signal.dmPolicy="allowlist" requires channels.signal.allowFrom to contain at least one sender ID',
    });
    if (!value.accounts) {
        return;
    }
    for (const [accountId, account] of Object.entries(value.accounts)) {
        if (!account) {
            continue;
        }
        const effectivePolicy = account.dmPolicy ?? value.dmPolicy;
        const effectiveAllowFrom = account.allowFrom ?? value.allowFrom;
        (0, zod_schema_core_js_1.requireOpenAllowFrom)({
            policy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.signal.accounts.*.dmPolicy="open" requires channels.signal.accounts.*.allowFrom (or channels.signal.allowFrom) to include "*"',
        });
        (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
            policy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.signal.accounts.*.dmPolicy="allowlist" requires channels.signal.accounts.*.allowFrom (or channels.signal.allowFrom) to contain at least one sender ID',
        });
    }
});
exports.IrcGroupSchema = zod_1.z
    .object({
    requireMention: zod_1.z.boolean().optional(),
    tools: zod_schema_agent_runtime_js_1.ToolPolicySchema,
    toolsBySender: ToolPolicyBySenderSchema,
    skills: zod_1.z.array(zod_1.z.string()).optional(),
    enabled: zod_1.z.boolean().optional(),
    allowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    systemPrompt: zod_1.z.string().optional(),
})
    .strict();
exports.IrcNickServSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    service: zod_1.z.string().optional(),
    password: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    passwordFile: zod_1.z.string().optional(),
    register: zod_1.z.boolean().optional(),
    registerEmail: zod_1.z.string().optional(),
})
    .strict();
exports.IrcAccountSchemaBase = zod_1.z
    .object({
    name: zod_1.z.string().optional(),
    capabilities: zod_1.z.array(zod_1.z.string()).optional(),
    markdown: zod_schema_core_js_1.MarkdownConfigSchema,
    enabled: zod_1.z.boolean().optional(),
    configWrites: zod_1.z.boolean().optional(),
    host: zod_1.z.string().optional(),
    port: zod_1.z.number().int().min(1).max(65535).optional(),
    tls: zod_1.z.boolean().optional(),
    nick: zod_1.z.string().optional(),
    username: zod_1.z.string().optional(),
    realname: zod_1.z.string().optional(),
    password: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    passwordFile: zod_1.z.string().optional(),
    nickserv: exports.IrcNickServSchema.optional(),
    channels: zod_1.z.array(zod_1.z.string()).optional(),
    dmPolicy: zod_schema_core_js_1.DmPolicySchema.optional().default("pairing"),
    allowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    defaultTo: zod_1.z.string().optional(),
    groupAllowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional().default("allowlist"),
    contextVisibility: zod_schema_core_js_1.ContextVisibilityModeSchema.optional(),
    groups: zod_1.z.record(zod_1.z.string(), exports.IrcGroupSchema.optional()).optional(),
    mentionPatterns: zod_1.z.array(zod_1.z.string()).optional(),
    historyLimit: zod_1.z.number().int().min(0).optional(),
    dmHistoryLimit: zod_1.z.number().int().min(0).optional(),
    dms: zod_1.z.record(zod_1.z.string(), zod_schema_core_js_1.DmConfigSchema.optional()).optional(),
    textChunkLimit: zod_1.z.number().int().positive().optional(),
    chunkMode: zod_1.z.enum(["length", "newline"]).optional(),
    blockStreaming: zod_1.z.boolean().optional(),
    blockStreamingCoalesce: zod_schema_core_js_1.BlockStreamingCoalesceSchema.optional(),
    mediaMaxMb: zod_1.z.number().positive().optional(),
    heartbeat: zod_schema_channels_js_1.ChannelHeartbeatVisibilitySchema,
    healthMonitor: zod_schema_channels_js_1.ChannelHealthMonitorSchema,
    responsePrefix: zod_1.z.string().optional(),
})
    .strict();
function refineIrcAllowFromAndNickserv(value, ctx) {
    (0, zod_schema_core_js_1.requireOpenAllowFrom)({
        policy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.irc.dmPolicy="open" requires channels.irc.allowFrom to include "*"',
    });
    (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
        policy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.irc.dmPolicy="allowlist" requires channels.irc.allowFrom to contain at least one sender ID',
    });
    if (value.nickserv?.register && !value.nickserv.registerEmail?.trim()) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["nickserv", "registerEmail"],
            message: "channels.irc.nickserv.register=true requires channels.irc.nickserv.registerEmail",
        });
    }
}
// Account-level schemas skip allowFrom validation because accounts inherit
// allowFrom from the parent channel config at runtime.
// Validation is enforced at the top-level IrcConfigSchema instead.
exports.IrcAccountSchema = exports.IrcAccountSchemaBase.superRefine((value, ctx) => {
    // Only validate nickserv at account level, not allowFrom (inherited from parent).
    if (value.nickserv?.register && !value.nickserv.registerEmail?.trim()) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["nickserv", "registerEmail"],
            message: "channels.irc.nickserv.register=true requires channels.irc.nickserv.registerEmail",
        });
    }
});
exports.IrcConfigSchema = exports.IrcAccountSchemaBase.extend({
    accounts: zod_1.z.record(zod_1.z.string(), exports.IrcAccountSchema.optional()).optional(),
    defaultAccount: zod_1.z.string().optional(),
}).superRefine((value, ctx) => {
    refineIrcAllowFromAndNickserv(value, ctx);
    if (!value.accounts) {
        return;
    }
    for (const [accountId, account] of Object.entries(value.accounts)) {
        if (!account) {
            continue;
        }
        const effectivePolicy = account.dmPolicy ?? value.dmPolicy;
        const effectiveAllowFrom = account.allowFrom ?? value.allowFrom;
        (0, zod_schema_core_js_1.requireOpenAllowFrom)({
            policy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.irc.accounts.*.dmPolicy="open" requires channels.irc.accounts.*.allowFrom (or channels.irc.allowFrom) to include "*"',
        });
        (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
            policy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.irc.accounts.*.dmPolicy="allowlist" requires channels.irc.accounts.*.allowFrom (or channels.irc.allowFrom) to contain at least one sender ID',
        });
    }
});
exports.IMessageAccountSchemaBase = zod_1.z
    .object({
    name: zod_1.z.string().optional(),
    capabilities: zod_1.z.array(zod_1.z.string()).optional(),
    markdown: zod_schema_core_js_1.MarkdownConfigSchema,
    enabled: zod_1.z.boolean().optional(),
    configWrites: zod_1.z.boolean().optional(),
    cliPath: zod_schema_core_js_1.ExecutableTokenSchema.optional(),
    dbPath: zod_1.z.string().optional(),
    remoteHost: zod_1.z
        .string()
        .refine(scp_host_js_1.isSafeScpRemoteHost, "expected SSH host or user@host (no spaces/options)")
        .optional(),
    service: zod_1.z.union([zod_1.z.literal("imessage"), zod_1.z.literal("sms"), zod_1.z.literal("auto")]).optional(),
    region: zod_1.z.string().optional(),
    dmPolicy: zod_schema_core_js_1.DmPolicySchema.optional().default("pairing"),
    allowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    defaultTo: zod_1.z.string().optional(),
    groupAllowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional().default("allowlist"),
    contextVisibility: zod_schema_core_js_1.ContextVisibilityModeSchema.optional(),
    historyLimit: zod_1.z.number().int().min(0).optional(),
    dmHistoryLimit: zod_1.z.number().int().min(0).optional(),
    dms: zod_1.z.record(zod_1.z.string(), zod_schema_core_js_1.DmConfigSchema.optional()).optional(),
    includeAttachments: zod_1.z.boolean().optional(),
    attachmentRoots: zod_1.z
        .array(zod_1.z.string().refine(inbound_path_policy_js_1.isValidInboundPathRootPattern, "expected absolute path root"))
        .optional(),
    remoteAttachmentRoots: zod_1.z
        .array(zod_1.z.string().refine(inbound_path_policy_js_1.isValidInboundPathRootPattern, "expected absolute path root"))
        .optional(),
    mediaMaxMb: zod_1.z.number().int().positive().optional(),
    textChunkLimit: zod_1.z.number().int().positive().optional(),
    chunkMode: zod_1.z.enum(["length", "newline"]).optional(),
    blockStreaming: zod_1.z.boolean().optional(),
    blockStreamingCoalesce: zod_schema_core_js_1.BlockStreamingCoalesceSchema.optional(),
    groups: zod_1.z
        .record(zod_1.z.string(), zod_1.z
        .object({
        requireMention: zod_1.z.boolean().optional(),
        tools: zod_schema_agent_runtime_js_1.ToolPolicySchema,
        toolsBySender: ToolPolicyBySenderSchema,
    })
        .strict()
        .optional())
        .optional(),
    heartbeat: zod_schema_channels_js_1.ChannelHeartbeatVisibilitySchema,
    healthMonitor: zod_schema_channels_js_1.ChannelHealthMonitorSchema,
    responsePrefix: zod_1.z.string().optional(),
})
    .strict();
// Account-level schemas skip allowFrom validation because accounts inherit
// allowFrom from the parent channel config at runtime.
// Validation is enforced at the top-level IMessageConfigSchema instead.
exports.IMessageAccountSchema = exports.IMessageAccountSchemaBase;
exports.IMessageConfigSchema = exports.IMessageAccountSchemaBase.extend({
    accounts: zod_1.z.record(zod_1.z.string(), exports.IMessageAccountSchema.optional()).optional(),
    defaultAccount: zod_1.z.string().optional(),
}).superRefine((value, ctx) => {
    (0, zod_schema_core_js_1.requireOpenAllowFrom)({
        policy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.imessage.dmPolicy="open" requires channels.imessage.allowFrom to include "*"',
    });
    (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
        policy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.imessage.dmPolicy="allowlist" requires channels.imessage.allowFrom to contain at least one sender ID',
    });
    if (!value.accounts) {
        return;
    }
    for (const [accountId, account] of Object.entries(value.accounts)) {
        if (!account) {
            continue;
        }
        const effectivePolicy = account.dmPolicy ?? value.dmPolicy;
        const effectiveAllowFrom = account.allowFrom ?? value.allowFrom;
        (0, zod_schema_core_js_1.requireOpenAllowFrom)({
            policy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.imessage.accounts.*.dmPolicy="open" requires channels.imessage.accounts.*.allowFrom (or channels.imessage.allowFrom) to include "*"',
        });
        (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
            policy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.imessage.accounts.*.dmPolicy="allowlist" requires channels.imessage.accounts.*.allowFrom (or channels.imessage.allowFrom) to contain at least one sender ID',
        });
    }
});
const BlueBubblesAllowFromEntry = zod_1.z.union([zod_1.z.string(), zod_1.z.number()]);
const BlueBubblesActionSchema = zod_1.z
    .object({
    reactions: zod_1.z.boolean().optional(),
    edit: zod_1.z.boolean().optional(),
    unsend: zod_1.z.boolean().optional(),
    reply: zod_1.z.boolean().optional(),
    sendWithEffect: zod_1.z.boolean().optional(),
    renameGroup: zod_1.z.boolean().optional(),
    setGroupIcon: zod_1.z.boolean().optional(),
    addParticipant: zod_1.z.boolean().optional(),
    removeParticipant: zod_1.z.boolean().optional(),
    leaveGroup: zod_1.z.boolean().optional(),
    sendAttachment: zod_1.z.boolean().optional(),
})
    .strict()
    .optional();
const BlueBubblesGroupConfigSchema = zod_1.z
    .object({
    requireMention: zod_1.z.boolean().optional(),
    tools: zod_schema_agent_runtime_js_1.ToolPolicySchema,
    toolsBySender: ToolPolicyBySenderSchema,
})
    .strict();
exports.BlueBubblesAccountSchemaBase = zod_1.z
    .object({
    name: zod_1.z.string().optional(),
    capabilities: zod_1.z.array(zod_1.z.string()).optional(),
    markdown: zod_schema_core_js_1.MarkdownConfigSchema,
    configWrites: zod_1.z.boolean().optional(),
    enabled: zod_1.z.boolean().optional(),
    serverUrl: zod_1.z.string().optional(),
    password: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    webhookPath: zod_1.z.string().optional(),
    dmPolicy: zod_schema_core_js_1.DmPolicySchema.optional().default("pairing"),
    allowFrom: zod_1.z.array(BlueBubblesAllowFromEntry).optional(),
    groupAllowFrom: zod_1.z.array(BlueBubblesAllowFromEntry).optional(),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional().default("allowlist"),
    contextVisibility: zod_schema_core_js_1.ContextVisibilityModeSchema.optional(),
    historyLimit: zod_1.z.number().int().min(0).optional(),
    dmHistoryLimit: zod_1.z.number().int().min(0).optional(),
    dms: zod_1.z.record(zod_1.z.string(), zod_schema_core_js_1.DmConfigSchema.optional()).optional(),
    textChunkLimit: zod_1.z.number().int().positive().optional(),
    chunkMode: zod_1.z.enum(["length", "newline"]).optional(),
    mediaMaxMb: zod_1.z.number().int().positive().optional(),
    mediaLocalRoots: zod_1.z.array(zod_1.z.string()).optional(),
    sendReadReceipts: zod_1.z.boolean().optional(),
    network: zod_1.z
        .object({
        dangerouslyAllowPrivateNetwork: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    blockStreaming: zod_1.z.boolean().optional(),
    blockStreamingCoalesce: zod_schema_core_js_1.BlockStreamingCoalesceSchema.optional(),
    groups: zod_1.z.record(zod_1.z.string(), BlueBubblesGroupConfigSchema.optional()).optional(),
    enrichGroupParticipantsFromContacts: zod_1.z.boolean().optional(),
    heartbeat: zod_schema_channels_js_1.ChannelHeartbeatVisibilitySchema,
    healthMonitor: zod_schema_channels_js_1.ChannelHealthMonitorSchema,
    responsePrefix: zod_1.z.string().optional(),
})
    .strict();
// Account-level schemas skip allowFrom validation because accounts inherit
// allowFrom from the parent channel config at runtime.
// Validation is enforced at the top-level BlueBubblesConfigSchema instead.
exports.BlueBubblesAccountSchema = exports.BlueBubblesAccountSchemaBase;
exports.BlueBubblesConfigSchema = exports.BlueBubblesAccountSchemaBase.extend({
    accounts: zod_1.z.record(zod_1.z.string(), exports.BlueBubblesAccountSchema.optional()).optional(),
    defaultAccount: zod_1.z.string().optional(),
    actions: BlueBubblesActionSchema,
}).superRefine((value, ctx) => {
    (0, zod_schema_core_js_1.requireOpenAllowFrom)({
        policy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.bluebubbles.dmPolicy="open" requires channels.bluebubbles.allowFrom to include "*"',
    });
    (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
        policy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.bluebubbles.dmPolicy="allowlist" requires channels.bluebubbles.allowFrom to contain at least one sender ID',
    });
    if (!value.accounts) {
        return;
    }
    for (const [accountId, account] of Object.entries(value.accounts)) {
        if (!account) {
            continue;
        }
        const effectivePolicy = account.dmPolicy ?? value.dmPolicy;
        const effectiveAllowFrom = account.allowFrom ?? value.allowFrom;
        (0, zod_schema_core_js_1.requireOpenAllowFrom)({
            policy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.bluebubbles.accounts.*.dmPolicy="open" requires channels.bluebubbles.accounts.*.allowFrom (or channels.bluebubbles.allowFrom) to include "*"',
        });
        (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
            policy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.bluebubbles.accounts.*.dmPolicy="allowlist" requires channels.bluebubbles.accounts.*.allowFrom (or channels.bluebubbles.allowFrom) to contain at least one sender ID',
        });
    }
});
exports.MSTeamsChannelSchema = zod_1.z
    .object({
    requireMention: zod_1.z.boolean().optional(),
    tools: zod_schema_agent_runtime_js_1.ToolPolicySchema,
    toolsBySender: ToolPolicyBySenderSchema,
    replyStyle: zod_schema_core_js_1.MSTeamsReplyStyleSchema.optional(),
})
    .strict();
exports.MSTeamsTeamSchema = zod_1.z
    .object({
    requireMention: zod_1.z.boolean().optional(),
    tools: zod_schema_agent_runtime_js_1.ToolPolicySchema,
    toolsBySender: ToolPolicyBySenderSchema,
    replyStyle: zod_schema_core_js_1.MSTeamsReplyStyleSchema.optional(),
    channels: zod_1.z.record(zod_1.z.string(), exports.MSTeamsChannelSchema.optional()).optional(),
})
    .strict();
exports.MSTeamsConfigSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    capabilities: zod_1.z.array(zod_1.z.string()).optional(),
    dangerouslyAllowNameMatching: zod_1.z.boolean().optional(),
    markdown: zod_schema_core_js_1.MarkdownConfigSchema,
    configWrites: zod_1.z.boolean().optional(),
    appId: zod_1.z.string().optional(),
    appPassword: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    tenantId: zod_1.z.string().optional(),
    authType: zod_1.z.enum(["secret", "federated"]).optional(),
    certificatePath: zod_1.z.string().optional(),
    certificateThumbprint: zod_1.z.string().optional(),
    useManagedIdentity: zod_1.z.boolean().optional(),
    managedIdentityClientId: zod_1.z.string().optional(),
    webhook: zod_1.z
        .object({
        port: zod_1.z.number().int().positive().optional(),
        path: zod_1.z.string().optional(),
    })
        .strict()
        .optional(),
    dmPolicy: zod_schema_core_js_1.DmPolicySchema.optional().default("pairing"),
    allowFrom: zod_1.z.array(zod_1.z.string()).optional(),
    defaultTo: zod_1.z.string().optional(),
    groupAllowFrom: zod_1.z.array(zod_1.z.string()).optional(),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional().default("allowlist"),
    contextVisibility: zod_schema_core_js_1.ContextVisibilityModeSchema.optional(),
    textChunkLimit: zod_1.z.number().int().positive().optional(),
    chunkMode: zod_1.z.enum(["length", "newline"]).optional(),
    typingIndicator: zod_1.z.boolean().optional(),
    blockStreaming: zod_1.z.boolean().optional(),
    blockStreamingCoalesce: zod_schema_core_js_1.BlockStreamingCoalesceSchema.optional(),
    mediaAllowHosts: zod_1.z.array(zod_1.z.string()).optional(),
    mediaAuthAllowHosts: zod_1.z.array(zod_1.z.string()).optional(),
    requireMention: zod_1.z.boolean().optional(),
    historyLimit: zod_1.z.number().int().min(0).optional(),
    dmHistoryLimit: zod_1.z.number().int().min(0).optional(),
    dms: zod_1.z.record(zod_1.z.string(), zod_schema_core_js_1.DmConfigSchema.optional()).optional(),
    replyStyle: zod_schema_core_js_1.MSTeamsReplyStyleSchema.optional(),
    teams: zod_1.z.record(zod_1.z.string(), exports.MSTeamsTeamSchema.optional()).optional(),
    /** Max media size in MB (default: 100MB for OneDrive upload support). */
    mediaMaxMb: zod_1.z.number().positive().optional(),
    /** SharePoint site ID for file uploads in group chats/channels (e.g., "contoso.sharepoint.com,guid1,guid2") */
    sharePointSiteId: zod_1.z.string().optional(),
    heartbeat: zod_schema_channels_js_1.ChannelHeartbeatVisibilitySchema,
    healthMonitor: zod_schema_channels_js_1.ChannelHealthMonitorSchema,
    responsePrefix: zod_1.z.string().optional(),
    welcomeCard: zod_1.z.boolean().optional(),
    promptStarters: zod_1.z.array(zod_1.z.string()).optional(),
    groupWelcomeCard: zod_1.z.boolean().optional(),
    feedbackEnabled: zod_1.z.boolean().optional(),
    feedbackReflection: zod_1.z.boolean().optional(),
    feedbackReflectionCooldownMs: zod_1.z.number().int().min(0).optional(),
    delegatedAuth: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        scopes: zod_1.z.array(zod_1.z.string()).optional(),
    })
        .strict()
        .optional(),
    sso: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        connectionName: zod_1.z.string().optional(),
    })
        .strict()
        .optional(),
})
    .strict()
    .superRefine((value, ctx) => {
    (0, zod_schema_core_js_1.requireOpenAllowFrom)({
        policy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.msteams.dmPolicy="open" requires channels.msteams.allowFrom to include "*"',
    });
    (0, zod_schema_core_js_1.requireAllowlistAllowFrom)({
        policy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        path: ["allowFrom"],
        message: 'channels.msteams.dmPolicy="allowlist" requires channels.msteams.allowFrom to contain at least one sender ID',
    });
    if (value.sso?.enabled === true && !value.sso.connectionName?.trim()) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["sso", "connectionName"],
            message: "channels.msteams.sso.enabled=true requires channels.msteams.sso.connectionName to identify the Bot Framework OAuth connection",
        });
    }
    // Federated auth fields (appId, tenantId, certificatePath,
    // useManagedIdentity) may come from MSTEAMS_* environment variables,
    // so we cannot require them in the config object itself.
    // Runtime validation happens in resolveMSTeamsCredentials().
});
