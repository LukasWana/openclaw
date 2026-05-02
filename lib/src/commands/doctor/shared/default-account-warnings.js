"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectMissingDefaultAccountBindingWarnings = collectMissingDefaultAccountBindingWarnings;
exports.collectMissingExplicitDefaultAccountWarnings = collectMissingExplicitDefaultAccountWarnings;
const ids_js_1 = require("../../../channels/ids.js");
const bindings_js_1 = require("../../../config/bindings.js");
const default_account_warnings_js_1 = require("../../../routing/default-account-warnings.js");
const session_key_js_1 = require("../../../routing/session-key.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const object_js_1 = require("./object.js");
function normalizeBindingChannelKey(raw) {
    const normalized = (0, ids_js_1.normalizeChatChannelId)(raw);
    if (normalized) {
        return normalized;
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
}
function collectChannelsMissingDefaultAccount(cfg) {
    const channels = (0, object_js_1.asObjectRecord)(cfg.channels);
    if (!channels) {
        return [];
    }
    const contexts = [];
    for (const [channelKey, rawChannel] of Object.entries(channels)) {
        const channel = (0, object_js_1.asObjectRecord)(rawChannel);
        if (!channel) {
            continue;
        }
        const accounts = (0, object_js_1.asObjectRecord)(channel.accounts);
        if (!accounts) {
            continue;
        }
        const normalizedAccountIds = Array.from(new Set(Object.keys(accounts)
            .map((accountId) => (0, session_key_js_1.normalizeAccountId)(accountId))
            .filter(Boolean))).toSorted((a, b) => a.localeCompare(b));
        if (normalizedAccountIds.length === 0 || normalizedAccountIds.includes(session_key_js_1.DEFAULT_ACCOUNT_ID)) {
            continue;
        }
        contexts.push({ channelKey, channel, normalizedAccountIds });
    }
    return contexts;
}
function collectMissingDefaultAccountBindingWarnings(cfg) {
    const bindings = (0, bindings_js_1.listRouteBindings)(cfg);
    const warnings = [];
    for (const { channelKey, normalizedAccountIds } of collectChannelsMissingDefaultAccount(cfg)) {
        const accountIdSet = new Set(normalizedAccountIds);
        const channelPattern = normalizeBindingChannelKey(channelKey);
        let hasWildcardBinding = false;
        const coveredAccountIds = new Set();
        for (const binding of bindings) {
            const bindingRecord = (0, object_js_1.asObjectRecord)(binding);
            if (!bindingRecord) {
                continue;
            }
            const match = (0, object_js_1.asObjectRecord)(bindingRecord.match);
            if (!match) {
                continue;
            }
            const matchChannel = typeof match.channel === "string" ? normalizeBindingChannelKey(match.channel) : "";
            if (!matchChannel || matchChannel !== channelPattern) {
                continue;
            }
            const rawAccountId = (0, string_coerce_js_1.normalizeOptionalString)(match.accountId) ?? "";
            if (!rawAccountId) {
                continue;
            }
            if (rawAccountId === "*") {
                hasWildcardBinding = true;
                continue;
            }
            const normalizedBindingAccountId = (0, session_key_js_1.normalizeAccountId)(rawAccountId);
            if (accountIdSet.has(normalizedBindingAccountId)) {
                coveredAccountIds.add(normalizedBindingAccountId);
            }
        }
        if (hasWildcardBinding) {
            continue;
        }
        const uncoveredAccountIds = normalizedAccountIds.filter((accountId) => !coveredAccountIds.has(accountId));
        if (uncoveredAccountIds.length === 0) {
            continue;
        }
        if (coveredAccountIds.size > 0) {
            warnings.push(`- channels.${channelKey}: accounts.default is missing and account bindings only cover a subset of configured accounts. Uncovered accounts: ${uncoveredAccountIds.join(", ")}. Add bindings[].match.accountId for uncovered accounts (or "*"), or add ${(0, default_account_warnings_js_1.formatChannelAccountsDefaultPath)(channelKey)}.`);
            continue;
        }
        warnings.push(`- channels.${channelKey}: accounts.default is missing and no valid account-scoped binding exists for configured accounts (${normalizedAccountIds.join(", ")}). Channel-only bindings (no accountId) match only default. Add bindings[].match.accountId for one of these accounts (or "*"), or add ${(0, default_account_warnings_js_1.formatChannelAccountsDefaultPath)(channelKey)}.`);
    }
    return warnings;
}
function collectMissingExplicitDefaultAccountWarnings(cfg) {
    const warnings = [];
    for (const { channelKey, channel, normalizedAccountIds } of collectChannelsMissingDefaultAccount(cfg)) {
        if (normalizedAccountIds.length < 2) {
            continue;
        }
        const preferredDefault = (0, session_key_js_1.normalizeOptionalAccountId)(typeof channel.defaultAccount === "string" ? channel.defaultAccount : undefined);
        if (preferredDefault) {
            if (normalizedAccountIds.includes(preferredDefault)) {
                continue;
            }
            warnings.push(`- channels.${channelKey}: defaultAccount is set to "${preferredDefault}" but does not match configured accounts (${normalizedAccountIds.join(", ")}). ${(0, default_account_warnings_js_1.formatSetExplicitDefaultToConfiguredInstruction)({ channelKey })} to avoid fallback routing.`);
            continue;
        }
        warnings.push(`- channels.${channelKey}: multiple accounts are configured but no explicit default is set. ${(0, default_account_warnings_js_1.formatSetExplicitDefaultInstruction)(channelKey)} to avoid fallback routing.`);
    }
    return warnings;
}
