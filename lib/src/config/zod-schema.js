"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OpenClawSchema = void 0;
const zod_1 = require("zod");
const parse_bytes_js_1 = require("../cli/parse-bytes.js");
const parse_duration_js_1 = require("../cli/parse-duration.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const zod_schema_agent_runtime_js_1 = require("./zod-schema.agent-runtime.js");
const zod_schema_agents_js_1 = require("./zod-schema.agents.js");
const zod_schema_approvals_js_1 = require("./zod-schema.approvals.js");
const zod_schema_core_js_1 = require("./zod-schema.core.js");
const zod_schema_hooks_js_1 = require("./zod-schema.hooks.js");
const zod_schema_installs_js_1 = require("./zod-schema.installs.js");
const zod_schema_providers_js_1 = require("./zod-schema.providers.js");
const zod_schema_sensitive_js_1 = require("./zod-schema.sensitive.js");
const zod_schema_session_js_1 = require("./zod-schema.session.js");
const BrowserSnapshotDefaultsSchema = zod_1.z
    .object({
    mode: zod_1.z.literal("efficient").optional(),
})
    .strict()
    .optional();
const NodeHostSchema = zod_1.z
    .object({
    browserProxy: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        allowProfiles: zod_1.z.array(zod_1.z.string()).optional(),
    })
        .strict()
        .optional(),
})
    .strict()
    .optional();
const MemoryQmdPathSchema = zod_1.z
    .object({
    path: zod_1.z.string(),
    name: zod_1.z.string().optional(),
    pattern: zod_1.z.string().optional(),
})
    .strict();
const MemoryQmdSessionSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    exportDir: zod_1.z.string().optional(),
    retentionDays: zod_1.z.number().int().nonnegative().optional(),
})
    .strict();
const MemoryQmdUpdateSchema = zod_1.z
    .object({
    interval: zod_1.z.string().optional(),
    debounceMs: zod_1.z.number().int().nonnegative().optional(),
    onBoot: zod_1.z.boolean().optional(),
    waitForBootSync: zod_1.z.boolean().optional(),
    embedInterval: zod_1.z.string().optional(),
    commandTimeoutMs: zod_1.z.number().int().nonnegative().optional(),
    updateTimeoutMs: zod_1.z.number().int().nonnegative().optional(),
    embedTimeoutMs: zod_1.z.number().int().nonnegative().optional(),
})
    .strict();
const MemoryQmdLimitsSchema = zod_1.z
    .object({
    maxResults: zod_1.z.number().int().positive().optional(),
    maxSnippetChars: zod_1.z.number().int().positive().optional(),
    maxInjectedChars: zod_1.z.number().int().positive().optional(),
    timeoutMs: zod_1.z.number().int().nonnegative().optional(),
})
    .strict();
const MemoryQmdMcporterSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    serverName: zod_1.z.string().optional(),
    startDaemon: zod_1.z.boolean().optional(),
})
    .strict();
const LoggingLevelSchema = zod_1.z.union([
    zod_1.z.literal("silent"),
    zod_1.z.literal("fatal"),
    zod_1.z.literal("error"),
    zod_1.z.literal("warn"),
    zod_1.z.literal("info"),
    zod_1.z.literal("debug"),
    zod_1.z.literal("trace"),
]);
const MemoryQmdSchema = zod_1.z
    .object({
    command: zod_1.z.string().optional(),
    mcporter: MemoryQmdMcporterSchema.optional(),
    searchMode: zod_1.z.union([zod_1.z.literal("query"), zod_1.z.literal("search"), zod_1.z.literal("vsearch")]).optional(),
    searchTool: zod_1.z.string().trim().min(1).optional(),
    includeDefaultMemory: zod_1.z.boolean().optional(),
    paths: zod_1.z.array(MemoryQmdPathSchema).optional(),
    sessions: MemoryQmdSessionSchema.optional(),
    update: MemoryQmdUpdateSchema.optional(),
    limits: MemoryQmdLimitsSchema.optional(),
    scope: zod_schema_session_js_1.SessionSendPolicySchema.optional(),
})
    .strict();
const MemorySchema = zod_1.z
    .object({
    backend: zod_1.z.union([zod_1.z.literal("builtin"), zod_1.z.literal("qmd")]).optional(),
    citations: zod_1.z.union([zod_1.z.literal("auto"), zod_1.z.literal("on"), zod_1.z.literal("off")]).optional(),
    qmd: MemoryQmdSchema.optional(),
})
    .strict()
    .optional();
const HttpUrlSchema = zod_1.z
    .string()
    .url()
    .refine((value) => {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
}, "Expected http:// or https:// URL");
const ResponsesEndpointUrlFetchShape = {
    allowUrl: zod_1.z.boolean().optional(),
    urlAllowlist: zod_1.z.array(zod_1.z.string()).optional(),
    allowedMimes: zod_1.z.array(zod_1.z.string()).optional(),
    maxBytes: zod_1.z.number().int().positive().optional(),
    maxRedirects: zod_1.z.number().int().nonnegative().optional(),
    timeoutMs: zod_1.z.number().int().positive().optional(),
};
const SkillEntrySchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    apiKey: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    env: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).optional(),
    config: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()).optional(),
})
    .strict();
const PluginEntrySchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    hooks: zod_1.z
        .object({
        allowPromptInjection: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    subagent: zod_1.z
        .object({
        allowModelOverride: zod_1.z.boolean().optional(),
        allowedModels: zod_1.z.array(zod_1.z.string()).optional(),
    })
        .strict()
        .optional(),
    config: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()).optional(),
})
    .strict();
const TalkProviderEntrySchema = zod_1.z
    .object({
    apiKey: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
})
    .catchall(zod_1.z.unknown());
const TalkSchema = zod_1.z
    .object({
    provider: zod_1.z.string().optional(),
    providers: zod_1.z.record(zod_1.z.string(), TalkProviderEntrySchema).optional(),
    interruptOnSpeech: zod_1.z.boolean().optional(),
    silenceTimeoutMs: zod_1.z.number().int().positive().optional(),
})
    .strict()
    .superRefine((talk, ctx) => {
    const provider = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(talk.provider ?? "");
    const providers = talk.providers ? Object.keys(talk.providers) : [];
    if (provider && providers.length > 0 && !(provider in talk.providers)) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["provider"],
            message: `talk.provider must match a key in talk.providers (missing "${provider}")`,
        });
    }
    if (!provider && providers.length > 1) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["provider"],
            message: "talk.provider is required when talk.providers defines multiple providers",
        });
    }
});
const McpServerSchema = zod_1.z
    .object({
    command: zod_1.z.string().optional(),
    args: zod_1.z.array(zod_1.z.string()).optional(),
    env: zod_1.z.record(zod_1.z.string(), zod_1.z.union([zod_1.z.string(), zod_1.z.number(), zod_1.z.boolean()])).optional(),
    cwd: zod_1.z.string().optional(),
    workingDirectory: zod_1.z.string().optional(),
    url: HttpUrlSchema.optional(),
    headers: zod_1.z
        .record(zod_1.z.string(), zod_1.z.union([zod_1.z.string().register(zod_schema_sensitive_js_1.sensitive), zod_1.z.number(), zod_1.z.boolean()]).register(zod_schema_sensitive_js_1.sensitive))
        .optional(),
})
    .catchall(zod_1.z.unknown());
const McpConfigSchema = zod_1.z
    .object({
    servers: zod_1.z.record(zod_1.z.string(), McpServerSchema).optional(),
})
    .strict()
    .optional();
exports.OpenClawSchema = zod_1.z
    .object({
    $schema: zod_1.z.string().optional(),
    meta: zod_1.z
        .object({
        lastTouchedVersion: zod_1.z.string().optional(),
        // Accept any string unchanged (backwards-compatible) and coerce numeric Unix
        // timestamps to ISO strings (agent file edits may write Date.now()).
        lastTouchedAt: zod_1.z
            .union([
            zod_1.z.string(),
            zod_1.z.number().transform((n, ctx) => {
                const d = new Date(n);
                if (Number.isNaN(d.getTime())) {
                    ctx.addIssue({ code: zod_1.z.ZodIssueCode.custom, message: "Invalid timestamp" });
                    return zod_1.z.NEVER;
                }
                return d.toISOString();
            }),
        ])
            .optional(),
    })
        .strict()
        .optional(),
    env: zod_1.z
        .object({
        shellEnv: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            timeoutMs: zod_1.z.number().int().nonnegative().optional(),
        })
            .strict()
            .optional(),
        vars: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).optional(),
    })
        .catchall(zod_1.z.string())
        .optional(),
    wizard: zod_1.z
        .object({
        lastRunAt: zod_1.z.string().optional(),
        lastRunVersion: zod_1.z.string().optional(),
        lastRunCommit: zod_1.z.string().optional(),
        lastRunCommand: zod_1.z.string().optional(),
        lastRunMode: zod_1.z.union([zod_1.z.literal("local"), zod_1.z.literal("remote")]).optional(),
    })
        .strict()
        .optional(),
    diagnostics: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        flags: zod_1.z.array(zod_1.z.string()).optional(),
        stuckSessionWarnMs: zod_1.z.number().int().positive().optional(),
        otel: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            endpoint: zod_1.z.string().optional(),
            protocol: zod_1.z.union([zod_1.z.literal("http/protobuf"), zod_1.z.literal("grpc")]).optional(),
            headers: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).optional(),
            serviceName: zod_1.z.string().optional(),
            traces: zod_1.z.boolean().optional(),
            metrics: zod_1.z.boolean().optional(),
            logs: zod_1.z.boolean().optional(),
            sampleRate: zod_1.z.number().min(0).max(1).optional(),
            flushIntervalMs: zod_1.z.number().int().nonnegative().optional(),
        })
            .strict()
            .optional(),
        cacheTrace: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            filePath: zod_1.z.string().optional(),
            includeMessages: zod_1.z.boolean().optional(),
            includePrompt: zod_1.z.boolean().optional(),
            includeSystem: zod_1.z.boolean().optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    logging: zod_1.z
        .object({
        level: LoggingLevelSchema.optional(),
        file: zod_1.z.string().optional(),
        maxFileBytes: zod_1.z.number().int().positive().optional(),
        consoleLevel: LoggingLevelSchema.optional(),
        consoleStyle: zod_1.z
            .union([zod_1.z.literal("pretty"), zod_1.z.literal("compact"), zod_1.z.literal("json")])
            .optional(),
        redactSensitive: zod_1.z.union([zod_1.z.literal("off"), zod_1.z.literal("tools")]).optional(),
        redactPatterns: zod_1.z.array(zod_1.z.string()).optional(),
    })
        .strict()
        .optional(),
    cli: zod_1.z
        .object({
        banner: zod_1.z
            .object({
            taglineMode: zod_1.z
                .union([zod_1.z.literal("random"), zod_1.z.literal("default"), zod_1.z.literal("off")])
                .optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    update: zod_1.z
        .object({
        channel: zod_1.z.union([zod_1.z.literal("stable"), zod_1.z.literal("beta"), zod_1.z.literal("dev")]).optional(),
        checkOnStart: zod_1.z.boolean().optional(),
        auto: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            stableDelayHours: zod_1.z.number().nonnegative().max(168).optional(),
            stableJitterHours: zod_1.z.number().nonnegative().max(168).optional(),
            betaCheckIntervalHours: zod_1.z.number().positive().max(24).optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    browser: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        evaluateEnabled: zod_1.z.boolean().optional(),
        cdpUrl: zod_1.z.string().optional(),
        remoteCdpTimeoutMs: zod_1.z.number().int().nonnegative().optional(),
        remoteCdpHandshakeTimeoutMs: zod_1.z.number().int().nonnegative().optional(),
        color: zod_1.z.string().optional(),
        executablePath: zod_1.z.string().optional(),
        headless: zod_1.z.boolean().optional(),
        noSandbox: zod_1.z.boolean().optional(),
        attachOnly: zod_1.z.boolean().optional(),
        cdpPortRangeStart: zod_1.z.number().int().min(1).max(65535).optional(),
        defaultProfile: zod_1.z.string().optional(),
        snapshotDefaults: BrowserSnapshotDefaultsSchema,
        ssrfPolicy: zod_1.z
            .object({
            dangerouslyAllowPrivateNetwork: zod_1.z.boolean().optional(),
            allowedHostnames: zod_1.z.array(zod_1.z.string()).optional(),
            hostnameAllowlist: zod_1.z.array(zod_1.z.string()).optional(),
        })
            .strict()
            .optional(),
        profiles: zod_1.z
            .record(zod_1.z
            .string()
            .regex(/^[a-z0-9-]+$/, "Profile names must be alphanumeric with hyphens only"), zod_1.z
            .object({
            cdpPort: zod_1.z.number().int().min(1).max(65535).optional(),
            cdpUrl: zod_1.z.string().optional(),
            userDataDir: zod_1.z.string().optional(),
            driver: zod_1.z
                .union([zod_1.z.literal("openclaw"), zod_1.z.literal("clawd"), zod_1.z.literal("existing-session")])
                .optional(),
            attachOnly: zod_1.z.boolean().optional(),
            color: zod_schema_core_js_1.HexColorSchema,
        })
            .strict()
            .refine((value) => value.driver === "existing-session" || value.cdpPort || value.cdpUrl, {
            message: "Profile must set cdpPort or cdpUrl",
        })
            .refine((value) => value.driver === "existing-session" || !value.userDataDir, {
            message: 'Profile userDataDir is only supported with driver="existing-session"',
        }))
            .optional(),
        extraArgs: zod_1.z.array(zod_1.z.string()).optional(),
    })
        .strict()
        .optional(),
    ui: zod_1.z
        .object({
        seamColor: zod_schema_core_js_1.HexColorSchema.optional(),
        assistant: zod_1.z
            .object({
            name: zod_1.z.string().max(50).optional(),
            avatar: zod_1.z.string().max(200).optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    secrets: zod_schema_core_js_1.SecretsConfigSchema,
    auth: zod_1.z
        .object({
        profiles: zod_1.z
            .record(zod_1.z.string(), zod_1.z
            .object({
            provider: zod_1.z.string(),
            mode: zod_1.z.union([zod_1.z.literal("api_key"), zod_1.z.literal("oauth"), zod_1.z.literal("token")]),
            email: zod_1.z.string().optional(),
            displayName: zod_1.z.string().optional(),
        })
            .strict())
            .optional(),
        order: zod_1.z.record(zod_1.z.string(), zod_1.z.array(zod_1.z.string())).optional(),
        cooldowns: zod_1.z
            .object({
            billingBackoffHours: zod_1.z.number().positive().optional(),
            billingBackoffHoursByProvider: zod_1.z.record(zod_1.z.string(), zod_1.z.number().positive()).optional(),
            billingMaxHours: zod_1.z.number().positive().optional(),
            authPermanentBackoffMinutes: zod_1.z.number().positive().optional(),
            authPermanentMaxMinutes: zod_1.z.number().positive().optional(),
            failureWindowHours: zod_1.z.number().positive().optional(),
            overloadedProfileRotations: zod_1.z.number().int().nonnegative().optional(),
            overloadedBackoffMs: zod_1.z.number().int().nonnegative().optional(),
            rateLimitedProfileRotations: zod_1.z.number().int().nonnegative().optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    acp: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        dispatch: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
        })
            .strict()
            .optional(),
        backend: zod_1.z.string().optional(),
        defaultAgent: zod_1.z.string().optional(),
        allowedAgents: zod_1.z.array(zod_1.z.string()).optional(),
        maxConcurrentSessions: zod_1.z.number().int().positive().optional(),
        stream: zod_1.z
            .object({
            coalesceIdleMs: zod_1.z.number().int().nonnegative().optional(),
            maxChunkChars: zod_1.z.number().int().positive().optional(),
            repeatSuppression: zod_1.z.boolean().optional(),
            deliveryMode: zod_1.z.union([zod_1.z.literal("live"), zod_1.z.literal("final_only")]).optional(),
            hiddenBoundarySeparator: zod_1.z
                .union([
                zod_1.z.literal("none"),
                zod_1.z.literal("space"),
                zod_1.z.literal("newline"),
                zod_1.z.literal("paragraph"),
            ])
                .optional(),
            maxOutputChars: zod_1.z.number().int().positive().optional(),
            maxSessionUpdateChars: zod_1.z.number().int().positive().optional(),
            tagVisibility: zod_1.z.record(zod_1.z.string(), zod_1.z.boolean()).optional(),
        })
            .strict()
            .optional(),
        runtime: zod_1.z
            .object({
            ttlMinutes: zod_1.z.number().int().positive().optional(),
            installCommand: zod_1.z.string().optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    models: zod_schema_core_js_1.ModelsConfigSchema,
    nodeHost: NodeHostSchema,
    agents: zod_schema_agents_js_1.AgentsSchema,
    tools: zod_schema_agent_runtime_js_1.ToolsSchema,
    bindings: zod_schema_agents_js_1.BindingsSchema,
    broadcast: zod_schema_agents_js_1.BroadcastSchema,
    audio: zod_schema_agents_js_1.AudioSchema,
    media: zod_1.z
        .object({
        preserveFilenames: zod_1.z.boolean().optional(),
        ttlHours: zod_1.z
            .number()
            .int()
            .min(1)
            .max(24 * 7)
            .optional(),
    })
        .strict()
        .optional(),
    messages: zod_schema_session_js_1.MessagesSchema,
    commands: zod_schema_session_js_1.CommandsSchema,
    approvals: zod_schema_approvals_js_1.ApprovalsSchema,
    session: zod_schema_session_js_1.SessionSchema,
    cron: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        store: zod_1.z.string().optional(),
        maxConcurrentRuns: zod_1.z.number().int().positive().optional(),
        retry: zod_1.z
            .object({
            maxAttempts: zod_1.z.number().int().min(0).max(10).optional(),
            backoffMs: zod_1.z.array(zod_1.z.number().int().nonnegative()).min(1).max(10).optional(),
            retryOn: zod_1.z
                .array(zod_1.z.enum(["rate_limit", "overloaded", "network", "timeout", "server_error"]))
                .min(1)
                .optional(),
        })
            .strict()
            .optional(),
        webhook: HttpUrlSchema.optional(),
        webhookToken: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
        sessionRetention: zod_1.z.union([zod_1.z.string(), zod_1.z.literal(false)]).optional(),
        runLog: zod_1.z
            .object({
            maxBytes: zod_1.z.union([zod_1.z.string(), zod_1.z.number()]).optional(),
            keepLines: zod_1.z.number().int().positive().optional(),
        })
            .strict()
            .optional(),
        failureAlert: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            after: zod_1.z.number().int().min(1).optional(),
            cooldownMs: zod_1.z.number().int().min(0).optional(),
            mode: zod_1.z.enum(["announce", "webhook"]).optional(),
            accountId: zod_1.z.string().optional(),
        })
            .strict()
            .optional(),
        failureDestination: zod_1.z
            .object({
            channel: zod_1.z.string().optional(),
            to: zod_1.z.string().optional(),
            accountId: zod_1.z.string().optional(),
            mode: zod_1.z.enum(["announce", "webhook"]).optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .superRefine((val, ctx) => {
        if (val.sessionRetention !== undefined && val.sessionRetention !== false) {
            try {
                (0, parse_duration_js_1.parseDurationMs)((0, string_coerce_js_1.normalizeStringifiedOptionalString)(val.sessionRetention) ?? "", {
                    defaultUnit: "h",
                });
            }
            catch {
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    path: ["sessionRetention"],
                    message: "invalid duration (use ms, s, m, h, d)",
                });
            }
        }
        if (val.runLog?.maxBytes !== undefined) {
            try {
                (0, parse_bytes_js_1.parseByteSize)((0, string_coerce_js_1.normalizeStringifiedOptionalString)(val.runLog.maxBytes) ?? "", {
                    defaultUnit: "b",
                });
            }
            catch {
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    path: ["runLog", "maxBytes"],
                    message: "invalid size (use b, kb, mb, gb, tb)",
                });
            }
        }
    })
        .optional(),
    hooks: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        path: zod_1.z.string().optional(),
        token: zod_1.z.string().optional().register(zod_schema_sensitive_js_1.sensitive),
        defaultSessionKey: zod_1.z.string().optional(),
        allowRequestSessionKey: zod_1.z.boolean().optional(),
        allowedSessionKeyPrefixes: zod_1.z.array(zod_1.z.string()).optional(),
        allowedAgentIds: zod_1.z.array(zod_1.z.string()).optional(),
        maxBodyBytes: zod_1.z.number().int().positive().optional(),
        presets: zod_1.z.array(zod_1.z.string()).optional(),
        transformsDir: zod_1.z.string().optional(),
        mappings: zod_1.z.array(zod_schema_hooks_js_1.HookMappingSchema).optional(),
        gmail: zod_schema_hooks_js_1.HooksGmailSchema,
        internal: zod_schema_hooks_js_1.InternalHooksSchema,
    })
        .strict()
        .optional(),
    web: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        heartbeatSeconds: zod_1.z.number().int().positive().optional(),
        reconnect: zod_1.z
            .object({
            initialMs: zod_1.z.number().positive().optional(),
            maxMs: zod_1.z.number().positive().optional(),
            factor: zod_1.z.number().positive().optional(),
            jitter: zod_1.z.number().min(0).max(1).optional(),
            maxAttempts: zod_1.z.number().int().min(0).optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    channels: zod_schema_providers_js_1.ChannelsSchema,
    discovery: zod_1.z
        .object({
        wideArea: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            domain: zod_1.z.string().optional(),
        })
            .strict()
            .optional(),
        mdns: zod_1.z
            .object({
            mode: zod_1.z.enum(["off", "minimal", "full"]).optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    canvasHost: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        root: zod_1.z.string().optional(),
        port: zod_1.z.number().int().positive().optional(),
        liveReload: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    talk: TalkSchema.optional(),
    gateway: zod_1.z
        .object({
        port: zod_1.z.number().int().positive().optional(),
        mode: zod_1.z.union([zod_1.z.literal("local"), zod_1.z.literal("remote")]).optional(),
        bind: zod_1.z
            .union([
            zod_1.z.literal("auto"),
            zod_1.z.literal("lan"),
            zod_1.z.literal("loopback"),
            zod_1.z.literal("custom"),
            zod_1.z.literal("tailnet"),
        ])
            .optional(),
        customBindHost: zod_1.z.string().optional(),
        controlUi: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            basePath: zod_1.z.string().optional(),
            root: zod_1.z.string().optional(),
            embedSandbox: zod_1.z
                .union([zod_1.z.literal("strict"), zod_1.z.literal("scripts"), zod_1.z.literal("trusted")])
                .optional(),
            allowExternalEmbedUrls: zod_1.z.boolean().optional(),
            allowedOrigins: zod_1.z.array(zod_1.z.string()).optional(),
            dangerouslyAllowHostHeaderOriginFallback: zod_1.z.boolean().optional(),
            allowInsecureAuth: zod_1.z.boolean().optional(),
            dangerouslyDisableDeviceAuth: zod_1.z.boolean().optional(),
        })
            .strict()
            .optional(),
        auth: zod_1.z
            .object({
            mode: zod_1.z
                .union([
                zod_1.z.literal("none"),
                zod_1.z.literal("token"),
                zod_1.z.literal("password"),
                zod_1.z.literal("trusted-proxy"),
            ])
                .optional(),
            token: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
            password: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
            allowTailscale: zod_1.z.boolean().optional(),
            rateLimit: zod_1.z
                .object({
                maxAttempts: zod_1.z.number().optional(),
                windowMs: zod_1.z.number().optional(),
                lockoutMs: zod_1.z.number().optional(),
                exemptLoopback: zod_1.z.boolean().optional(),
            })
                .strict()
                .optional(),
            trustedProxy: zod_1.z
                .object({
                userHeader: zod_1.z.string().min(1, "userHeader is required for trusted-proxy mode"),
                requiredHeaders: zod_1.z.array(zod_1.z.string()).optional(),
                allowUsers: zod_1.z.array(zod_1.z.string()).optional(),
            })
                .strict()
                .optional(),
        })
            .strict()
            .optional(),
        trustedProxies: zod_1.z.array(zod_1.z.string()).optional(),
        allowRealIpFallback: zod_1.z.boolean().optional(),
        tools: zod_1.z
            .object({
            deny: zod_1.z.array(zod_1.z.string()).optional(),
            allow: zod_1.z.array(zod_1.z.string()).optional(),
        })
            .strict()
            .optional(),
        webchat: zod_1.z
            .object({
            chatHistoryMaxChars: zod_1.z.number().int().positive().max(500000).optional(),
        })
            .strict()
            .optional(),
        channelHealthCheckMinutes: zod_1.z.number().int().min(0).optional(),
        channelStaleEventThresholdMinutes: zod_1.z.number().int().min(1).optional(),
        channelMaxRestartsPerHour: zod_1.z.number().int().min(1).optional(),
        tailscale: zod_1.z
            .object({
            mode: zod_1.z.union([zod_1.z.literal("off"), zod_1.z.literal("serve"), zod_1.z.literal("funnel")]).optional(),
            resetOnExit: zod_1.z.boolean().optional(),
        })
            .strict()
            .optional(),
        remote: zod_1.z
            .object({
            url: zod_1.z.string().optional(),
            transport: zod_1.z.union([zod_1.z.literal("ssh"), zod_1.z.literal("direct")]).optional(),
            token: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
            password: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
            tlsFingerprint: zod_1.z.string().optional(),
            sshTarget: zod_1.z.string().optional(),
            sshIdentity: zod_1.z.string().optional(),
        })
            .strict()
            .optional(),
        reload: zod_1.z
            .object({
            mode: zod_1.z
                .union([
                zod_1.z.literal("off"),
                zod_1.z.literal("restart"),
                zod_1.z.literal("hot"),
                zod_1.z.literal("hybrid"),
            ])
                .optional(),
            debounceMs: zod_1.z.number().int().min(0).optional(),
            deferralTimeoutMs: zod_1.z.number().int().min(0).optional(),
        })
            .strict()
            .optional(),
        tls: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            autoGenerate: zod_1.z.boolean().optional(),
            certPath: zod_1.z.string().optional(),
            keyPath: zod_1.z.string().optional(),
            caPath: zod_1.z.string().optional(),
        })
            .optional(),
        http: zod_1.z
            .object({
            endpoints: zod_1.z
                .object({
                chatCompletions: zod_1.z
                    .object({
                    enabled: zod_1.z.boolean().optional(),
                    maxBodyBytes: zod_1.z.number().int().positive().optional(),
                    maxImageParts: zod_1.z.number().int().nonnegative().optional(),
                    maxTotalImageBytes: zod_1.z.number().int().positive().optional(),
                    images: zod_1.z
                        .object({
                        ...ResponsesEndpointUrlFetchShape,
                    })
                        .strict()
                        .optional(),
                })
                    .strict()
                    .optional(),
                responses: zod_1.z
                    .object({
                    enabled: zod_1.z.boolean().optional(),
                    maxBodyBytes: zod_1.z.number().int().positive().optional(),
                    maxUrlParts: zod_1.z.number().int().nonnegative().optional(),
                    files: zod_1.z
                        .object({
                        ...ResponsesEndpointUrlFetchShape,
                        maxChars: zod_1.z.number().int().positive().optional(),
                        pdf: zod_1.z
                            .object({
                            maxPages: zod_1.z.number().int().positive().optional(),
                            maxPixels: zod_1.z.number().int().positive().optional(),
                            minTextChars: zod_1.z.number().int().nonnegative().optional(),
                        })
                            .strict()
                            .optional(),
                    })
                        .strict()
                        .optional(),
                    images: zod_1.z
                        .object({
                        ...ResponsesEndpointUrlFetchShape,
                    })
                        .strict()
                        .optional(),
                })
                    .strict()
                    .optional(),
            })
                .strict()
                .optional(),
            securityHeaders: zod_1.z
                .object({
                strictTransportSecurity: zod_1.z.union([zod_1.z.string(), zod_1.z.literal(false)]).optional(),
            })
                .strict()
                .optional(),
        })
            .strict()
            .optional(),
        push: zod_1.z
            .object({
            apns: zod_1.z
                .object({
                relay: zod_1.z
                    .object({
                    baseUrl: zod_1.z.string().optional(),
                    timeoutMs: zod_1.z.number().int().positive().optional(),
                })
                    .strict()
                    .optional(),
            })
                .strict()
                .optional(),
        })
            .strict()
            .optional(),
        nodes: zod_1.z
            .object({
            browser: zod_1.z
                .object({
                mode: zod_1.z
                    .union([zod_1.z.literal("auto"), zod_1.z.literal("manual"), zod_1.z.literal("off")])
                    .optional(),
                node: zod_1.z.string().optional(),
            })
                .strict()
                .optional(),
            allowCommands: zod_1.z.array(zod_1.z.string()).optional(),
            denyCommands: zod_1.z.array(zod_1.z.string()).optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .superRefine((gateway, ctx) => {
        const effectiveHealthCheckMinutes = gateway.channelHealthCheckMinutes ?? 5;
        if (gateway.channelStaleEventThresholdMinutes != null &&
            effectiveHealthCheckMinutes !== 0 &&
            gateway.channelStaleEventThresholdMinutes < effectiveHealthCheckMinutes) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["channelStaleEventThresholdMinutes"],
                message: "channelStaleEventThresholdMinutes should be >= channelHealthCheckMinutes to avoid delayed stale detection",
            });
        }
    })
        .optional(),
    memory: MemorySchema,
    mcp: McpConfigSchema,
    skills: zod_1.z
        .object({
        allowBundled: zod_1.z.array(zod_1.z.string()).optional(),
        load: zod_1.z
            .object({
            extraDirs: zod_1.z.array(zod_1.z.string()).optional(),
            watch: zod_1.z.boolean().optional(),
            watchDebounceMs: zod_1.z.number().int().min(0).optional(),
        })
            .strict()
            .optional(),
        install: zod_1.z
            .object({
            preferBrew: zod_1.z.boolean().optional(),
            nodeManager: zod_1.z
                .union([zod_1.z.literal("npm"), zod_1.z.literal("pnpm"), zod_1.z.literal("yarn"), zod_1.z.literal("bun")])
                .optional(),
        })
            .strict()
            .optional(),
        limits: zod_1.z
            .object({
            maxCandidatesPerRoot: zod_1.z.number().int().min(1).optional(),
            maxSkillsLoadedPerSource: zod_1.z.number().int().min(1).optional(),
            maxSkillsInPrompt: zod_1.z.number().int().min(0).optional(),
            maxSkillsPromptChars: zod_1.z.number().int().min(0).optional(),
            maxSkillFileBytes: zod_1.z.number().int().min(0).optional(),
        })
            .strict()
            .optional(),
        entries: zod_1.z.record(zod_1.z.string(), SkillEntrySchema).optional(),
    })
        .strict()
        .optional(),
    plugins: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        allow: zod_1.z.array(zod_1.z.string()).optional(),
        deny: zod_1.z.array(zod_1.z.string()).optional(),
        load: zod_1.z
            .object({
            paths: zod_1.z.array(zod_1.z.string()).optional(),
        })
            .strict()
            .optional(),
        slots: zod_1.z
            .object({
            memory: zod_1.z.string().optional(),
            contextEngine: zod_1.z.string().optional(),
        })
            .strict()
            .optional(),
        entries: zod_1.z.record(zod_1.z.string(), PluginEntrySchema).optional(),
        installs: zod_1.z
            .record(zod_1.z.string(), zod_1.z
            .object({
            ...zod_schema_installs_js_1.PluginInstallRecordShape,
        })
            .strict())
            .optional(),
    })
        .strict()
        .optional(),
})
    .strict()
    .superRefine((cfg, ctx) => {
    const agents = cfg.agents?.list ?? [];
    if (agents.length === 0) {
        return;
    }
    const agentIds = new Set(agents.map((agent) => agent.id));
    const broadcast = cfg.broadcast;
    if (!broadcast) {
        return;
    }
    for (const [peerId, ids] of Object.entries(broadcast)) {
        if (peerId === "strategy") {
            continue;
        }
        if (!Array.isArray(ids)) {
            continue;
        }
        for (let idx = 0; idx < ids.length; idx += 1) {
            const agentId = ids[idx];
            if (!agentIds.has(agentId)) {
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    path: ["broadcast", peerId, idx],
                    message: `Unknown agent id "${agentId}" (not in agents.list).`,
                });
            }
        }
    }
});
