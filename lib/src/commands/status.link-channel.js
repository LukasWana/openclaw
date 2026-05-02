"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveLinkChannelContext = resolveLinkChannelContext;
const index_js_1 = require("../channels/plugins/index.js");
const channel_account_context_js_1 = require("./channel-account-context.js");
async function resolveLinkChannelContext(cfg) {
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        const { defaultAccountId, account, enabled, configured } = await (0, channel_account_context_js_1.resolveDefaultChannelAccountContext)(plugin, cfg, {
            mode: "read_only",
            commandName: "status",
        });
        const snapshot = plugin.config.describeAccount
            ? plugin.config.describeAccount(account, cfg)
            : {
                accountId: defaultAccountId,
                enabled,
                configured,
            };
        const summary = plugin.status?.buildChannelSummary
            ? await plugin.status.buildChannelSummary({
                account,
                cfg,
                defaultAccountId,
                snapshot,
            })
            : undefined;
        const summaryRecord = summary;
        const linked = summaryRecord && typeof summaryRecord.linked === "boolean" ? summaryRecord.linked : null;
        if (linked === null) {
            continue;
        }
        const authAgeMs = summaryRecord && typeof summaryRecord.authAgeMs === "number" ? summaryRecord.authAgeMs : null;
        return { linked, authAgeMs, account, accountId: defaultAccountId, plugin };
    }
    return null;
}
