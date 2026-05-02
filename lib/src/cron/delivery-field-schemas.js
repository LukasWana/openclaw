"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TimeoutSecondsFieldSchema = exports.DeliveryThreadIdFieldSchema = exports.TrimmedNonEmptyStringFieldSchema = exports.LowercaseNonEmptyStringFieldSchema = exports.DeliveryModeFieldSchema = void 0;
exports.parseDeliveryInput = parseDeliveryInput;
exports.parseOptionalField = parseOptionalField;
const zod_1 = require("zod");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const trimStringPreprocess = (value) => (typeof value === "string" ? value.trim() : value);
const trimLowercaseStringPreprocess = (value) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value) ?? value;
exports.DeliveryModeFieldSchema = zod_1.z
    .preprocess(trimLowercaseStringPreprocess, zod_1.z.enum(["deliver", "announce", "none", "webhook"]))
    .transform((value) => (value === "deliver" ? "announce" : value));
exports.LowercaseNonEmptyStringFieldSchema = zod_1.z.preprocess(trimLowercaseStringPreprocess, zod_1.z.string().min(1));
exports.TrimmedNonEmptyStringFieldSchema = zod_1.z.preprocess(trimStringPreprocess, zod_1.z.string().min(1));
exports.DeliveryThreadIdFieldSchema = zod_1.z.union([
    exports.TrimmedNonEmptyStringFieldSchema,
    zod_1.z.number().finite(),
]);
exports.TimeoutSecondsFieldSchema = zod_1.z
    .number()
    .finite()
    .transform((value) => Math.max(0, value));
function parseDeliveryInput(input) {
    return {
        mode: parseOptionalField(exports.DeliveryModeFieldSchema, input.mode),
        channel: parseOptionalField(exports.LowercaseNonEmptyStringFieldSchema, input.channel),
        to: parseOptionalField(exports.TrimmedNonEmptyStringFieldSchema, input.to),
        threadId: parseOptionalField(exports.DeliveryThreadIdFieldSchema, input.threadId),
        accountId: parseOptionalField(exports.TrimmedNonEmptyStringFieldSchema, input.accountId),
    };
}
function parseOptionalField(schema, value) {
    const parsed = schema.safeParse(value);
    return parsed.success ? parsed.data : undefined;
}
