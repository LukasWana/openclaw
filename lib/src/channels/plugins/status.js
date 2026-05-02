"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildReadOnlySourceChannelAccountSnapshot = buildReadOnlySourceChannelAccountSnapshot;
exports.buildChannelAccountSnapshot = buildChannelAccountSnapshot;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const account_snapshot_fields_js_1 = require("../account-snapshot-fields.js");
const read_only_account_inspect_js_1 = require("../read-only-account-inspect.js");
// Channel docking: status snapshots flow through plugin.status hooks here.
async function buildSnapshotFromAccount(params) {
    if (params.plugin.status?.buildAccountSnapshot) {
        const snapshot = await params.plugin.status.buildAccountSnapshot({
            account: params.account,
            cfg: params.cfg,
            runtime: params.runtime,
            probe: params.probe,
            audit: params.audit,
        });
        return (0, string_coerce_js_1.normalizeOptionalString)(snapshot.accountId)
            ? snapshot
            : {
                ...snapshot,
                accountId: params.accountId,
            };
    }
    const enabled = params.plugin.config.isEnabled
        ? params.plugin.config.isEnabled(params.account, params.cfg)
        : params.account && typeof params.account === "object"
            ? params.account.enabled
            : undefined;
    const configured = params.account && typeof params.account === "object" && "configured" in params.account
        ? params.account.configured
        : params.plugin.config.isConfigured
            ? await params.plugin.config.isConfigured(params.account, params.cfg)
            : undefined;
    return {
        accountId: params.accountId,
        enabled,
        configured,
        ...(0, account_snapshot_fields_js_1.projectSafeChannelAccountSnapshotFields)(params.account),
    };
}
async function inspectChannelAccount(params) {
    return (params.plugin.config.inspectAccount?.(params.cfg, params.accountId) ??
        (await (0, read_only_account_inspect_js_1.inspectReadOnlyChannelAccount)({
            channelId: params.plugin.id,
            cfg: params.cfg,
            accountId: params.accountId,
        })));
}
async function buildReadOnlySourceChannelAccountSnapshot(params) {
    const inspectedAccount = await inspectChannelAccount(params);
    if (!inspectedAccount) {
        return null;
    }
    return await buildSnapshotFromAccount({
        ...params,
        account: inspectedAccount,
    });
}
async function buildChannelAccountSnapshot(params) {
    const inspectedAccount = await inspectChannelAccount(params);
    const account = inspectedAccount ?? params.plugin.config.resolveAccount(params.cfg, params.accountId);
    return await buildSnapshotFromAccount({
        ...params,
        account,
    });
}
