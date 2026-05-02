"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LinkModelSchema = exports.ToolsMediaSchema = exports.ToolsMediaUnderstandingSchema = exports.MediaUnderstandingModelSchema = exports.MediaUnderstandingAttachmentsSchema = exports.MediaUnderstandingCapabilitiesSchema = exports.MediaUnderstandingScopeSchema = exports.ExecutableTokenSchema = exports.HexColorSchema = exports.TranscribeAudioSchema = exports.InboundDebounceSchema = exports.QueueSchema = exports.DebounceMsBySurfaceSchema = exports.QueueModeBySurfaceSchema = exports.RetryConfigSchema = exports.MSTeamsReplyStyleSchema = exports.requireAllowlistAllowFrom = exports.requireOpenAllowFrom = exports.normalizeAllowFrom = exports.CliBackendSchema = exports.HumanDelaySchema = exports.TtsConfigSchema = exports.TtsAutoSchema = exports.TtsModeSchema = exports.TtsProviderSchema = exports.MarkdownConfigSchema = exports.MarkdownTableModeSchema = exports.BlockStreamingChunkSchema = exports.ReplyRuntimeConfigSchemaShape = exports.BlockStreamingCoalesceSchema = exports.ContextVisibilityModeSchema = exports.DmPolicySchema = exports.GroupPolicySchema = exports.TypingModeSchema = exports.ReplyToModeSchema = exports.QueueDropSchema = exports.QueueModeSchema = exports.IdentitySchema = exports.DmConfigSchema = exports.GroupChatSchema = exports.ModelsConfigSchema = exports.BedrockDiscoverySchema = exports.ModelProviderSchema = exports.ModelDefinitionSchema = exports.ModelCompatSchema = exports.ModelApiSchema = exports.SecretsConfigSchema = exports.SecretProviderSchema = exports.SecretInputSchema = exports.SecretRefSchema = void 0;
exports.ProviderCommandsSchema = exports.NativeCommandsSettingSchema = exports.ToolsLinksSchema = void 0;
const node_path_1 = __importDefault(require("node:path"));
const zod_1 = require("zod");
const exec_safety_js_1 = require("../infra/exec-safety.js");
const ref_contract_js_1 = require("../secrets/ref-contract.js");
const string_normalization_js_1 = require("../shared/string-normalization.js");
const types_models_js_1 = require("./types.models.js");
const zod_schema_allowdeny_js_1 = require("./zod-schema.allowdeny.js");
const zod_schema_sensitive_js_1 = require("./zod-schema.sensitive.js");
const ENV_SECRET_REF_ID_PATTERN = /^[A-Z][A-Z0-9_]{0,127}$/;
const SECRET_PROVIDER_ALIAS_PATTERN = /^[a-z][a-z0-9_-]{0,63}$/;
const WINDOWS_ABS_PATH_PATTERN = /^[A-Za-z]:[\\/]/;
const WINDOWS_UNC_PATH_PATTERN = /^\\\\[^\\]+\\[^\\]+/;
function isAbsolutePath(value) {
    return (node_path_1.default.isAbsolute(value) ||
        WINDOWS_ABS_PATH_PATTERN.test(value) ||
        WINDOWS_UNC_PATH_PATTERN.test(value));
}
const EnvSecretRefSchema = zod_1.z
    .object({
    source: zod_1.z.literal("env"),
    provider: zod_1.z
        .string()
        .regex(SECRET_PROVIDER_ALIAS_PATTERN, 'Secret reference provider must match /^[a-z][a-z0-9_-]{0,63}$/ (example: "default").'),
    id: zod_1.z
        .string()
        .regex(ENV_SECRET_REF_ID_PATTERN, 'Env secret reference id must match /^[A-Z][A-Z0-9_]{0,127}$/ (example: "OPENAI_API_KEY").'),
})
    .strict();
const FileSecretRefSchema = zod_1.z
    .object({
    source: zod_1.z.literal("file"),
    provider: zod_1.z
        .string()
        .regex(SECRET_PROVIDER_ALIAS_PATTERN, 'Secret reference provider must match /^[a-z][a-z0-9_-]{0,63}$/ (example: "default").'),
    id: zod_1.z
        .string()
        .refine(ref_contract_js_1.isValidFileSecretRefId, 'File secret reference id must be an absolute JSON pointer (example: "/providers/openai/apiKey"), or "value" for singleValue mode.'),
})
    .strict();
const ExecSecretRefSchema = zod_1.z
    .object({
    source: zod_1.z.literal("exec"),
    provider: zod_1.z
        .string()
        .regex(SECRET_PROVIDER_ALIAS_PATTERN, 'Secret reference provider must match /^[a-z][a-z0-9_-]{0,63}$/ (example: "default").'),
    id: zod_1.z.string().refine(ref_contract_js_1.isValidExecSecretRefId, (0, ref_contract_js_1.formatExecSecretRefIdValidationMessage)()),
})
    .strict();
exports.SecretRefSchema = zod_1.z.discriminatedUnion("source", [
    EnvSecretRefSchema,
    FileSecretRefSchema,
    ExecSecretRefSchema,
]);
exports.SecretInputSchema = zod_1.z.union([zod_1.z.string(), exports.SecretRefSchema]);
const SecretsEnvProviderSchema = zod_1.z
    .object({
    source: zod_1.z.literal("env"),
    allowlist: zod_1.z.array(zod_1.z.string().regex(ENV_SECRET_REF_ID_PATTERN)).max(256).optional(),
})
    .strict();
const SecretsFileProviderSchema = zod_1.z
    .object({
    source: zod_1.z.literal("file"),
    path: zod_1.z.string().min(1),
    mode: zod_1.z.union([zod_1.z.literal("singleValue"), zod_1.z.literal("json")]).optional(),
    timeoutMs: zod_1.z.number().int().positive().max(120000).optional(),
    maxBytes: zod_1.z
        .number()
        .int()
        .positive()
        .max(20 * 1024 * 1024)
        .optional(),
})
    .strict();
const SecretsExecProviderSchema = zod_1.z
    .object({
    source: zod_1.z.literal("exec"),
    command: zod_1.z
        .string()
        .min(1)
        .refine((value) => (0, exec_safety_js_1.isSafeExecutableValue)(value), "secrets.providers.*.command is unsafe.")
        .refine((value) => isAbsolutePath(value), "secrets.providers.*.command must be an absolute path."),
    args: zod_1.z.array(zod_1.z.string().max(1024)).max(128).optional(),
    timeoutMs: zod_1.z.number().int().positive().max(120000).optional(),
    noOutputTimeoutMs: zod_1.z.number().int().positive().max(120000).optional(),
    maxOutputBytes: zod_1.z
        .number()
        .int()
        .positive()
        .max(20 * 1024 * 1024)
        .optional(),
    jsonOnly: zod_1.z.boolean().optional(),
    env: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).optional(),
    passEnv: zod_1.z.array(zod_1.z.string().regex(ENV_SECRET_REF_ID_PATTERN)).max(128).optional(),
    trustedDirs: zod_1.z
        .array(zod_1.z
        .string()
        .min(1)
        .refine((value) => isAbsolutePath(value), "trustedDirs entries must be absolute paths."))
        .max(64)
        .optional(),
    allowInsecurePath: zod_1.z.boolean().optional(),
    allowSymlinkCommand: zod_1.z.boolean().optional(),
})
    .strict();
exports.SecretProviderSchema = zod_1.z.discriminatedUnion("source", [
    SecretsEnvProviderSchema,
    SecretsFileProviderSchema,
    SecretsExecProviderSchema,
]);
exports.SecretsConfigSchema = zod_1.z
    .object({
    providers: zod_1.z
        .object({
    // Keep this as a record so users can define multiple providers per source.
    })
        .catchall(exports.SecretProviderSchema)
        .optional(),
    defaults: zod_1.z
        .object({
        env: zod_1.z.string().regex(SECRET_PROVIDER_ALIAS_PATTERN).optional(),
        file: zod_1.z.string().regex(SECRET_PROVIDER_ALIAS_PATTERN).optional(),
        exec: zod_1.z.string().regex(SECRET_PROVIDER_ALIAS_PATTERN).optional(),
    })
        .strict()
        .optional(),
    resolution: zod_1.z
        .object({
        maxProviderConcurrency: zod_1.z.number().int().positive().max(16).optional(),
        maxRefsPerProvider: zod_1.z.number().int().positive().max(4096).optional(),
        maxBatchBytes: zod_1.z
            .number()
            .int()
            .positive()
            .max(5 * 1024 * 1024)
            .optional(),
    })
        .strict()
        .optional(),
})
    .strict()
    .optional();
exports.ModelApiSchema = zod_1.z.enum(types_models_js_1.MODEL_APIS);
exports.ModelCompatSchema = zod_1.z
    .object({
    supportsStore: zod_1.z.boolean().optional(),
    supportsPromptCacheKey: zod_1.z.boolean().optional(),
    supportsDeveloperRole: zod_1.z.boolean().optional(),
    supportsReasoningEffort: zod_1.z.boolean().optional(),
    supportsUsageInStreaming: zod_1.z.boolean().optional(),
    supportsTools: zod_1.z.boolean().optional(),
    supportsStrictMode: zod_1.z.boolean().optional(),
    requiresStringContent: zod_1.z.boolean().optional(),
    maxTokensField: zod_1.z
        .union([zod_1.z.literal("max_completion_tokens"), zod_1.z.literal("max_tokens")])
        .optional(),
    thinkingFormat: zod_1.z
        .union([
        zod_1.z.literal("openai"),
        zod_1.z.literal("openrouter"),
        zod_1.z.literal("zai"),
        zod_1.z.literal("qwen"),
        zod_1.z.literal("qwen-chat-template"),
    ])
        .optional(),
    requiresToolResultName: zod_1.z.boolean().optional(),
    requiresAssistantAfterToolResult: zod_1.z.boolean().optional(),
    requiresThinkingAsText: zod_1.z.boolean().optional(),
    toolSchemaProfile: zod_1.z.string().optional(),
    unsupportedToolSchemaKeywords: zod_1.z.array(zod_1.z.string().min(1)).optional(),
    nativeWebSearchTool: zod_1.z.boolean().optional(),
    toolCallArgumentsEncoding: zod_1.z.string().optional(),
    requiresMistralToolIds: zod_1.z.boolean().optional(),
    requiresOpenAiAnthropicToolPayload: zod_1.z.boolean().optional(),
})
    .strict()
    .optional();
const ConfiguredProviderRequestTlsSchema = zod_1.z
    .object({
    ca: exports.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    cert: exports.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    key: exports.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    passphrase: exports.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    serverName: zod_1.z.string().optional(),
    insecureSkipVerify: zod_1.z.boolean().optional(),
})
    .strict()
    .optional();
const ConfiguredProviderRequestAuthSchema = zod_1.z
    .union([
    zod_1.z
        .object({
        mode: zod_1.z.literal("provider-default"),
    })
        .strict(),
    zod_1.z
        .object({
        mode: zod_1.z.literal("authorization-bearer"),
        token: exports.SecretInputSchema.register(zod_schema_sensitive_js_1.sensitive),
    })
        .strict(),
    zod_1.z
        .object({
        mode: zod_1.z.literal("header"),
        headerName: zod_1.z.string().min(1),
        value: exports.SecretInputSchema.register(zod_schema_sensitive_js_1.sensitive),
        prefix: zod_1.z.string().optional(),
    })
        .strict(),
])
    .optional();
const ConfiguredProviderRequestProxySchema = zod_1.z
    .union([
    zod_1.z
        .object({
        mode: zod_1.z.literal("env-proxy"),
        tls: ConfiguredProviderRequestTlsSchema,
    })
        .strict(),
    zod_1.z
        .object({
        mode: zod_1.z.literal("explicit-proxy"),
        url: zod_1.z.string().min(1),
        tls: ConfiguredProviderRequestTlsSchema,
    })
        .strict(),
])
    .optional();
const ConfiguredProviderRequestFields = {
    headers: zod_1.z.record(zod_1.z.string(), exports.SecretInputSchema.register(zod_schema_sensitive_js_1.sensitive)).optional(),
    auth: ConfiguredProviderRequestAuthSchema,
    proxy: ConfiguredProviderRequestProxySchema,
    tls: ConfiguredProviderRequestTlsSchema,
};
const ConfiguredProviderRequestSchema = zod_1.z
    .object(ConfiguredProviderRequestFields)
    .strict()
    .optional();
const ConfiguredModelProviderRequestSchema = zod_1.z
    .object({
    ...ConfiguredProviderRequestFields,
    allowPrivateNetwork: zod_1.z.boolean().optional(),
})
    .strict()
    .optional();
exports.ModelDefinitionSchema = zod_1.z
    .object({
    id: zod_1.z.string().min(1),
    name: zod_1.z.string().min(1),
    api: exports.ModelApiSchema.optional(),
    reasoning: zod_1.z.boolean().optional(),
    input: zod_1.z.array(zod_1.z.union([zod_1.z.literal("text"), zod_1.z.literal("image")])).optional(),
    cost: zod_1.z
        .object({
        input: zod_1.z.number().optional(),
        output: zod_1.z.number().optional(),
        cacheRead: zod_1.z.number().optional(),
        cacheWrite: zod_1.z.number().optional(),
    })
        .strict()
        .optional(),
    contextWindow: zod_1.z.number().positive().optional(),
    contextTokens: zod_1.z.number().int().positive().optional(),
    maxTokens: zod_1.z.number().positive().optional(),
    headers: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).optional(),
    compat: exports.ModelCompatSchema,
})
    .strict();
exports.ModelProviderSchema = zod_1.z
    .object({
    baseUrl: zod_1.z.string().min(1),
    apiKey: exports.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    auth: zod_1.z
        .union([zod_1.z.literal("api-key"), zod_1.z.literal("aws-sdk"), zod_1.z.literal("oauth"), zod_1.z.literal("token")])
        .optional(),
    api: exports.ModelApiSchema.optional(),
    injectNumCtxForOpenAICompat: zod_1.z.boolean().optional(),
    headers: zod_1.z.record(zod_1.z.string(), exports.SecretInputSchema.register(zod_schema_sensitive_js_1.sensitive)).optional(),
    authHeader: zod_1.z.boolean().optional(),
    request: ConfiguredModelProviderRequestSchema,
    models: zod_1.z.array(exports.ModelDefinitionSchema),
})
    .strict();
exports.BedrockDiscoverySchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    region: zod_1.z.string().optional(),
    providerFilter: zod_1.z.array(zod_1.z.string()).optional(),
    refreshInterval: zod_1.z.number().int().nonnegative().optional(),
    defaultContextWindow: zod_1.z.number().int().positive().optional(),
    defaultMaxTokens: zod_1.z.number().int().positive().optional(),
})
    .strict()
    .optional();
exports.ModelsConfigSchema = zod_1.z
    .object({
    mode: zod_1.z.union([zod_1.z.literal("merge"), zod_1.z.literal("replace")]).optional(),
    providers: zod_1.z.record(zod_1.z.string(), exports.ModelProviderSchema).optional(),
})
    .strict()
    .optional();
exports.GroupChatSchema = zod_1.z
    .object({
    mentionPatterns: zod_1.z.array(zod_1.z.string()).optional(),
    historyLimit: zod_1.z.number().int().positive().optional(),
})
    .strict()
    .optional();
exports.DmConfigSchema = zod_1.z
    .object({
    historyLimit: zod_1.z.number().int().min(0).optional(),
})
    .strict();
exports.IdentitySchema = zod_1.z
    .object({
    name: zod_1.z.string().optional(),
    theme: zod_1.z.string().optional(),
    emoji: zod_1.z.string().optional(),
    avatar: zod_1.z.string().optional(),
})
    .strict()
    .optional();
exports.QueueModeSchema = zod_1.z.union([
    zod_1.z.literal("steer"),
    zod_1.z.literal("followup"),
    zod_1.z.literal("collect"),
    zod_1.z.literal("steer-backlog"),
    zod_1.z.literal("steer+backlog"),
    zod_1.z.literal("queue"),
    zod_1.z.literal("interrupt"),
]);
exports.QueueDropSchema = zod_1.z.union([
    zod_1.z.literal("old"),
    zod_1.z.literal("new"),
    zod_1.z.literal("summarize"),
]);
exports.ReplyToModeSchema = zod_1.z.union([
    zod_1.z.literal("off"),
    zod_1.z.literal("first"),
    zod_1.z.literal("all"),
    zod_1.z.literal("batched"),
]);
exports.TypingModeSchema = zod_1.z.union([
    zod_1.z.literal("never"),
    zod_1.z.literal("instant"),
    zod_1.z.literal("thinking"),
    zod_1.z.literal("message"),
]);
// GroupPolicySchema: controls how group messages are handled
// Used with .default("allowlist").optional() pattern:
//   - .optional() allows field omission in input config
//   - .default("allowlist") ensures runtime always resolves to "allowlist" if not provided
exports.GroupPolicySchema = zod_1.z.enum(["open", "disabled", "allowlist"]);
exports.DmPolicySchema = zod_1.z.enum(["pairing", "allowlist", "open", "disabled"]);
exports.ContextVisibilityModeSchema = zod_1.z.enum(["all", "allowlist", "allowlist_quote"]);
exports.BlockStreamingCoalesceSchema = zod_1.z
    .object({
    minChars: zod_1.z.number().int().positive().optional(),
    maxChars: zod_1.z.number().int().positive().optional(),
    idleMs: zod_1.z.number().int().nonnegative().optional(),
})
    .strict();
exports.ReplyRuntimeConfigSchemaShape = {
    historyLimit: zod_1.z.number().int().min(0).optional(),
    dmHistoryLimit: zod_1.z.number().int().min(0).optional(),
    contextVisibility: exports.ContextVisibilityModeSchema.optional(),
    dms: zod_1.z.record(zod_1.z.string(), exports.DmConfigSchema.optional()).optional(),
    textChunkLimit: zod_1.z.number().int().positive().optional(),
    chunkMode: zod_1.z.enum(["length", "newline"]).optional(),
    blockStreaming: zod_1.z.boolean().optional(),
    blockStreamingCoalesce: exports.BlockStreamingCoalesceSchema.optional(),
    responsePrefix: zod_1.z.string().optional(),
    mediaMaxMb: zod_1.z.number().positive().optional(),
};
exports.BlockStreamingChunkSchema = zod_1.z
    .object({
    minChars: zod_1.z.number().int().positive().optional(),
    maxChars: zod_1.z.number().int().positive().optional(),
    breakPreference: zod_1.z
        .union([zod_1.z.literal("paragraph"), zod_1.z.literal("newline"), zod_1.z.literal("sentence")])
        .optional(),
})
    .strict();
exports.MarkdownTableModeSchema = zod_1.z.enum(["off", "bullets", "code", "block"]);
exports.MarkdownConfigSchema = zod_1.z
    .object({
    tables: exports.MarkdownTableModeSchema.optional(),
})
    .strict()
    .optional();
exports.TtsProviderSchema = zod_1.z.string().min(1);
exports.TtsModeSchema = zod_1.z.enum(["final", "all"]);
exports.TtsAutoSchema = zod_1.z.enum(["off", "always", "inbound", "tagged"]);
const TtsProviderConfigSchema = zod_1.z
    .object({
    apiKey: exports.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
})
    .catchall(zod_1.z.union([
    zod_1.z.string(),
    zod_1.z.number(),
    zod_1.z.boolean(),
    zod_1.z.null(),
    zod_1.z.array(zod_1.z.unknown()),
    zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()),
]));
exports.TtsConfigSchema = zod_1.z
    .object({
    auto: exports.TtsAutoSchema.optional(),
    enabled: zod_1.z.boolean().optional(),
    mode: exports.TtsModeSchema.optional(),
    provider: exports.TtsProviderSchema.optional(),
    summaryModel: zod_1.z.string().optional(),
    modelOverrides: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        allowText: zod_1.z.boolean().optional(),
        allowProvider: zod_1.z.boolean().optional(),
        allowVoice: zod_1.z.boolean().optional(),
        allowModelId: zod_1.z.boolean().optional(),
        allowVoiceSettings: zod_1.z.boolean().optional(),
        allowNormalization: zod_1.z.boolean().optional(),
        allowSeed: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    providers: zod_1.z.record(zod_1.z.string(), TtsProviderConfigSchema).optional(),
    prefsPath: zod_1.z.string().optional(),
    maxTextLength: zod_1.z.number().int().min(1).optional(),
    timeoutMs: zod_1.z.number().int().min(1000).max(120000).optional(),
})
    .strict()
    .optional();
exports.HumanDelaySchema = zod_1.z
    .object({
    mode: zod_1.z.union([zod_1.z.literal("off"), zod_1.z.literal("natural"), zod_1.z.literal("custom")]).optional(),
    minMs: zod_1.z.number().int().nonnegative().optional(),
    maxMs: zod_1.z.number().int().nonnegative().optional(),
})
    .strict();
const CliBackendWatchdogModeSchema = zod_1.z
    .object({
    noOutputTimeoutMs: zod_1.z.number().int().min(1000).optional(),
    noOutputTimeoutRatio: zod_1.z.number().min(0.05).max(0.95).optional(),
    minMs: zod_1.z.number().int().min(1000).optional(),
    maxMs: zod_1.z.number().int().min(1000).optional(),
})
    .strict()
    .optional();
exports.CliBackendSchema = zod_1.z
    .object({
    command: zod_1.z.string(),
    args: zod_1.z.array(zod_1.z.string()).optional(),
    output: zod_1.z.union([zod_1.z.literal("json"), zod_1.z.literal("text"), zod_1.z.literal("jsonl")]).optional(),
    resumeOutput: zod_1.z.union([zod_1.z.literal("json"), zod_1.z.literal("text"), zod_1.z.literal("jsonl")]).optional(),
    jsonlDialect: zod_1.z.literal("claude-stream-json").optional(),
    input: zod_1.z.union([zod_1.z.literal("arg"), zod_1.z.literal("stdin")]).optional(),
    maxPromptArgChars: zod_1.z.number().int().positive().optional(),
    env: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).optional(),
    clearEnv: zod_1.z.array(zod_1.z.string()).optional(),
    modelArg: zod_1.z.string().optional(),
    modelAliases: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).optional(),
    sessionArg: zod_1.z.string().optional(),
    sessionArgs: zod_1.z.array(zod_1.z.string()).optional(),
    resumeArgs: zod_1.z.array(zod_1.z.string()).optional(),
    sessionMode: zod_1.z
        .union([zod_1.z.literal("always"), zod_1.z.literal("existing"), zod_1.z.literal("none")])
        .optional(),
    sessionIdFields: zod_1.z.array(zod_1.z.string()).optional(),
    systemPromptArg: zod_1.z.string().optional(),
    systemPromptFileConfigArg: zod_1.z.string().optional(),
    systemPromptFileConfigKey: zod_1.z.string().optional(),
    systemPromptMode: zod_1.z.union([zod_1.z.literal("append"), zod_1.z.literal("replace")]).optional(),
    systemPromptWhen: zod_1.z
        .union([zod_1.z.literal("first"), zod_1.z.literal("always"), zod_1.z.literal("never")])
        .optional(),
    imageArg: zod_1.z.string().optional(),
    imageMode: zod_1.z.union([zod_1.z.literal("repeat"), zod_1.z.literal("list")]).optional(),
    imagePathScope: zod_1.z.union([zod_1.z.literal("temp"), zod_1.z.literal("workspace")]).optional(),
    serialize: zod_1.z.boolean().optional(),
    reliability: zod_1.z
        .object({
        watchdog: zod_1.z
            .object({
            fresh: CliBackendWatchdogModeSchema,
            resume: CliBackendWatchdogModeSchema,
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
})
    .strict();
const normalizeAllowFrom = (values) => (0, string_normalization_js_1.normalizeStringEntries)(values);
exports.normalizeAllowFrom = normalizeAllowFrom;
const requireOpenAllowFrom = (params) => {
    if (params.policy !== "open") {
        return;
    }
    const allow = (0, exports.normalizeAllowFrom)(params.allowFrom);
    if (allow.includes("*")) {
        return;
    }
    params.ctx.addIssue({
        code: zod_1.z.ZodIssueCode.custom,
        path: params.path,
        message: params.message,
    });
};
exports.requireOpenAllowFrom = requireOpenAllowFrom;
/**
 * Validate that dmPolicy="allowlist" has a non-empty allowFrom array.
 * Without this, all DMs are silently dropped because the allowlist is empty
 * and no senders can match.
 */
const requireAllowlistAllowFrom = (params) => {
    if (params.policy !== "allowlist") {
        return;
    }
    const allow = (0, exports.normalizeAllowFrom)(params.allowFrom);
    if (allow.length > 0) {
        return;
    }
    params.ctx.addIssue({
        code: zod_1.z.ZodIssueCode.custom,
        path: params.path,
        message: params.message,
    });
};
exports.requireAllowlistAllowFrom = requireAllowlistAllowFrom;
exports.MSTeamsReplyStyleSchema = zod_1.z.enum(["thread", "top-level"]);
exports.RetryConfigSchema = zod_1.z
    .object({
    attempts: zod_1.z.number().int().min(1).optional(),
    minDelayMs: zod_1.z.number().int().min(0).optional(),
    maxDelayMs: zod_1.z.number().int().min(0).optional(),
    jitter: zod_1.z.number().min(0).max(1).optional(),
})
    .strict()
    .optional();
exports.QueueModeBySurfaceSchema = zod_1.z
    .object({
    whatsapp: exports.QueueModeSchema.optional(),
    telegram: exports.QueueModeSchema.optional(),
    discord: exports.QueueModeSchema.optional(),
    irc: exports.QueueModeSchema.optional(),
    slack: exports.QueueModeSchema.optional(),
    mattermost: exports.QueueModeSchema.optional(),
    signal: exports.QueueModeSchema.optional(),
    imessage: exports.QueueModeSchema.optional(),
    msteams: exports.QueueModeSchema.optional(),
    webchat: exports.QueueModeSchema.optional(),
})
    .strict()
    .optional();
exports.DebounceMsBySurfaceSchema = zod_1.z
    .record(zod_1.z.string(), zod_1.z.number().int().nonnegative())
    .optional();
exports.QueueSchema = zod_1.z
    .object({
    mode: exports.QueueModeSchema.optional(),
    byChannel: exports.QueueModeBySurfaceSchema,
    debounceMs: zod_1.z.number().int().nonnegative().optional(),
    debounceMsByChannel: exports.DebounceMsBySurfaceSchema,
    cap: zod_1.z.number().int().positive().optional(),
    drop: exports.QueueDropSchema.optional(),
})
    .strict()
    .optional();
exports.InboundDebounceSchema = zod_1.z
    .object({
    debounceMs: zod_1.z.number().int().nonnegative().optional(),
    byChannel: exports.DebounceMsBySurfaceSchema,
})
    .strict()
    .optional();
exports.TranscribeAudioSchema = zod_1.z
    .object({
    command: zod_1.z.array(zod_1.z.string()).superRefine((value, ctx) => {
        const executable = value[0];
        if (!(0, exec_safety_js_1.isSafeExecutableValue)(executable)) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: [0],
                message: "expected safe executable name or path",
            });
        }
    }),
    timeoutSeconds: zod_1.z.number().int().positive().optional(),
})
    .strict()
    .optional();
exports.HexColorSchema = zod_1.z.string().regex(/^#?[0-9a-fA-F]{6}$/, "expected hex color (RRGGBB)");
exports.ExecutableTokenSchema = zod_1.z
    .string()
    .refine(exec_safety_js_1.isSafeExecutableValue, "expected safe executable name or path");
exports.MediaUnderstandingScopeSchema = (0, zod_schema_allowdeny_js_1.createAllowDenyChannelRulesSchema)();
exports.MediaUnderstandingCapabilitiesSchema = zod_1.z
    .array(zod_1.z.union([zod_1.z.literal("image"), zod_1.z.literal("audio"), zod_1.z.literal("video")]))
    .optional();
exports.MediaUnderstandingAttachmentsSchema = zod_1.z
    .object({
    mode: zod_1.z.union([zod_1.z.literal("first"), zod_1.z.literal("all")]).optional(),
    maxAttachments: zod_1.z.number().int().positive().optional(),
    prefer: zod_1.z
        .union([zod_1.z.literal("first"), zod_1.z.literal("last"), zod_1.z.literal("path"), zod_1.z.literal("url")])
        .optional(),
})
    .strict()
    .optional();
const DeepgramAudioSchema = zod_1.z
    .object({
    detectLanguage: zod_1.z.boolean().optional(),
    punctuate: zod_1.z.boolean().optional(),
    smartFormat: zod_1.z.boolean().optional(),
})
    .strict()
    .optional();
const ProviderOptionValueSchema = zod_1.z.union([zod_1.z.string(), zod_1.z.number(), zod_1.z.boolean()]);
const ProviderOptionsSchema = zod_1.z
    .record(zod_1.z.string(), zod_1.z.record(zod_1.z.string(), ProviderOptionValueSchema))
    .optional();
const MediaUnderstandingRuntimeFields = {
    prompt: zod_1.z.string().optional(),
    timeoutSeconds: zod_1.z.number().int().positive().optional(),
    language: zod_1.z.string().optional(),
    providerOptions: ProviderOptionsSchema,
    deepgram: DeepgramAudioSchema,
    baseUrl: zod_1.z.string().optional(),
    headers: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).optional(),
    request: ConfiguredProviderRequestSchema,
};
exports.MediaUnderstandingModelSchema = zod_1.z
    .object({
    provider: zod_1.z.string().optional(),
    model: zod_1.z.string().optional(),
    capabilities: exports.MediaUnderstandingCapabilitiesSchema,
    type: zod_1.z.union([zod_1.z.literal("provider"), zod_1.z.literal("cli")]).optional(),
    command: zod_1.z.string().optional(),
    args: zod_1.z.array(zod_1.z.string()).optional(),
    maxChars: zod_1.z.number().int().positive().optional(),
    maxBytes: zod_1.z.number().int().positive().optional(),
    ...MediaUnderstandingRuntimeFields,
    profile: zod_1.z.string().optional(),
    preferredProfile: zod_1.z.string().optional(),
})
    .strict()
    .optional();
exports.ToolsMediaUnderstandingSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    scope: exports.MediaUnderstandingScopeSchema,
    maxBytes: zod_1.z.number().int().positive().optional(),
    maxChars: zod_1.z.number().int().positive().optional(),
    ...MediaUnderstandingRuntimeFields,
    attachments: exports.MediaUnderstandingAttachmentsSchema,
    models: zod_1.z.array(exports.MediaUnderstandingModelSchema).optional(),
    echoTranscript: zod_1.z.boolean().optional(),
    echoFormat: zod_1.z.string().optional(),
})
    .strict()
    .optional();
exports.ToolsMediaSchema = zod_1.z
    .object({
    models: zod_1.z.array(exports.MediaUnderstandingModelSchema).optional(),
    concurrency: zod_1.z.number().int().positive().optional(),
    asyncCompletion: zod_1.z
        .object({
        directSend: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    image: exports.ToolsMediaUnderstandingSchema.optional(),
    audio: exports.ToolsMediaUnderstandingSchema.optional(),
    video: exports.ToolsMediaUnderstandingSchema.optional(),
})
    .strict()
    .optional();
exports.LinkModelSchema = zod_1.z
    .object({
    type: zod_1.z.literal("cli").optional(),
    command: zod_1.z.string().min(1),
    args: zod_1.z.array(zod_1.z.string()).optional(),
    timeoutSeconds: zod_1.z.number().int().positive().optional(),
})
    .strict();
exports.ToolsLinksSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    scope: exports.MediaUnderstandingScopeSchema,
    maxLinks: zod_1.z.number().int().positive().optional(),
    timeoutSeconds: zod_1.z.number().int().positive().optional(),
    models: zod_1.z.array(exports.LinkModelSchema).optional(),
})
    .strict()
    .optional();
exports.NativeCommandsSettingSchema = zod_1.z.union([zod_1.z.boolean(), zod_1.z.literal("auto")]);
exports.ProviderCommandsSchema = zod_1.z
    .object({
    native: exports.NativeCommandsSettingSchema.optional(),
    nativeSkills: exports.NativeCommandsSettingSchema.optional(),
})
    .strict()
    .optional();
