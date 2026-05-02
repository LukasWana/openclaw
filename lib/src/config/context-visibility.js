"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveDefaultContextVisibility = resolveDefaultContextVisibility;
exports.resolveChannelContextVisibilityMode = resolveChannelContextVisibilityMode;
const account_lookup_js_1 = require("../routing/account-lookup.js");
const session_key_js_1 = require("../routing/session-key.js");
function resolveDefaultContextVisibility(cfg) {
    return cfg.channels?.defaults?.contextVisibility;
}
function resolveChannelContextVisibilityMode(params) {
    if (params.configuredContextVisibility) {
        return params.configuredContextVisibility;
    }
    const channelConfig = params.cfg.channels?.[params.channel];
    const accountId = (0, session_key_js_1.normalizeAccountId)(params.accountId);
    const accountMode = (0, account_lookup_js_1.resolveAccountEntry)(channelConfig?.accounts, accountId)?.contextVisibility;
    return (accountMode ??
        channelConfig?.contextVisibility ??
        resolveDefaultContextVisibility(params.cfg) ??
        "all");
}
