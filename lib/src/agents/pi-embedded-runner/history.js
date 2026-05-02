"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDmHistoryLimitFromSessionKey = void 0;
exports.limitHistoryTurns = limitHistoryTurns;
exports.getHistoryLimitFromSessionKey = getHistoryLimitFromSessionKey;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const provider_id_js_1 = require("../provider-id.js");
const THREAD_SUFFIX_REGEX = /^(.*)(?::(?:thread|topic):\d+)$/i;
function stripThreadSuffix(value) {
    const match = value.match(THREAD_SUFFIX_REGEX);
    return match?.[1] ?? value;
}
/**
 * Limits conversation history to the last N user turns (and their associated
 * assistant responses). This reduces token usage for long-running DM sessions.
 */
function limitHistoryTurns(messages, limit) {
    if (!limit || limit <= 0 || messages.length === 0) {
        return messages;
    }
    let userCount = 0;
    let lastUserIndex = messages.length;
    for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].role === "user") {
            userCount++;
            if (userCount > limit) {
                return messages.slice(lastUserIndex);
            }
            lastUserIndex = i;
        }
    }
    return messages;
}
/**
 * Extract provider + user ID from a session key and look up dmHistoryLimit.
 * Supports per-DM overrides and provider defaults.
 * For channel/group sessions, uses historyLimit from provider config.
 */
function getHistoryLimitFromSessionKey(sessionKey, config) {
    if (!sessionKey || !config) {
        return undefined;
    }
    const parts = sessionKey.split(":").filter(Boolean);
    const providerParts = parts.length >= 3 && parts[0] === "agent" ? parts.slice(2) : parts;
    const provider = (0, provider_id_js_1.normalizeProviderId)(providerParts[0] ?? "");
    if (!provider) {
        return undefined;
    }
    const kind = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(providerParts[1]);
    const userIdRaw = providerParts.slice(2).join(":");
    const userId = stripThreadSuffix(userIdRaw);
    const resolveProviderConfig = (cfg, providerId) => {
        const channels = cfg?.channels;
        if (!channels || typeof channels !== "object") {
            return undefined;
        }
        for (const [configuredProviderId, value] of Object.entries(channels)) {
            if ((0, provider_id_js_1.normalizeProviderId)(configuredProviderId) !== providerId) {
                continue;
            }
            if (!value || typeof value !== "object" || Array.isArray(value)) {
                return undefined;
            }
            return value;
        }
        return undefined;
    };
    const providerConfig = resolveProviderConfig(config, provider);
    if (!providerConfig) {
        return undefined;
    }
    // For DM sessions: per-DM override -> dmHistoryLimit.
    // Accept both "direct" (new) and "dm" (legacy) for backward compat.
    if (kind === "dm" || kind === "direct") {
        if (userId && providerConfig.dms?.[userId]?.historyLimit !== undefined) {
            return providerConfig.dms[userId].historyLimit;
        }
        return providerConfig.dmHistoryLimit;
    }
    // For channel/group sessions: use historyLimit from provider config
    // This prevents context overflow in long-running channel sessions
    if (kind === "channel" || kind === "group") {
        return providerConfig.historyLimit;
    }
    return undefined;
}
/**
 * @deprecated Use getHistoryLimitFromSessionKey instead.
 * Alias for backward compatibility.
 */
exports.getDmHistoryLimitFromSessionKey = getHistoryLimitFromSessionKey;
