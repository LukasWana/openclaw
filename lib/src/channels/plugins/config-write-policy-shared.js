"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveChannelConfigWritesShared = resolveChannelConfigWritesShared;
exports.authorizeConfigWriteShared = authorizeConfigWriteShared;
exports.resolveExplicitConfigWriteTargetShared = resolveExplicitConfigWriteTargetShared;
exports.resolveConfigWriteTargetFromPathShared = resolveConfigWriteTargetFromPathShared;
exports.canBypassConfigWritePolicyShared = canBypassConfigWritePolicyShared;
exports.formatConfigWriteDeniedMessageShared = formatConfigWriteDeniedMessageShared;
const account_lookup_js_1 = require("../../routing/account-lookup.js");
const session_key_js_1 = require("../../routing/session-key.js");
function listConfigWriteTargetScopes(target) {
    if (!target || target.kind === "global") {
        return [];
    }
    if (target.kind === "ambiguous") {
        return target.scopes;
    }
    return [target.scope];
}
function resolveChannelConfig(cfg, channelId) {
    if (!channelId) {
        return undefined;
    }
    return cfg.channels?.[channelId];
}
function resolveChannelAccountConfig(channelConfig, accountId) {
    return (0, account_lookup_js_1.resolveAccountEntry)(channelConfig.accounts, (0, session_key_js_1.normalizeAccountId)(accountId));
}
function resolveChannelConfigWritesShared(params) {
    const channelConfig = resolveChannelConfig(params.cfg, params.channelId);
    if (!channelConfig) {
        return true;
    }
    const accountConfig = resolveChannelAccountConfig(channelConfig, params.accountId);
    const value = accountConfig?.configWrites ?? channelConfig.configWrites;
    return value !== false;
}
function authorizeConfigWriteShared(params) {
    if (params.allowBypass) {
        return { allowed: true };
    }
    if (params.target?.kind === "ambiguous") {
        return { allowed: false, reason: "ambiguous-target" };
    }
    if (params.origin?.channelId &&
        !resolveChannelConfigWritesShared({
            cfg: params.cfg,
            channelId: params.origin.channelId,
            accountId: params.origin.accountId,
        })) {
        return {
            allowed: false,
            reason: "origin-disabled",
            blockedScope: { kind: "origin", scope: params.origin },
        };
    }
    const seen = new Set();
    for (const target of listConfigWriteTargetScopes(params.target)) {
        if (!target.channelId) {
            continue;
        }
        const key = `${target.channelId}:${(0, session_key_js_1.normalizeAccountId)(target.accountId)}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        if (!resolveChannelConfigWritesShared({
            cfg: params.cfg,
            channelId: target.channelId,
            accountId: target.accountId,
        })) {
            return {
                allowed: false,
                reason: "target-disabled",
                blockedScope: { kind: "target", scope: target },
            };
        }
    }
    return { allowed: true };
}
function resolveExplicitConfigWriteTargetShared(scope) {
    if (!scope.channelId) {
        return { kind: "global" };
    }
    const accountId = (0, session_key_js_1.normalizeAccountId)(scope.accountId);
    if (!accountId || accountId === session_key_js_1.DEFAULT_ACCOUNT_ID) {
        return { kind: "channel", scope: { channelId: scope.channelId } };
    }
    return { kind: "account", scope: { channelId: scope.channelId, accountId } };
}
function resolveConfigWriteTargetFromPathShared(params) {
    if (params.path[0] !== "channels") {
        return { kind: "global" };
    }
    if (params.path.length < 2) {
        return { kind: "ambiguous", scopes: [] };
    }
    const channelId = params.normalizeChannelId(params.path[1] ?? "");
    if (!channelId) {
        return { kind: "ambiguous", scopes: [] };
    }
    if (params.path.length === 2) {
        return { kind: "ambiguous", scopes: [{ channelId }] };
    }
    if (params.path[2] !== "accounts") {
        return { kind: "channel", scope: { channelId } };
    }
    if (params.path.length < 4) {
        return { kind: "ambiguous", scopes: [{ channelId }] };
    }
    return resolveExplicitConfigWriteTargetShared({
        channelId,
        accountId: (0, session_key_js_1.normalizeAccountId)(params.path[3]),
    });
}
function canBypassConfigWritePolicyShared(params) {
    return (params.isInternalMessageChannel(params.channel) &&
        params.gatewayClientScopes?.includes("operator.admin") === true);
}
function formatConfigWriteDeniedMessageShared(params) {
    if (params.result.reason === "ambiguous-target") {
        return "⚠️ Channel-initiated /config writes cannot replace channels, channel roots, or accounts collections. Use a more specific path or gateway operator.admin.";
    }
    const blocked = params.result.blockedScope?.scope;
    const channelLabel = blocked?.channelId ?? params.fallbackChannelId ?? "this channel";
    const hint = blocked?.channelId
        ? blocked.accountId
            ? `channels.${blocked.channelId}.accounts.${blocked.accountId}.configWrites=true`
            : `channels.${blocked.channelId}.configWrites=true`
        : params.fallbackChannelId
            ? `channels.${params.fallbackChannelId}.configWrites=true`
            : "channels.<channel>.configWrites=true";
    return `⚠️ Config writes are disabled for ${channelLabel}. Set ${hint} to enable.`;
}
