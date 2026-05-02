"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CommandsSchema = exports.MessagesSchema = exports.SessionSchema = exports.SessionSendPolicySchema = void 0;
const zod_1 = require("zod");
const parse_bytes_js_1 = require("../cli/parse-bytes.js");
const parse_duration_js_1 = require("../cli/parse-duration.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const zod_schema_agent_runtime_js_1 = require("./zod-schema.agent-runtime.js");
const zod_schema_allowdeny_js_1 = require("./zod-schema.allowdeny.js");
const zod_schema_core_js_1 = require("./zod-schema.core.js");
const zod_schema_sensitive_js_1 = require("./zod-schema.sensitive.js");
const SessionResetConfigSchema = zod_1.z
    .object({
    mode: zod_1.z.union([zod_1.z.literal("daily"), zod_1.z.literal("idle")]).optional(),
    atHour: zod_1.z.number().int().min(0).max(23).optional(),
    idleMinutes: zod_1.z.number().int().positive().optional(),
})
    .strict();
exports.SessionSendPolicySchema = (0, zod_schema_allowdeny_js_1.createAllowDenyChannelRulesSchema)();
exports.SessionSchema = zod_1.z
    .object({
    scope: zod_1.z.union([zod_1.z.literal("per-sender"), zod_1.z.literal("global")]).optional(),
    dmScope: zod_1.z
        .union([
        zod_1.z.literal("main"),
        zod_1.z.literal("per-peer"),
        zod_1.z.literal("per-channel-peer"),
        zod_1.z.literal("per-account-channel-peer"),
    ])
        .optional(),
    identityLinks: zod_1.z.record(zod_1.z.string(), zod_1.z.array(zod_1.z.string())).optional(),
    resetTriggers: zod_1.z.array(zod_1.z.string()).optional(),
    idleMinutes: zod_1.z.number().int().positive().optional(),
    reset: SessionResetConfigSchema.optional(),
    resetByType: zod_1.z
        .object({
        direct: SessionResetConfigSchema.optional(),
        /** @deprecated Use `direct` instead. Kept for backward compatibility. */
        dm: SessionResetConfigSchema.optional(),
        group: SessionResetConfigSchema.optional(),
        thread: SessionResetConfigSchema.optional(),
    })
        .strict()
        .optional(),
    resetByChannel: zod_1.z.record(zod_1.z.string(), SessionResetConfigSchema).optional(),
    store: zod_1.z.string().optional(),
    typingIntervalSeconds: zod_1.z.number().int().positive().optional(),
    typingMode: zod_schema_core_js_1.TypingModeSchema.optional(),
    parentForkMaxTokens: zod_1.z.number().int().nonnegative().optional(),
    mainKey: zod_1.z.string().optional(),
    sendPolicy: exports.SessionSendPolicySchema.optional(),
    agentToAgent: zod_1.z
        .object({
        maxPingPongTurns: zod_1.z.number().int().min(0).max(5).optional(),
    })
        .strict()
        .optional(),
    threadBindings: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        idleHours: zod_1.z.number().nonnegative().optional(),
        maxAgeHours: zod_1.z.number().nonnegative().optional(),
    })
        .strict()
        .optional(),
    maintenance: zod_1.z
        .object({
        mode: zod_1.z.enum(["enforce", "warn"]).optional(),
        pruneAfter: zod_1.z.union([zod_1.z.string(), zod_1.z.number()]).optional(),
        /** @deprecated Use pruneAfter instead. */
        pruneDays: zod_1.z.number().int().positive().optional(),
        maxEntries: zod_1.z.number().int().positive().optional(),
        rotateBytes: zod_1.z.union([zod_1.z.string(), zod_1.z.number()]).optional(),
        resetArchiveRetention: zod_1.z.union([zod_1.z.string(), zod_1.z.number(), zod_1.z.literal(false)]).optional(),
        maxDiskBytes: zod_1.z.union([zod_1.z.string(), zod_1.z.number()]).optional(),
        highWaterBytes: zod_1.z.union([zod_1.z.string(), zod_1.z.number()]).optional(),
    })
        .strict()
        .superRefine((val, ctx) => {
        if (val.pruneAfter !== undefined) {
            try {
                (0, parse_duration_js_1.parseDurationMs)((0, string_coerce_js_1.normalizeStringifiedOptionalString)(val.pruneAfter) ?? "", {
                    defaultUnit: "d",
                });
            }
            catch {
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    path: ["pruneAfter"],
                    message: "invalid duration (use ms, s, m, h, d)",
                });
            }
        }
        if (val.rotateBytes !== undefined) {
            try {
                (0, parse_bytes_js_1.parseByteSize)((0, string_coerce_js_1.normalizeStringifiedOptionalString)(val.rotateBytes) ?? "", {
                    defaultUnit: "b",
                });
            }
            catch {
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    path: ["rotateBytes"],
                    message: "invalid size (use b, kb, mb, gb, tb)",
                });
            }
        }
        if (val.resetArchiveRetention !== undefined && val.resetArchiveRetention !== false) {
            try {
                (0, parse_duration_js_1.parseDurationMs)((0, string_coerce_js_1.normalizeStringifiedOptionalString)(val.resetArchiveRetention) ?? "", {
                    defaultUnit: "d",
                });
            }
            catch {
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    path: ["resetArchiveRetention"],
                    message: "invalid duration (use ms, s, m, h, d)",
                });
            }
        }
        if (val.maxDiskBytes !== undefined) {
            try {
                (0, parse_bytes_js_1.parseByteSize)((0, string_coerce_js_1.normalizeStringifiedOptionalString)(val.maxDiskBytes) ?? "", {
                    defaultUnit: "b",
                });
            }
            catch {
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    path: ["maxDiskBytes"],
                    message: "invalid size (use b, kb, mb, gb, tb)",
                });
            }
        }
        if (val.highWaterBytes !== undefined) {
            try {
                (0, parse_bytes_js_1.parseByteSize)((0, string_coerce_js_1.normalizeStringifiedOptionalString)(val.highWaterBytes) ?? "", {
                    defaultUnit: "b",
                });
            }
            catch {
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    path: ["highWaterBytes"],
                    message: "invalid size (use b, kb, mb, gb, tb)",
                });
            }
        }
    })
        .optional(),
})
    .strict()
    .optional();
exports.MessagesSchema = zod_1.z
    .object({
    messagePrefix: zod_1.z.string().optional(),
    responsePrefix: zod_1.z.string().optional(),
    groupChat: zod_schema_core_js_1.GroupChatSchema,
    queue: zod_schema_core_js_1.QueueSchema,
    inbound: zod_schema_core_js_1.InboundDebounceSchema,
    ackReaction: zod_1.z.string().optional(),
    ackReactionScope: zod_1.z
        .enum(["group-mentions", "group-all", "direct", "all", "off", "none"])
        .optional(),
    removeAckAfterReply: zod_1.z.boolean().optional(),
    statusReactions: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        emojis: zod_1.z
            .object({
            thinking: zod_1.z.string().optional(),
            tool: zod_1.z.string().optional(),
            coding: zod_1.z.string().optional(),
            web: zod_1.z.string().optional(),
            done: zod_1.z.string().optional(),
            error: zod_1.z.string().optional(),
            stallSoft: zod_1.z.string().optional(),
            stallHard: zod_1.z.string().optional(),
            compacting: zod_1.z.string().optional(),
        })
            .strict()
            .optional(),
        timing: zod_1.z
            .object({
            debounceMs: zod_1.z.number().int().min(0).optional(),
            stallSoftMs: zod_1.z.number().int().min(0).optional(),
            stallHardMs: zod_1.z.number().int().min(0).optional(),
            doneHoldMs: zod_1.z.number().int().min(0).optional(),
            errorHoldMs: zod_1.z.number().int().min(0).optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    suppressToolErrors: zod_1.z.boolean().optional(),
    tts: zod_schema_core_js_1.TtsConfigSchema,
})
    .strict()
    .optional();
exports.CommandsSchema = zod_1.z
    .object({
    native: zod_schema_core_js_1.NativeCommandsSettingSchema.optional().default("auto"),
    nativeSkills: zod_schema_core_js_1.NativeCommandsSettingSchema.optional().default("auto"),
    text: zod_1.z.boolean().optional(),
    bash: zod_1.z.boolean().optional(),
    bashForegroundMs: zod_1.z.number().int().min(0).max(30000).optional(),
    config: zod_1.z.boolean().optional(),
    mcp: zod_1.z.boolean().optional(),
    plugins: zod_1.z.boolean().optional(),
    debug: zod_1.z.boolean().optional(),
    restart: zod_1.z.boolean().optional().default(true),
    useAccessGroups: zod_1.z.boolean().optional(),
    ownerAllowFrom: zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])).optional(),
    ownerDisplay: zod_1.z.enum(["raw", "hash"]).optional().default("raw"),
    ownerDisplaySecret: zod_1.z.string().optional().register(zod_schema_sensitive_js_1.sensitive),
    allowFrom: zod_schema_agent_runtime_js_1.ElevatedAllowFromSchema.optional(),
})
    .strict()
    .optional()
    .default(() => ({ native: "auto", nativeSkills: "auto", restart: true, ownerDisplay: "raw" }));
