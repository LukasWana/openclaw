"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveChannelDefaultAccountId = resolveChannelDefaultAccountId;
exports.formatPairingApproveHint = formatPairingApproveHint;
exports.parseOptionalDelimitedEntries = parseOptionalDelimitedEntries;
exports.buildAccountScopedDmSecurityPolicy = buildAccountScopedDmSecurityPolicy;
const command_format_js_1 = require("../../cli/command-format.js");
const session_key_js_1 = require("../../routing/session-key.js");
// Channel docking helper: use this when selecting the default account for a plugin.
function resolveChannelDefaultAccountId(params) {
    const accountIds = params.accountIds ?? params.plugin.config.listAccountIds(params.cfg);
    return params.plugin.config.defaultAccountId?.(params.cfg) ?? accountIds[0] ?? session_key_js_1.DEFAULT_ACCOUNT_ID;
}
function formatPairingApproveHint(channelId) {
    const listCmd = (0, command_format_js_1.formatCliCommand)(`openclaw pairing list ${channelId}`);
    const approveCmd = (0, command_format_js_1.formatCliCommand)(`openclaw pairing approve ${channelId} <code>`);
    return `Approve via: ${listCmd} / ${approveCmd}`;
}
function parseOptionalDelimitedEntries(value) {
    if (!value?.trim()) {
        return undefined;
    }
    const parsed = value
        .split(/[\n,;]+/g)
        .map((entry) => entry.trim())
        .filter(Boolean);
    return parsed.length > 0 ? parsed : undefined;
}
function buildAccountScopedDmSecurityPolicy(params) {
    const resolvedAccountId = params.accountId ?? params.fallbackAccountId ?? session_key_js_1.DEFAULT_ACCOUNT_ID;
    const channelConfig = params.cfg.channels?.[params.channelKey];
    const useAccountPath = Boolean(channelConfig?.accounts?.[resolvedAccountId]);
    const basePath = useAccountPath
        ? `channels.${params.channelKey}.accounts.${resolvedAccountId}.`
        : `channels.${params.channelKey}.`;
    const allowFromPath = `${basePath}${params.allowFromPathSuffix ?? ""}`;
    const policyPath = params.policyPathSuffix != null ? `${basePath}${params.policyPathSuffix}` : undefined;
    return {
        policy: params.policy ?? params.defaultPolicy ?? "pairing",
        allowFrom: params.allowFrom ?? [],
        policyPath,
        allowFromPath,
        approveHint: params.approveHint ?? formatPairingApproveHint(params.approveChannelId ?? params.channelKey),
        normalizeEntry: params.normalizeEntry,
    };
}
