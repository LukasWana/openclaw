"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scanEmptyAllowlistPolicyWarnings = scanEmptyAllowlistPolicyWarnings;
const empty_allowlist_policy_js_1 = require("./empty-allowlist-policy.js");
const object_js_1 = require("./object.js");
function scanEmptyAllowlistPolicyWarnings(cfg, params) {
    const channels = cfg.channels;
    if (!channels || typeof channels !== "object") {
        return [];
    }
    const warnings = [];
    const checkAccount = (account, prefix, channelName, parent) => {
        const accountDm = (0, object_js_1.asObjectRecord)(account.dm);
        const parentDm = (0, object_js_1.asObjectRecord)(parent?.dm);
        const dmPolicy = account.dmPolicy ??
            accountDm?.policy ??
            parent?.dmPolicy ??
            parentDm?.policy ??
            undefined;
        const effectiveAllowFrom = account.allowFrom ??
            parent?.allowFrom ??
            accountDm?.allowFrom ??
            parentDm?.allowFrom ??
            undefined;
        warnings.push(...(0, empty_allowlist_policy_js_1.collectEmptyAllowlistPolicyWarningsForAccount)({
            account,
            channelName,
            doctorFixCommand: params.doctorFixCommand,
            parent,
            prefix,
        }));
        if (params.extraWarningsForAccount) {
            warnings.push(...params.extraWarningsForAccount({
                account,
                channelName,
                dmPolicy,
                effectiveAllowFrom,
                parent,
                prefix,
            }));
        }
    };
    for (const [channelName, channelConfig] of Object.entries(channels)) {
        if (!channelConfig || typeof channelConfig !== "object") {
            continue;
        }
        checkAccount(channelConfig, `channels.${channelName}`, channelName);
        const accounts = (0, object_js_1.asObjectRecord)(channelConfig.accounts);
        if (!accounts) {
            continue;
        }
        for (const [accountId, account] of Object.entries(accounts)) {
            if (!account || typeof account !== "object") {
                continue;
            }
            checkAccount(account, `channels.${channelName}.accounts.${accountId}`, channelName, channelConfig);
        }
    }
    return warnings;
}
