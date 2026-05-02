"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AudioSchema = exports.BroadcastSchema = exports.BroadcastStrategySchema = exports.BindingsSchema = exports.AgentsSchema = void 0;
const zod_1 = require("zod");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const zod_schema_agent_defaults_js_1 = require("./zod-schema.agent-defaults.js");
const zod_schema_agent_runtime_js_1 = require("./zod-schema.agent-runtime.js");
const zod_schema_core_js_1 = require("./zod-schema.core.js");
exports.AgentsSchema = zod_1.z
    .object({
    defaults: zod_1.z.lazy(() => zod_schema_agent_defaults_js_1.AgentDefaultsSchema).optional(),
    list: zod_1.z.array(zod_schema_agent_runtime_js_1.AgentEntrySchema).optional(),
})
    .strict()
    .optional();
const BindingMatchSchema = zod_1.z
    .object({
    channel: zod_1.z.string(),
    accountId: zod_1.z.string().optional(),
    peer: zod_1.z
        .object({
        kind: zod_1.z.union([
            zod_1.z.literal("direct"),
            zod_1.z.literal("group"),
            zod_1.z.literal("channel"),
            /** @deprecated Use `direct` instead. Kept for backward compatibility. */
            zod_1.z.literal("dm"),
        ]),
        id: zod_1.z.string(),
    })
        .strict()
        .optional(),
    guildId: zod_1.z.string().optional(),
    teamId: zod_1.z.string().optional(),
    roles: zod_1.z.array(zod_1.z.string()).optional(),
})
    .strict();
const RouteBindingSchema = zod_1.z
    .object({
    type: zod_1.z.literal("route").optional(),
    agentId: zod_1.z.string(),
    comment: zod_1.z.string().optional(),
    match: BindingMatchSchema,
})
    .strict();
const AcpBindingSchema = zod_1.z
    .object({
    type: zod_1.z.literal("acp"),
    agentId: zod_1.z.string(),
    comment: zod_1.z.string().optional(),
    match: BindingMatchSchema,
    acp: zod_1.z
        .object({
        mode: zod_1.z.enum(["persistent", "oneshot"]).optional(),
        label: zod_1.z.string().optional(),
        cwd: zod_1.z.string().optional(),
        backend: zod_1.z.string().optional(),
    })
        .strict()
        .optional(),
})
    .strict()
    .superRefine((value, ctx) => {
    const peerId = (0, string_coerce_js_1.normalizeOptionalString)(value.match.peer?.id) ?? "";
    if (!peerId) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["match", "peer"],
            message: "ACP bindings require match.peer.id to target a concrete conversation.",
        });
        return;
    }
});
exports.BindingsSchema = zod_1.z.array(zod_1.z.union([RouteBindingSchema, AcpBindingSchema])).optional();
exports.BroadcastStrategySchema = zod_1.z.enum(["parallel", "sequential"]);
exports.BroadcastSchema = zod_1.z
    .object({
    strategy: exports.BroadcastStrategySchema.optional(),
})
    .catchall(zod_1.z.array(zod_1.z.string()))
    .optional();
exports.AudioSchema = zod_1.z
    .object({
    transcription: zod_schema_core_js_1.TranscribeAudioSchema,
})
    .strict()
    .optional();
