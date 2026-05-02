"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildChannelAccountSnapshot = buildChannelAccountSnapshot;
exports.formatChannelAllowFrom = formatChannelAllowFrom;
exports.resolveChannelAccountEnabled = resolveChannelAccountEnabled;
exports.resolveChannelAccountConfigured = resolveChannelAccountConfigured;
const string_normalization_js_1 = require("../shared/string-normalization.js");
const utils_js_1 = require("../utils.js");
const account_snapshot_fields_js_1 = require("./account-snapshot-fields.js");
function buildChannelAccountSnapshot(params) {
    const described = params.plugin.config.describeAccount?.(params.account, params.cfg);
    return {
        enabled: params.enabled,
        configured: params.configured,
        ...(0, account_snapshot_fields_js_1.projectSafeChannelAccountSnapshotFields)(params.account),
        ...described,
        accountId: params.accountId,
    };
}
function formatChannelAllowFrom(params) {
    if (params.plugin.config.formatAllowFrom) {
        return params.plugin.config.formatAllowFrom({
            cfg: params.cfg,
            accountId: params.accountId,
            allowFrom: params.allowFrom,
        });
    }
    return (0, string_normalization_js_1.normalizeStringEntries)(params.allowFrom);
}
function resolveChannelAccountEnabled(params) {
    if (params.plugin.config.isEnabled) {
        return params.plugin.config.isEnabled(params.account, params.cfg);
    }
    const enabled = (0, utils_js_1.isRecord)(params.account) ? params.account.enabled : undefined;
    return enabled !== false;
}
async function resolveChannelAccountConfigured(params) {
    if (params.plugin.config.isConfigured) {
        return await params.plugin.config.isConfigured(params.account, params.cfg);
    }
    if (params.readAccountConfiguredField) {
        const configured = (0, utils_js_1.isRecord)(params.account) ? params.account.configured : undefined;
        return configured !== false;
    }
    return true;
}
