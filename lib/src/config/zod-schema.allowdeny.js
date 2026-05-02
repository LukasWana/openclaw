"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAllowDenyChannelRulesSchema = createAllowDenyChannelRulesSchema;
const zod_1 = require("zod");
const AllowDenyActionSchema = zod_1.z.union([zod_1.z.literal("allow"), zod_1.z.literal("deny")]);
const AllowDenyChatTypeSchema = zod_1.z
    .union([
    zod_1.z.literal("direct"),
    zod_1.z.literal("group"),
    zod_1.z.literal("channel"),
    /** @deprecated Use `direct` instead. Kept for backward compatibility. */
    zod_1.z.literal("dm"),
])
    .optional();
function createAllowDenyChannelRulesSchema() {
    return zod_1.z
        .object({
        default: AllowDenyActionSchema.optional(),
        rules: zod_1.z
            .array(zod_1.z
            .object({
            action: AllowDenyActionSchema,
            match: zod_1.z
                .object({
                channel: zod_1.z.string().optional(),
                chatType: AllowDenyChatTypeSchema,
                keyPrefix: zod_1.z.string().optional(),
                rawKeyPrefix: zod_1.z.string().optional(),
            })
                .strict()
                .optional(),
        })
            .strict())
            .optional(),
    })
        .strict()
        .optional();
}
