"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldSkipPreferredPluginAutoEnable = shouldSkipPreferredPluginAutoEnable;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const registry_js_1 = require("../channels/registry.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const string_normalization_js_1 = require("../shared/string-normalization.js");
const utils_js_1 = require("../utils.js");
const ENV_CATALOG_PATHS = ["OPENCLAW_PLUGIN_CATALOG_PATHS", "OPENCLAW_MPM_CATALOG_PATHS"];
function splitEnvPaths(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value) ?? "";
    if (!trimmed) {
        return [];
    }
    return (0, string_normalization_js_1.normalizeStringEntries)(trimmed.split(/[;,]/g).flatMap((chunk) => chunk.split(node_path_1.default.delimiter)));
}
function resolveExternalCatalogPaths(env) {
    for (const key of ENV_CATALOG_PATHS) {
        const raw = (0, string_coerce_js_1.normalizeOptionalString)(env[key]);
        if (raw) {
            return splitEnvPaths(raw);
        }
    }
    const configDir = (0, utils_js_1.resolveConfigDir)(env);
    return [
        node_path_1.default.join(configDir, "mpm", "plugins.json"),
        node_path_1.default.join(configDir, "mpm", "catalog.json"),
        node_path_1.default.join(configDir, "plugins", "catalog.json"),
    ];
}
function parseExternalCatalogChannelEntries(raw) {
    const list = (() => {
        if (Array.isArray(raw)) {
            return raw;
        }
        if (!(0, utils_js_1.isRecord)(raw)) {
            return [];
        }
        const entries = raw.entries ?? raw.packages ?? raw.plugins;
        return Array.isArray(entries) ? entries : [];
    })();
    const channels = [];
    for (const entry of list) {
        if (!(0, utils_js_1.isRecord)(entry) || !(0, utils_js_1.isRecord)(entry.openclaw) || !(0, utils_js_1.isRecord)(entry.openclaw.channel)) {
            continue;
        }
        const channel = entry.openclaw.channel;
        const id = (0, string_coerce_js_1.normalizeOptionalString)(channel.id) ?? "";
        if (!id) {
            continue;
        }
        const preferOver = Array.isArray(channel.preferOver)
            ? channel.preferOver.filter((value) => typeof value === "string")
            : [];
        channels.push({ id, preferOver });
    }
    return channels;
}
function resolveExternalCatalogPreferOver(channelId, env) {
    for (const rawPath of resolveExternalCatalogPaths(env)) {
        const resolved = (0, utils_js_1.resolveUserPath)(rawPath, env);
        if (!node_fs_1.default.existsSync(resolved)) {
            continue;
        }
        try {
            const payload = JSON.parse(node_fs_1.default.readFileSync(resolved, "utf-8"));
            const channel = parseExternalCatalogChannelEntries(payload).find((entry) => entry.id === channelId);
            if (channel) {
                return channel.preferOver;
            }
        }
        catch {
            // Ignore invalid catalog files.
        }
    }
    return [];
}
function resolveBuiltInChannelPreferOver(channelId) {
    const builtInChannelId = (0, registry_js_1.normalizeChatChannelId)(channelId);
    if (!builtInChannelId) {
        return [];
    }
    return (0, registry_js_1.getChatChannelMeta)(builtInChannelId).preferOver ?? [];
}
function resolvePreferredOverIds(candidate, env, registry) {
    const channelId = candidate.kind === "channel-configured" ? candidate.channelId : candidate.pluginId;
    const installedPlugin = registry.plugins.find((record) => record.id === candidate.pluginId);
    const manifestChannelPreferOver = installedPlugin?.channelConfigs?.[channelId]?.preferOver;
    if (manifestChannelPreferOver?.length) {
        return [...manifestChannelPreferOver];
    }
    const installedChannelMeta = installedPlugin?.channelCatalogMeta;
    if (installedChannelMeta?.preferOver?.length) {
        return [...installedChannelMeta.preferOver];
    }
    const builtInChannelPreferOver = resolveBuiltInChannelPreferOver(channelId);
    if (builtInChannelPreferOver.length) {
        return [...builtInChannelPreferOver];
    }
    return resolveExternalCatalogPreferOver(channelId, env);
}
function getPluginAutoEnableCandidateCacheKey(candidate) {
    return `${candidate.pluginId}:${candidate.kind === "channel-configured" ? candidate.channelId : candidate.pluginId}`;
}
function shouldSkipPreferredPluginAutoEnable(params) {
    const getPreferredOverIds = (candidate) => {
        const cacheKey = getPluginAutoEnableCandidateCacheKey(candidate);
        const cached = params.preferOverCache.get(cacheKey);
        if (cached) {
            return cached;
        }
        const resolved = resolvePreferredOverIds(candidate, params.env, params.registry);
        params.preferOverCache.set(cacheKey, resolved);
        return resolved;
    };
    for (const other of params.configured) {
        if (other.pluginId === params.entry.pluginId) {
            continue;
        }
        if (params.isPluginDenied(params.config, other.pluginId) ||
            params.isPluginExplicitlyDisabled(params.config, other.pluginId)) {
            continue;
        }
        if (getPreferredOverIds(other).includes(params.entry.pluginId)) {
            return true;
        }
    }
    return false;
}
