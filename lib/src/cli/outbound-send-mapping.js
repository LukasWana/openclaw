"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createOutboundSendDepsFromCliSource = createOutboundSendDepsFromCliSource;
const registry_js_1 = require("../channels/registry.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeLegacyChannelStem(raw) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw
        .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
        .replace(/_/g, "-")
        .trim());
    return normalized.replace(/-/g, "");
}
function resolveChannelIdFromLegacySourceKey(key) {
    const match = key.match(/^sendMessage(.+)$/);
    if (!match) {
        return undefined;
    }
    const normalizedStem = normalizeLegacyChannelStem(match[1] ?? "");
    return (0, registry_js_1.normalizeAnyChannelId)(normalizedStem) ?? (normalizedStem || undefined);
}
function resolveLegacyDepKeysForChannel(channelId) {
    const compact = channelId.replace(/[^a-z0-9]+/gi, "");
    if (!compact) {
        return [];
    }
    const pascal = compact.charAt(0).toUpperCase() + compact.slice(1);
    const keys = new Set();
    keys.add(`send${pascal}`);
    if (pascal.startsWith("I") && pascal.length > 1) {
        keys.add(`sendI${pascal.slice(1)}`);
    }
    if (pascal.startsWith("Ms") && pascal.length > 2) {
        keys.add(`sendMS${pascal.slice(2)}`);
    }
    return [...keys];
}
/**
 * Pass CLI send sources through as-is — both CliOutboundSendSource and
 * OutboundSendDeps are now channel-ID-keyed records.
 */
function createOutboundSendDepsFromCliSource(deps) {
    const outbound = { ...deps };
    for (const legacySourceKey of Object.keys(deps)) {
        const channelId = resolveChannelIdFromLegacySourceKey(legacySourceKey);
        if (!channelId) {
            continue;
        }
        const sourceValue = deps[legacySourceKey];
        if (sourceValue !== undefined && outbound[channelId] === undefined) {
            outbound[channelId] = sourceValue;
        }
    }
    for (const channelId of Object.keys(outbound)) {
        const sourceValue = outbound[channelId];
        if (sourceValue === undefined) {
            continue;
        }
        for (const legacyDepKey of resolveLegacyDepKeysForChannel(channelId)) {
            if (outbound[legacyDepKey] === undefined) {
                outbound[legacyDepKey] = sourceValue;
            }
        }
    }
    return outbound;
}
