"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentDefaultsSchema = void 0;
const zod_1 = require("zod");
const agent_timeout_defaults_js_1 = require("./agent-timeout-defaults.js");
const byte_size_js_1 = require("./byte-size.js");
const zod_schema_agent_runtime_js_1 = require("./zod-schema.agent-runtime.js");
const zod_schema_core_js_1 = require("./zod-schema.core.js");
exports.AgentDefaultsSchema = zod_1.z
    .object({
    /** Global default provider params applied to all models before per-model and per-agent overrides. */
    params: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()).optional(),
    embeddedHarness: zod_schema_agent_runtime_js_1.AgentEmbeddedHarnessSchema,
    model: zod_schema_agent_runtime_js_1.AgentModelSchema.optional(),
    imageModel: zod_schema_agent_runtime_js_1.AgentModelSchema.optional(),
    imageGenerationModel: zod_schema_agent_runtime_js_1.AgentModelSchema.optional(),
    videoGenerationModel: zod_schema_agent_runtime_js_1.AgentModelSchema.optional(),
    musicGenerationModel: zod_schema_agent_runtime_js_1.AgentModelSchema.optional(),
    mediaGenerationAutoProviderFallback: zod_1.z.boolean().optional(),
    pdfModel: zod_schema_agent_runtime_js_1.AgentModelSchema.optional(),
    pdfMaxBytesMb: zod_1.z.number().positive().optional(),
    pdfMaxPages: zod_1.z.number().int().positive().optional(),
    models: zod_1.z
        .record(zod_1.z.string(), zod_1.z
        .object({
        alias: zod_1.z.string().optional(),
        /** Provider-specific API parameters (e.g., GLM-4.7 thinking mode). */
        params: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()).optional(),
        /** Enable streaming for this model (default: true, false for Ollama to avoid SDK issue #1205). */
        streaming: zod_1.z.boolean().optional(),
    })
        .strict())
        .optional(),
    workspace: zod_1.z.string().optional(),
    skills: zod_1.z.array(zod_1.z.string()).optional(),
    repoRoot: zod_1.z.string().optional(),
    systemPromptOverride: zod_1.z.string().optional(),
    skipBootstrap: zod_1.z.boolean().optional(),
    contextInjection: zod_1.z.union([zod_1.z.literal("always"), zod_1.z.literal("continuation-skip")]).optional(),
    bootstrapMaxChars: zod_1.z.number().int().positive().optional(),
    bootstrapTotalMaxChars: zod_1.z.number().int().positive().optional(),
    experimental: zod_1.z
        .object({
        localModelLean: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    bootstrapPromptTruncationWarning: zod_1.z
        .union([zod_1.z.literal("off"), zod_1.z.literal("once"), zod_1.z.literal("always")])
        .optional(),
    userTimezone: zod_1.z.string().optional(),
    startupContext: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        applyOn: zod_1.z.array(zod_1.z.union([zod_1.z.literal("new"), zod_1.z.literal("reset")])).optional(),
        dailyMemoryDays: zod_1.z.number().int().min(1).max(14).optional(),
        maxFileBytes: zod_1.z
            .number()
            .int()
            .min(1)
            .max(64 * 1024)
            .optional(),
        maxFileChars: zod_1.z.number().int().min(1).max(10000).optional(),
        maxTotalChars: zod_1.z.number().int().min(1).max(50000).optional(),
    })
        .strict()
        .optional(),
    contextLimits: zod_schema_agent_runtime_js_1.AgentContextLimitsSchema,
    timeFormat: zod_1.z.union([zod_1.z.literal("auto"), zod_1.z.literal("12"), zod_1.z.literal("24")]).optional(),
    envelopeTimezone: zod_1.z.string().optional(),
    envelopeTimestamp: zod_1.z.union([zod_1.z.literal("on"), zod_1.z.literal("off")]).optional(),
    envelopeElapsed: zod_1.z.union([zod_1.z.literal("on"), zod_1.z.literal("off")]).optional(),
    contextTokens: zod_1.z.number().int().positive().optional(),
    cliBackends: zod_1.z.record(zod_1.z.string(), zod_schema_core_js_1.CliBackendSchema).optional(),
    memorySearch: zod_schema_agent_runtime_js_1.MemorySearchSchema,
    contextPruning: zod_1.z
        .object({
        mode: zod_1.z.union([zod_1.z.literal("off"), zod_1.z.literal("cache-ttl")]).optional(),
        ttl: zod_1.z.string().optional(),
        keepLastAssistants: zod_1.z.number().int().nonnegative().optional(),
        softTrimRatio: zod_1.z.number().min(0).max(1).optional(),
        hardClearRatio: zod_1.z.number().min(0).max(1).optional(),
        minPrunableToolChars: zod_1.z.number().int().nonnegative().optional(),
        tools: zod_1.z
            .object({
            allow: zod_1.z.array(zod_1.z.string()).optional(),
            deny: zod_1.z.array(zod_1.z.string()).optional(),
        })
            .strict()
            .optional(),
        softTrim: zod_1.z
            .object({
            maxChars: zod_1.z.number().int().nonnegative().optional(),
            headChars: zod_1.z.number().int().nonnegative().optional(),
            tailChars: zod_1.z.number().int().nonnegative().optional(),
        })
            .strict()
            .optional(),
        hardClear: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            placeholder: zod_1.z.string().optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    llm: zod_1.z
        .object({
        idleTimeoutSeconds: zod_1.z
            .number()
            .int()
            .nonnegative()
            .optional()
            .describe(`Idle timeout for LLM streaming responses in seconds. If no token is received within this time, the request is aborted. Set to 0 to disable. Default: ${agent_timeout_defaults_js_1.DEFAULT_LLM_IDLE_TIMEOUT_SECONDS} seconds.`),
    })
        .strict()
        .optional(),
    compaction: zod_1.z
        .object({
        mode: zod_1.z.union([zod_1.z.literal("default"), zod_1.z.literal("safeguard")]).optional(),
        provider: zod_1.z.string().optional(),
        reserveTokens: zod_1.z.number().int().nonnegative().optional(),
        keepRecentTokens: zod_1.z.number().int().positive().optional(),
        reserveTokensFloor: zod_1.z.number().int().nonnegative().optional(),
        maxHistoryShare: zod_1.z.number().min(0.1).max(0.9).optional(),
        customInstructions: zod_1.z.string().optional(),
        identifierPolicy: zod_1.z
            .union([zod_1.z.literal("strict"), zod_1.z.literal("off"), zod_1.z.literal("custom")])
            .optional(),
        identifierInstructions: zod_1.z.string().optional(),
        recentTurnsPreserve: zod_1.z.number().int().min(0).max(12).optional(),
        qualityGuard: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            maxRetries: zod_1.z.number().int().nonnegative().optional(),
        })
            .strict()
            .optional(),
        postIndexSync: zod_1.z.enum(["off", "async", "await"]).optional(),
        postCompactionSections: zod_1.z.array(zod_1.z.string()).optional(),
        model: zod_1.z.string().optional(),
        timeoutSeconds: zod_1.z.number().int().positive().optional(),
        memoryFlush: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            softThresholdTokens: zod_1.z.number().int().nonnegative().optional(),
            forceFlushTranscriptBytes: zod_1.z
                .union([
                zod_1.z.number().int().nonnegative(),
                zod_1.z
                    .string()
                    .refine(byte_size_js_1.isValidNonNegativeByteSizeString, "Expected byte size string like 2mb"),
            ])
                .optional(),
            prompt: zod_1.z.string().optional(),
            systemPrompt: zod_1.z.string().optional(),
        })
            .strict()
            .optional(),
        notifyUser: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    embeddedPi: zod_1.z
        .object({
        projectSettingsPolicy: zod_1.z
            .union([zod_1.z.literal("trusted"), zod_1.z.literal("sanitize"), zod_1.z.literal("ignore")])
            .optional(),
        executionContract: zod_1.z.union([zod_1.z.literal("default"), zod_1.z.literal("strict-agentic")]).optional(),
    })
        .strict()
        .optional(),
    thinkingDefault: zod_1.z
        .union([
        zod_1.z.literal("off"),
        zod_1.z.literal("minimal"),
        zod_1.z.literal("low"),
        zod_1.z.literal("medium"),
        zod_1.z.literal("high"),
        zod_1.z.literal("xhigh"),
        zod_1.z.literal("adaptive"),
    ])
        .optional(),
    verboseDefault: zod_1.z.union([zod_1.z.literal("off"), zod_1.z.literal("on"), zod_1.z.literal("full")]).optional(),
    elevatedDefault: zod_1.z
        .union([zod_1.z.literal("off"), zod_1.z.literal("on"), zod_1.z.literal("ask"), zod_1.z.literal("full")])
        .optional(),
    blockStreamingDefault: zod_1.z.union([zod_1.z.literal("off"), zod_1.z.literal("on")]).optional(),
    blockStreamingBreak: zod_1.z.union([zod_1.z.literal("text_end"), zod_1.z.literal("message_end")]).optional(),
    blockStreamingChunk: zod_schema_core_js_1.BlockStreamingChunkSchema.optional(),
    blockStreamingCoalesce: zod_schema_core_js_1.BlockStreamingCoalesceSchema.optional(),
    humanDelay: zod_schema_core_js_1.HumanDelaySchema.optional(),
    timeoutSeconds: zod_1.z.number().int().positive().optional(),
    mediaMaxMb: zod_1.z.number().positive().optional(),
    imageMaxDimensionPx: zod_1.z.number().int().positive().optional(),
    typingIntervalSeconds: zod_1.z.number().int().positive().optional(),
    typingMode: zod_schema_core_js_1.TypingModeSchema.optional(),
    heartbeat: zod_schema_agent_runtime_js_1.HeartbeatSchema,
    maxConcurrent: zod_1.z.number().int().positive().optional(),
    subagents: zod_1.z
        .object({
        allowAgents: zod_1.z.array(zod_1.z.string()).optional(),
        maxConcurrent: zod_1.z.number().int().positive().optional(),
        maxSpawnDepth: zod_1.z
            .number()
            .int()
            .min(1)
            .max(5)
            .optional()
            .describe("Maximum nesting depth for sub-agent spawning. 1 = no nesting (default), 2 = sub-agents can spawn sub-sub-agents."),
        maxChildrenPerAgent: zod_1.z
            .number()
            .int()
            .min(1)
            .max(20)
            .optional()
            .describe("Maximum number of active children a single agent session can spawn (default: 5)."),
        archiveAfterMinutes: zod_1.z.number().int().min(0).optional(),
        model: zod_schema_agent_runtime_js_1.AgentModelSchema.optional(),
        thinking: zod_1.z.string().optional(),
        runTimeoutSeconds: zod_1.z.number().int().min(0).optional(),
        announceTimeoutMs: zod_1.z.number().int().positive().optional(),
        requireAgentId: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    sandbox: zod_schema_agent_runtime_js_1.AgentSandboxSchema,
})
    .strict()
    .optional();
