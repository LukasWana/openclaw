"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChannelsSchema = exports.ChannelHeartbeatVisibilitySchema = void 0;
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const zod_1 = require("zod");
const bundled_channel_config_metadata_js_1 = require("../plugins/bundled-channel-config-metadata.js");
const bundled_plugin_metadata_js_1 = require("../plugins/bundled-plugin-metadata.js");
const sdk_alias_js_1 = require("../plugins/sdk-alias.js");
const zod_schema_channels_js_1 = require("./zod-schema.channels.js");
const zod_schema_core_js_1 = require("./zod-schema.core.js");
__exportStar(require("./zod-schema.providers-core.js"), exports);
__exportStar(require("./zod-schema.providers-whatsapp.js"), exports);
var zod_schema_channels_js_2 = require("./zod-schema.channels.js");
Object.defineProperty(exports, "ChannelHeartbeatVisibilitySchema", { enumerable: true, get: function () { return zod_schema_channels_js_2.ChannelHeartbeatVisibilitySchema; } });
const ChannelModelByChannelSchema = zod_1.z
    .record(zod_1.z.string(), zod_1.z.record(zod_1.z.string(), zod_1.z.string()))
    .optional();
let directChannelRuntimeSchemasCache;
const OPENCLAW_PACKAGE_ROOT = (0, sdk_alias_js_1.resolveLoaderPackageRoot)({
    modulePath: (0, node_url_1.fileURLToPath)(import.meta.url),
    moduleUrl: import.meta.url,
}) ?? (0, node_url_1.fileURLToPath)(new URL("../..", import.meta.url));
function getDirectChannelRuntimeSchema(channelId) {
    if (!directChannelRuntimeSchemasCache) {
        directChannelRuntimeSchemasCache = new Map();
    }
    const cached = directChannelRuntimeSchemasCache.get(channelId);
    if (cached) {
        return cached;
    }
    for (const entry of (0, bundled_plugin_metadata_js_1.listBundledPluginMetadata)({
        includeChannelConfigs: false,
        includeSyntheticChannelConfigs: false,
    })) {
        const manifestRuntime = entry.manifest.channelConfigs?.[channelId]?.runtime;
        if (manifestRuntime) {
            directChannelRuntimeSchemasCache.set(channelId, manifestRuntime);
            return manifestRuntime;
        }
        if (!entry.manifest.channels?.includes(channelId)) {
            continue;
        }
        const collectedChannelConfigs = (0, bundled_channel_config_metadata_js_1.collectBundledChannelConfigs)({
            pluginDir: node_path_1.default.resolve(OPENCLAW_PACKAGE_ROOT, "extensions", entry.dirName),
            manifest: entry.manifest,
            ...(entry.packageManifest ? { packageManifest: entry.packageManifest } : {}),
        });
        const collectedRuntime = collectedChannelConfigs?.[channelId]?.runtime;
        if (collectedRuntime) {
            directChannelRuntimeSchemasCache.set(channelId, collectedRuntime);
            return collectedRuntime;
        }
    }
    return undefined;
}
function hasPluginOwnedChannelConfig(value) {
    return Object.keys(value).some((key) => key !== "defaults" && key !== "modelByChannel");
}
function addLegacyChannelAcpBindingIssues(value, ctx, path = []) {
    if (!value || typeof value !== "object") {
        return;
    }
    if (Array.isArray(value)) {
        value.forEach((entry, index) => addLegacyChannelAcpBindingIssues(entry, ctx, [...path, index]));
        return;
    }
    const record = value;
    const bindings = record.bindings;
    if (bindings && typeof bindings === "object" && !Array.isArray(bindings)) {
        const acp = bindings.acp;
        if (acp && typeof acp === "object") {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: [...path, "bindings", "acp"],
                message: "Legacy channel-local ACP bindings were removed; use top-level bindings[] entries.",
            });
        }
    }
    for (const [key, entry] of Object.entries(record)) {
        addLegacyChannelAcpBindingIssues(entry, ctx, [...path, key]);
    }
}
function normalizeBundledChannelConfigs(value, ctx) {
    if (!value || !hasPluginOwnedChannelConfig(value)) {
        return value;
    }
    let next;
    for (const channelId of Object.keys(value)) {
        const runtimeSchema = getDirectChannelRuntimeSchema(channelId);
        if (!runtimeSchema) {
            continue;
        }
        if (!Object.prototype.hasOwnProperty.call(value, channelId)) {
            continue;
        }
        const parsed = runtimeSchema.safeParse(value[channelId]);
        if (!parsed.success) {
            for (const issue of parsed.issues) {
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    message: issue.message ?? `Invalid channels.${channelId} config.`,
                    path: [channelId, ...(Array.isArray(issue.path) ? issue.path : [])],
                });
            }
            continue;
        }
        next ?? (next = { ...value });
        next[channelId] = parsed.data;
    }
    return next ?? value;
}
exports.ChannelsSchema = zod_1.z
    .object({
    defaults: zod_1.z
        .object({
        groupPolicy: zod_schema_core_js_1.GroupPolicySchema.optional(),
        contextVisibility: zod_schema_core_js_1.ContextVisibilityModeSchema.optional(),
        heartbeat: zod_schema_channels_js_1.ChannelHeartbeatVisibilitySchema,
    })
        .strict()
        .optional(),
    modelByChannel: ChannelModelByChannelSchema,
})
    .passthrough() // Allow extension channel configs (nostr, matrix, zalo, etc.)
    .superRefine((value, ctx) => {
    addLegacyChannelAcpBindingIssues(value, ctx);
})
    .transform((value, ctx) => normalizeBundledChannelConfigs(value, ctx))
    .optional();
