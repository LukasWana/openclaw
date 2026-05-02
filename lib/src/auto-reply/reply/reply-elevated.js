"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatElevatedUnavailableMessage = void 0;
exports.resolveElevatedPermissions = resolveElevatedPermissions;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const index_js_1 = require("../../channels/plugins/index.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const string_normalization_js_1 = require("../../shared/string-normalization.js");
const elevated_allowlist_matcher_js_1 = require("./elevated-allowlist-matcher.js");
var elevated_unavailable_js_1 = require("./elevated-unavailable.js");
Object.defineProperty(exports, "formatElevatedUnavailableMessage", { enumerable: true, get: function () { return elevated_unavailable_js_1.formatElevatedUnavailableMessage; } });
function resolveElevatedAllowList(allowFrom, provider, fallbackAllowFrom) {
    if (!allowFrom) {
        return fallbackAllowFrom;
    }
    const value = allowFrom[provider];
    return Array.isArray(value) ? value : fallbackAllowFrom;
}
function resolveAllowFromFormatter(params) {
    const normalizedProvider = (0, index_js_1.normalizeChannelId)(params.provider);
    const formatAllowFrom = normalizedProvider
        ? (0, index_js_1.getChannelPlugin)(normalizedProvider)?.config?.formatAllowFrom
        : undefined;
    if (!formatAllowFrom) {
        return (values) => (0, string_normalization_js_1.normalizeStringEntries)(values);
    }
    return (values) => formatAllowFrom({
        cfg: params.cfg,
        accountId: params.accountId,
        allowFrom: values,
    })
        .map((entry) => (0, string_coerce_js_1.normalizeOptionalString)(entry) ?? "")
        .filter(Boolean);
}
function isApprovedElevatedSender(params) {
    const rawAllow = resolveElevatedAllowList(params.allowFrom, params.provider, params.fallbackAllowFrom);
    if (!rawAllow || rawAllow.length === 0) {
        return false;
    }
    const allowTokens = (0, string_normalization_js_1.normalizeStringEntries)(rawAllow);
    if (allowTokens.length === 0) {
        return false;
    }
    if (allowTokens.some((entry) => entry === "*")) {
        return true;
    }
    const senderIdTokens = new Set();
    const senderFromTokens = new Set();
    const senderE164Tokens = new Set();
    const senderId = (0, string_coerce_js_1.normalizeOptionalString)(params.ctx.SenderId);
    const senderFrom = (0, string_coerce_js_1.normalizeOptionalString)(params.ctx.From);
    const senderE164 = (0, string_coerce_js_1.normalizeOptionalString)(params.ctx.SenderE164);
    if (senderId) {
        (0, elevated_allowlist_matcher_js_1.addFormattedTokens)({
            formatAllowFrom: params.formatAllowFrom,
            values: [senderId, (0, elevated_allowlist_matcher_js_1.stripSenderPrefix)(senderId)].filter((value) => Boolean(value)),
            tokens: senderIdTokens,
        });
    }
    if (senderFrom) {
        (0, elevated_allowlist_matcher_js_1.addFormattedTokens)({
            formatAllowFrom: params.formatAllowFrom,
            values: [senderFrom, (0, elevated_allowlist_matcher_js_1.stripSenderPrefix)(senderFrom)].filter((value) => Boolean(value)),
            tokens: senderFromTokens,
        });
    }
    if (senderE164) {
        (0, elevated_allowlist_matcher_js_1.addFormattedTokens)({
            formatAllowFrom: params.formatAllowFrom,
            values: [senderE164],
            tokens: senderE164Tokens,
        });
    }
    const senderIdentityTokens = new Set([
        ...senderIdTokens,
        ...senderFromTokens,
        ...senderE164Tokens,
    ]);
    const senderNameTokens = (0, elevated_allowlist_matcher_js_1.buildMutableTokens)(params.ctx.SenderName);
    const senderUsernameTokens = (0, elevated_allowlist_matcher_js_1.buildMutableTokens)(params.ctx.SenderUsername);
    const senderTagTokens = (0, elevated_allowlist_matcher_js_1.buildMutableTokens)(params.ctx.SenderTag);
    const explicitFieldMatchers = {
        id: (value) => (0, elevated_allowlist_matcher_js_1.matchesFormattedTokens)({
            formatAllowFrom: params.formatAllowFrom,
            value,
            includeStripped: true,
            tokens: senderIdTokens,
        }),
        from: (value) => (0, elevated_allowlist_matcher_js_1.matchesFormattedTokens)({
            formatAllowFrom: params.formatAllowFrom,
            value,
            includeStripped: true,
            tokens: senderFromTokens,
        }),
        e164: (value) => (0, elevated_allowlist_matcher_js_1.matchesFormattedTokens)({
            formatAllowFrom: params.formatAllowFrom,
            value,
            tokens: senderE164Tokens,
        }),
        name: (value) => (0, elevated_allowlist_matcher_js_1.matchesMutableTokens)(value, senderNameTokens),
        username: (value) => (0, elevated_allowlist_matcher_js_1.matchesMutableTokens)(value, senderUsernameTokens),
        tag: (value) => (0, elevated_allowlist_matcher_js_1.matchesMutableTokens)(value, senderTagTokens),
    };
    for (const entry of allowTokens) {
        const explicitEntry = (0, elevated_allowlist_matcher_js_1.parseExplicitElevatedAllowEntry)(entry);
        if (!explicitEntry) {
            if ((0, elevated_allowlist_matcher_js_1.matchesFormattedTokens)({
                formatAllowFrom: params.formatAllowFrom,
                value: entry,
                includeStripped: true,
                tokens: senderIdentityTokens,
            })) {
                return true;
            }
            continue;
        }
        const matchesExplicitField = explicitFieldMatchers[explicitEntry.field];
        if (matchesExplicitField(explicitEntry.value)) {
            return true;
        }
    }
    return false;
}
function resolveElevatedPermissions(params) {
    const globalConfig = params.cfg.tools?.elevated;
    const agentConfig = (0, agent_scope_js_1.resolveAgentConfig)(params.cfg, params.agentId)?.tools?.elevated;
    const globalEnabled = globalConfig?.enabled !== false;
    const agentEnabled = agentConfig?.enabled !== false;
    const enabled = globalEnabled && agentEnabled;
    const failures = [];
    if (!globalEnabled) {
        failures.push({ gate: "enabled", key: "tools.elevated.enabled" });
    }
    if (!agentEnabled) {
        failures.push({
            gate: "enabled",
            key: "agents.list[].tools.elevated.enabled",
        });
    }
    if (!enabled) {
        return { enabled, allowed: false, failures };
    }
    if (!params.provider) {
        failures.push({ gate: "provider", key: "ctx.Provider" });
        return { enabled, allowed: false, failures };
    }
    const normalizedProvider = (0, index_js_1.normalizeChannelId)(params.provider);
    const fallbackAllowFrom = normalizedProvider
        ? (0, index_js_1.getChannelPlugin)(normalizedProvider)?.elevated?.allowFromFallback?.({
            cfg: params.cfg,
            accountId: params.ctx.AccountId,
        })
        : undefined;
    const formatAllowFrom = resolveAllowFromFormatter({
        cfg: params.cfg,
        provider: params.provider,
        accountId: params.ctx.AccountId,
    });
    const globalAllowed = isApprovedElevatedSender({
        provider: params.provider,
        ctx: params.ctx,
        formatAllowFrom,
        allowFrom: globalConfig?.allowFrom,
        fallbackAllowFrom,
    });
    if (!globalAllowed) {
        failures.push({
            gate: "allowFrom",
            key: `tools.elevated.allowFrom.${params.provider}`,
        });
        return { enabled, allowed: false, failures };
    }
    const agentAllowed = agentConfig?.allowFrom
        ? isApprovedElevatedSender({
            provider: params.provider,
            ctx: params.ctx,
            formatAllowFrom,
            allowFrom: agentConfig.allowFrom,
            fallbackAllowFrom,
        })
        : true;
    if (!agentAllowed) {
        failures.push({
            gate: "allowFrom",
            key: `agents.list[].tools.elevated.allowFrom.${params.provider}`,
        });
    }
    return { enabled, allowed: globalAllowed && agentAllowed, failures };
}
