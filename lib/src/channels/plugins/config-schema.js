"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AllowFromListSchema = exports.AllowFromEntrySchema = void 0;
exports.buildNestedDmConfigSchema = buildNestedDmConfigSchema;
exports.buildCatchallMultiAccountChannelSchema = buildCatchallMultiAccountChannelSchema;
exports.buildChannelConfigSchema = buildChannelConfigSchema;
exports.emptyChannelConfigSchema = emptyChannelConfigSchema;
const zod_1 = require("zod");
const zod_schema_core_js_1 = require("../../config/zod-schema.core.js");
exports.AllowFromEntrySchema = zod_1.z.union([zod_1.z.string(), zod_1.z.number()]);
exports.AllowFromListSchema = zod_1.z.array(exports.AllowFromEntrySchema).optional();
function buildNestedDmConfigSchema(extraShape) {
    const baseShape = {
        enabled: zod_1.z.boolean().optional(),
        policy: zod_schema_core_js_1.DmPolicySchema.optional(),
        allowFrom: exports.AllowFromListSchema,
    };
    return zod_1.z.object(extraShape ? { ...baseShape, ...extraShape } : baseShape).optional();
}
function buildCatchallMultiAccountChannelSchema(accountSchema) {
    return accountSchema.extend({
        accounts: zod_1.z.object({}).catchall(accountSchema).optional(),
        defaultAccount: zod_1.z.string().optional(),
    });
}
function cloneRuntimeIssue(issue) {
    const record = issue && typeof issue === "object" ? issue : {};
    const path = Array.isArray(record.path)
        ? record.path.filter((segment) => {
            const kind = typeof segment;
            return kind === "string" || kind === "number";
        })
        : undefined;
    return {
        ...record,
        ...(path ? { path } : {}),
    };
}
function safeParseRuntimeSchema(schema, value) {
    const result = schema.safeParse(value);
    if (result.success) {
        return {
            success: true,
            data: result.data,
        };
    }
    return {
        success: false,
        issues: result.error.issues.map((issue) => cloneRuntimeIssue(issue)),
    };
}
function buildChannelConfigSchema(schema, options) {
    const schemaWithJson = schema;
    if (typeof schemaWithJson.toJSONSchema === "function") {
        return {
            schema: schemaWithJson.toJSONSchema({
                target: "draft-07",
                unrepresentable: "any",
            }),
            ...(options?.uiHints ? { uiHints: options.uiHints } : {}),
            runtime: {
                safeParse: (value) => safeParseRuntimeSchema(schema, value),
            },
        };
    }
    // Compatibility fallback for plugins built against Zod v3 schemas,
    // where `.toJSONSchema()` is unavailable.
    return {
        schema: {
            type: "object",
            additionalProperties: true,
        },
        ...(options?.uiHints ? { uiHints: options.uiHints } : {}),
        runtime: {
            safeParse: (value) => safeParseRuntimeSchema(schema, value),
        },
    };
}
function emptyChannelConfigSchema() {
    return {
        schema: {
            type: "object",
            additionalProperties: false,
            properties: {},
        },
        runtime: {
            safeParse(value) {
                if (value === undefined) {
                    return { success: true, data: undefined };
                }
                if (!value || typeof value !== "object" || Array.isArray(value)) {
                    return {
                        success: false,
                        issues: [{ path: [], message: "expected config object" }],
                    };
                }
                if (Object.keys(value).length > 0) {
                    return {
                        success: false,
                        issues: [{ path: [], message: "config must be empty" }],
                    };
                }
                return { success: true, data: value };
            },
        },
    };
}
