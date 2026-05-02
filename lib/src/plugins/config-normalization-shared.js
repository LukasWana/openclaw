"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.identityNormalizePluginId = void 0;
exports.normalizePluginsConfigWithResolver = normalizePluginsConfigWithResolver;
exports.hasExplicitPluginConfig = hasExplicitPluginConfig;
exports.isBundledChannelEnabledByChannelConfig = isBundledChannelEnabledByChannelConfig;
const ids_js_1 = require("../channels/ids.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const slots_js_1 = require("./slots.js");
const identityNormalizePluginId = (id) => id.trim();
exports.identityNormalizePluginId = identityNormalizePluginId;
function normalizeList(value, normalizePluginId) {
    if (!Array.isArray(value)) {
        return [];
    }
    return value
        .map((entry) => (typeof entry === "string" ? normalizePluginId(entry) : ""))
        .filter(Boolean);
}
function normalizeSlotValue(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(trimmed) === "none") {
        return null;
    }
    return trimmed;
}
function normalizePluginEntries(entries, normalizePluginId) {
    if (!entries || typeof entries !== "object" || Array.isArray(entries)) {
        return {};
    }
    const normalized = {};
    for (const [key, value] of Object.entries(entries)) {
        const normalizedKey = normalizePluginId(key);
        if (!normalizedKey) {
            continue;
        }
        if (!value || typeof value !== "object" || Array.isArray(value)) {
            normalized[normalizedKey] = {};
            continue;
        }
        const entry = value;
        const hooksRaw = entry.hooks;
        const hooks = hooksRaw && typeof hooksRaw === "object" && !Array.isArray(hooksRaw)
            ? {
                allowPromptInjection: hooksRaw
                    .allowPromptInjection,
            }
            : undefined;
        const normalizedHooks = hooks && typeof hooks.allowPromptInjection === "boolean"
            ? {
                allowPromptInjection: hooks.allowPromptInjection,
            }
            : undefined;
        const subagentRaw = entry.subagent;
        const subagent = subagentRaw && typeof subagentRaw === "object" && !Array.isArray(subagentRaw)
            ? {
                allowModelOverride: subagentRaw
                    .allowModelOverride,
                hasAllowedModelsConfig: Array.isArray(subagentRaw.allowedModels),
                allowedModels: Array.isArray(subagentRaw.allowedModels)
                    ? subagentRaw.allowedModels
                        .map((model) => (0, string_coerce_js_1.normalizeOptionalString)(model))
                        .filter((model) => Boolean(model))
                    : undefined,
            }
            : undefined;
        const normalizedSubagent = subagent &&
            (typeof subagent.allowModelOverride === "boolean" ||
                subagent.hasAllowedModelsConfig ||
                (Array.isArray(subagent.allowedModels) && subagent.allowedModels.length > 0))
            ? {
                ...(typeof subagent.allowModelOverride === "boolean"
                    ? { allowModelOverride: subagent.allowModelOverride }
                    : {}),
                ...(subagent.hasAllowedModelsConfig ? { hasAllowedModelsConfig: true } : {}),
                ...(Array.isArray(subagent.allowedModels) && subagent.allowedModels.length > 0
                    ? { allowedModels: subagent.allowedModels }
                    : {}),
            }
            : undefined;
        normalized[normalizedKey] = {
            ...normalized[normalizedKey],
            enabled: typeof entry.enabled === "boolean" ? entry.enabled : normalized[normalizedKey]?.enabled,
            hooks: normalizedHooks ?? normalized[normalizedKey]?.hooks,
            subagent: normalizedSubagent ?? normalized[normalizedKey]?.subagent,
            config: "config" in entry ? entry.config : normalized[normalizedKey]?.config,
        };
    }
    return normalized;
}
function normalizePluginsConfigWithResolver(config, normalizePluginId = exports.identityNormalizePluginId) {
    const memorySlot = normalizeSlotValue(config?.slots?.memory);
    return {
        enabled: config?.enabled !== false,
        allow: normalizeList(config?.allow, normalizePluginId),
        deny: normalizeList(config?.deny, normalizePluginId),
        loadPaths: normalizeList(config?.load?.paths, exports.identityNormalizePluginId),
        slots: {
            memory: memorySlot === undefined ? (0, slots_js_1.defaultSlotIdForKey)("memory") : memorySlot,
            contextEngine: normalizeSlotValue(config?.slots?.contextEngine),
        },
        entries: normalizePluginEntries(config?.entries, normalizePluginId),
    };
}
function hasExplicitPluginConfig(plugins) {
    if (!plugins) {
        return false;
    }
    if (typeof plugins.enabled === "boolean") {
        return true;
    }
    if (Array.isArray(plugins.allow) && plugins.allow.length > 0) {
        return true;
    }
    if (Array.isArray(plugins.deny) && plugins.deny.length > 0) {
        return true;
    }
    if (plugins.load?.paths && Array.isArray(plugins.load.paths) && plugins.load.paths.length > 0) {
        return true;
    }
    if (plugins.slots && Object.keys(plugins.slots).length > 0) {
        return true;
    }
    if (plugins.entries && Object.keys(plugins.entries).length > 0) {
        return true;
    }
    return false;
}
function isBundledChannelEnabledByChannelConfig(cfg, pluginId) {
    if (!cfg) {
        return false;
    }
    const channelId = (0, ids_js_1.normalizeChatChannelId)(pluginId);
    if (!channelId) {
        return false;
    }
    const channels = cfg.channels;
    const entry = channels?.[channelId];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        return false;
    }
    return entry.enabled === true;
}
