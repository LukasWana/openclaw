"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveChannelCapabilities = resolveChannelCapabilities;
const index_js_1 = require("../channels/plugins/index.js");
const account_lookup_js_1 = require("../routing/account-lookup.js");
const session_key_js_1 = require("../routing/session-key.js");
const isStringArray = (value) => Array.isArray(value) && value.every((entry) => typeof entry === "string");
function normalizeCapabilities(capabilities) {
    // Handle object-format capabilities (e.g., { inlineButtons: "dm" }) gracefully.
    // Channel-specific handlers (like resolveTelegramInlineButtonsScope) process these separately.
    if (!isStringArray(capabilities)) {
        return undefined;
    }
    const normalized = capabilities.map((entry) => entry.trim()).filter(Boolean);
    return normalized.length > 0 ? normalized : undefined;
}
function resolveAccountCapabilities(params) {
    const cfg = params.cfg;
    if (!cfg) {
        return undefined;
    }
    const normalizedAccountId = (0, session_key_js_1.normalizeAccountId)(params.accountId);
    const accounts = cfg.accounts;
    if (accounts && typeof accounts === "object") {
        const match = (0, account_lookup_js_1.resolveAccountEntry)(accounts, normalizedAccountId);
        if (match) {
            return normalizeCapabilities(match.capabilities) ?? normalizeCapabilities(cfg.capabilities);
        }
    }
    return normalizeCapabilities(cfg.capabilities);
}
function resolveChannelCapabilities(params) {
    const cfg = params.cfg;
    const channel = (0, index_js_1.normalizeChannelId)(params.channel);
    if (!cfg || !channel) {
        return undefined;
    }
    const channelsConfig = cfg.channels;
    const channelConfig = (channelsConfig?.[channel] ?? cfg[channel]);
    return resolveAccountCapabilities({
        cfg: channelConfig,
        accountId: params.accountId,
    });
}
