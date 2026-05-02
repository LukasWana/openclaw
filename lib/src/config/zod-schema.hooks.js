"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.HooksGmailSchema = exports.InternalHooksSchema = exports.InternalHookHandlerSchema = exports.HookMappingSchema = void 0;
const node_path_1 = __importDefault(require("node:path"));
const zod_1 = require("zod");
const zod_schema_installs_js_1 = require("./zod-schema.installs.js");
const zod_schema_sensitive_js_1 = require("./zod-schema.sensitive.js");
function isSafeRelativeModulePath(raw) {
    const value = raw.trim();
    if (!value) {
        return false;
    }
    // Hook modules are loaded via file-path resolution + dynamic import().
    // Keep this strictly relative to a configured base dir to avoid path traversal and surprises.
    if (node_path_1.default.isAbsolute(value)) {
        return false;
    }
    if (value.startsWith("~")) {
        return false;
    }
    // Disallow URL-ish and drive-relative forms (e.g. "file:...", "C:foo").
    if (value.includes(":")) {
        return false;
    }
    const parts = value.split(/[\\/]+/g);
    if (parts.some((part) => part === "..")) {
        return false;
    }
    return true;
}
const SafeRelativeModulePathSchema = zod_1.z
    .string()
    .refine(isSafeRelativeModulePath, "module must be a safe relative path (no absolute paths)");
exports.HookMappingSchema = zod_1.z
    .object({
    id: zod_1.z.string().optional(),
    match: zod_1.z
        .object({
        path: zod_1.z.string().optional(),
        source: zod_1.z.string().optional(),
    })
        .optional(),
    action: zod_1.z.union([zod_1.z.literal("wake"), zod_1.z.literal("agent")]).optional(),
    wakeMode: zod_1.z.union([zod_1.z.literal("now"), zod_1.z.literal("next-heartbeat")]).optional(),
    name: zod_1.z.string().optional(),
    agentId: zod_1.z.string().optional(),
    sessionKey: zod_1.z.string().optional().register(zod_schema_sensitive_js_1.sensitive),
    messageTemplate: zod_1.z.string().optional(),
    textTemplate: zod_1.z.string().optional(),
    deliver: zod_1.z.boolean().optional(),
    allowUnsafeExternalContent: zod_1.z.boolean().optional(),
    // Keep this open-ended so runtime channel plugins (for example feishu) can be
    // referenced without hard-coding every channel id in the config schema.
    // Runtime still validates the resolved value against currently registered channels.
    channel: zod_1.z.string().trim().min(1).optional(),
    to: zod_1.z.string().optional(),
    model: zod_1.z.string().optional(),
    thinking: zod_1.z.string().optional(),
    timeoutSeconds: zod_1.z.number().int().positive().optional(),
    transform: zod_1.z
        .object({
        module: SafeRelativeModulePathSchema,
        export: zod_1.z.string().optional(),
    })
        .strict()
        .optional(),
})
    .strict()
    .optional();
exports.InternalHookHandlerSchema = zod_1.z
    .object({
    event: zod_1.z.string(),
    module: SafeRelativeModulePathSchema,
    export: zod_1.z.string().optional(),
})
    .strict();
const HookConfigSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    env: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).optional(),
})
    // Hook configs are intentionally open-ended (handlers can define their own keys).
    // Keep enabled/env typed, but allow additional per-hook keys without marking the
    // whole config invalid (which triggers doctor/best-effort loads).
    .passthrough();
const HookInstallRecordSchema = zod_1.z
    .object({
    ...zod_schema_installs_js_1.InstallRecordShape,
    hooks: zod_1.z.array(zod_1.z.string()).optional(),
})
    .strict();
exports.InternalHooksSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    handlers: zod_1.z.array(exports.InternalHookHandlerSchema).optional(),
    entries: zod_1.z.record(zod_1.z.string(), HookConfigSchema).optional(),
    load: zod_1.z
        .object({
        extraDirs: zod_1.z.array(zod_1.z.string()).optional(),
    })
        .strict()
        .optional(),
    installs: zod_1.z.record(zod_1.z.string(), HookInstallRecordSchema).optional(),
})
    .strict()
    .optional();
exports.HooksGmailSchema = zod_1.z
    .object({
    account: zod_1.z.string().optional(),
    label: zod_1.z.string().optional(),
    topic: zod_1.z.string().optional(),
    subscription: zod_1.z.string().optional(),
    pushToken: zod_1.z.string().optional().register(zod_schema_sensitive_js_1.sensitive),
    hookUrl: zod_1.z.string().optional(),
    includeBody: zod_1.z.boolean().optional(),
    maxBytes: zod_1.z.number().int().positive().optional(),
    renewEveryMinutes: zod_1.z.number().int().positive().optional(),
    allowUnsafeExternalContent: zod_1.z.boolean().optional(),
    serve: zod_1.z
        .object({
        bind: zod_1.z.string().optional(),
        port: zod_1.z.number().int().positive().optional(),
        path: zod_1.z.string().optional(),
    })
        .strict()
        .optional(),
    tailscale: zod_1.z
        .object({
        mode: zod_1.z.union([zod_1.z.literal("off"), zod_1.z.literal("serve"), zod_1.z.literal("funnel")]).optional(),
        path: zod_1.z.string().optional(),
        target: zod_1.z.string().optional(),
    })
        .strict()
        .optional(),
    model: zod_1.z.string().optional(),
    thinking: zod_1.z
        .union([
        zod_1.z.literal("off"),
        zod_1.z.literal("minimal"),
        zod_1.z.literal("low"),
        zod_1.z.literal("medium"),
        zod_1.z.literal("high"),
    ])
        .optional(),
})
    .strict()
    .optional();
