"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WhatsAppConfigSchema = exports.WhatsAppAccountSchema = void 0;
const zod_1 = require("zod");
const string_normalization_js_1 = require("../shared/string-normalization.js");
const zod_schema_agent_runtime_js_1 = require("./zod-schema.agent-runtime.js");
const zod_schema_channels_js_1 = require("./zod-schema.channels.js");
const zod_schema_core_js_1 = require("./zod-schema.core.js");
const ToolPolicyBySenderSchema = zod_1.z.record(zod_1.z.string(), zod_schema_agent_runtime_js_1.ToolPolicySchema).optional();
const WhatsAppGroupEntrySchema = zod_1.z
    .object({
    requireMention: zod_1.z.boolean().optional(),
    tools: zod_schema_agent_runtime_js_1.ToolPolicySchema,
    toolsBySender: ToolPolicyBySenderSchema,
})
    .strict()
    .optional();
const WhatsAppGroupsSchema = zod_1.z.record(zod_1.z.string(), WhatsAppGroupEntrySchema).optional();
const WhatsAppAckReactionSchema = zod_1.z
    .object({
    emoji: zod_1.z.string().optional(),
    direct: zod_1.z.boolean().optional().default(true),
    group: zod_1.z.enum(["always", "mentions", "never"]).optional().default("mentions"),
})
    .strict()
    .optional();
const WhatsAppSharedSchema = zod_1.z.object({
    enabled: zod_1.z.boolean().optional(),
    capabilities: zod_1.z.array(zod_1.z.string()).optional(),
    markdown: zod_schema_core_js_1.MarkdownConfigSchema,
    configWrites: zod_1.z.boolean().optional(),
    sendReadReceipts: zod_1.z.boolean().optional(),
    messagePrefix: zod_1.z.string().optional(),
    responsePrefix: zod_1.z.string().optional(),
    dmPolicy: zod_schema_core_js_1.DmPolicySchema.optional().default("pairing"),
    selfChatMode: zod_1.z.boolean().optional(),
    allowFrom: zod_1.z.array(zod_1.z.string()).optional(),
    defaultTo: zod_1.z.string().optional(),
    groupAllowFrom: zod_1.z.array(zod_1.z.string()).optional(),
    groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional().default("allowlist"),
    contextVisibility: zod_schema_core_js_1.ContextVisibilityModeSchema.optional(),
    historyLimit: zod_1.z.number().int().min(0).optional(),
    dmHistoryLimit: zod_1.z.number().int().min(0).optional(),
    dms: zod_1.z.record(zod_1.z.string(), zod_schema_core_js_1.DmConfigSchema.optional()).optional(),
    textChunkLimit: zod_1.z.number().int().positive().optional(),
    chunkMode: zod_1.z.enum(["length", "newline"]).optional(),
    blockStreaming: zod_1.z.boolean().optional(),
    blockStreamingCoalesce: zod_schema_core_js_1.BlockStreamingCoalesceSchema.optional(),
    groups: WhatsAppGroupsSchema,
    ackReaction: WhatsAppAckReactionSchema,
    reactionLevel: zod_1.z.enum(["off", "ack", "minimal", "extensive"]).optional(),
    debounceMs: zod_1.z.number().int().nonnegative().optional().default(0),
    heartbeat: zod_schema_channels_js_1.ChannelHeartbeatVisibilitySchema,
    healthMonitor: zod_schema_channels_js_1.ChannelHealthMonitorSchema,
});
function enforceOpenDmPolicyAllowFromStar(params) {
    if (params.dmPolicy !== "open") {
        return;
    }
    const allow = (0, string_normalization_js_1.normalizeStringEntries)(Array.isArray(params.allowFrom) ? params.allowFrom : []);
    if (allow.includes("*")) {
        return;
    }
    params.ctx.addIssue({
        code: zod_1.z.ZodIssueCode.custom,
        path: params.path ?? ["allowFrom"],
        message: params.message,
    });
}
function enforceAllowlistDmPolicyAllowFrom(params) {
    if (params.dmPolicy !== "allowlist") {
        return;
    }
    const allow = (0, string_normalization_js_1.normalizeStringEntries)(Array.isArray(params.allowFrom) ? params.allowFrom : []);
    if (allow.length > 0) {
        return;
    }
    params.ctx.addIssue({
        code: zod_1.z.ZodIssueCode.custom,
        path: params.path ?? ["allowFrom"],
        message: params.message,
    });
}
exports.WhatsAppAccountSchema = WhatsAppSharedSchema.extend({
    name: zod_1.z.string().optional(),
    enabled: zod_1.z.boolean().optional(),
    /** Override auth directory for this WhatsApp account (Baileys multi-file auth state). */
    authDir: zod_1.z.string().optional(),
    mediaMaxMb: zod_1.z.number().int().positive().optional(),
}).strict();
exports.WhatsAppConfigSchema = WhatsAppSharedSchema.extend({
    accounts: zod_1.z.record(zod_1.z.string(), exports.WhatsAppAccountSchema.optional()).optional(),
    defaultAccount: zod_1.z.string().optional(),
    mediaMaxMb: zod_1.z.number().int().positive().optional().default(50),
    actions: zod_1.z
        .object({
        reactions: zod_1.z.boolean().optional(),
        sendMessage: zod_1.z.boolean().optional(),
        polls: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
})
    .strict()
    .superRefine((value, ctx) => {
    enforceOpenDmPolicyAllowFromStar({
        dmPolicy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        message: 'channels.whatsapp.dmPolicy="open" requires channels.whatsapp.allowFrom to include "*"',
    });
    enforceAllowlistDmPolicyAllowFrom({
        dmPolicy: value.dmPolicy,
        allowFrom: value.allowFrom,
        ctx,
        message: 'channels.whatsapp.dmPolicy="allowlist" requires channels.whatsapp.allowFrom to contain at least one sender ID',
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
        enforceOpenDmPolicyAllowFromStar({
            dmPolicy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.whatsapp.accounts.*.dmPolicy="open" requires channels.whatsapp.accounts.*.allowFrom (or channels.whatsapp.allowFrom) to include "*"',
        });
        enforceAllowlistDmPolicyAllowFrom({
            dmPolicy: effectivePolicy,
            allowFrom: effectiveAllowFrom,
            ctx,
            path: ["accounts", accountId, "allowFrom"],
            message: 'channels.whatsapp.accounts.*.dmPolicy="allowlist" requires channels.whatsapp.accounts.*.allowFrom (or channels.whatsapp.allowFrom) to contain at least one sender ID',
        });
    }
});
