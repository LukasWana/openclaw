"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildChannelSummary = buildChannelSummary;
const account_snapshot_fields_js_1 = require("../channels/account-snapshot-fields.js");
const account_summary_js_1 = require("../channels/account-summary.js");
const index_js_1 = require("../channels/plugins/index.js");
const read_only_account_inspect_js_1 = require("../channels/read-only-account-inspect.js");
const config_js_1 = require("../config/config.js");
const session_key_js_1 = require("../routing/session-key.js");
const theme_js_1 = require("../terminal/theme.js");
const format_relative_ts_1 = require("./format-time/format-relative.ts");
const DEFAULT_OPTIONS = {
    colorize: false,
    includeAllowFrom: false,
};
const formatAccountLabel = (params) => {
    const base = params.accountId || session_key_js_1.DEFAULT_ACCOUNT_ID;
    if (params.name?.trim()) {
        return `${base} (${params.name.trim()})`;
    }
    return base;
};
const accountLine = (label, details) => `  - ${label}${details.length ? ` (${details.join(", ")})` : ""}`;
const buildAccountDetails = (params) => {
    const details = [];
    const snapshot = params.entry.snapshot;
    if (snapshot.enabled === false) {
        details.push("disabled");
    }
    if (snapshot.dmPolicy) {
        details.push(`dm:${snapshot.dmPolicy}`);
    }
    if (snapshot.tokenSource && snapshot.tokenSource !== "none") {
        details.push(`token:${snapshot.tokenSource}`);
    }
    if (snapshot.botTokenSource && snapshot.botTokenSource !== "none") {
        details.push(`bot:${snapshot.botTokenSource}`);
    }
    if (snapshot.appTokenSource && snapshot.appTokenSource !== "none") {
        details.push(`app:${snapshot.appTokenSource}`);
    }
    if (snapshot.signingSecretSource &&
        snapshot.signingSecretSource !== "none" /* pragma: allowlist secret */) {
        details.push(`signing:${snapshot.signingSecretSource}`);
    }
    if ((0, account_snapshot_fields_js_1.hasConfiguredUnavailableCredentialStatus)(params.entry.account)) {
        details.push("secret unavailable in this command path");
    }
    if (snapshot.baseUrl) {
        details.push(snapshot.baseUrl);
    }
    if (snapshot.port != null) {
        details.push(`port:${snapshot.port}`);
    }
    if (snapshot.cliPath) {
        details.push(`cli:${snapshot.cliPath}`);
    }
    if (snapshot.dbPath) {
        details.push(`db:${snapshot.dbPath}`);
    }
    if (params.includeAllowFrom && snapshot.allowFrom?.length) {
        const formatted = (0, account_summary_js_1.formatChannelAllowFrom)({
            plugin: params.plugin,
            cfg: params.cfg,
            accountId: snapshot.accountId,
            allowFrom: snapshot.allowFrom,
        }).slice(0, 2);
        if (formatted.length > 0) {
            details.push(`allow:${formatted.join(",")}`);
        }
    }
    return details;
};
async function inspectChannelAccount(plugin, cfg, accountId) {
    return (plugin.config.inspectAccount?.(cfg, accountId) ??
        (await (0, read_only_account_inspect_js_1.inspectReadOnlyChannelAccount)({
            channelId: plugin.id,
            cfg,
            accountId,
        })));
}
async function buildChannelSummary(cfg, options) {
    const effective = cfg ?? (0, config_js_1.loadConfig)();
    const lines = [];
    const resolved = { ...DEFAULT_OPTIONS, ...options };
    const tint = (value, color) => resolved.colorize && color ? color(value) : value;
    const sourceConfig = options?.sourceConfig ?? effective;
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        const accountIds = plugin.config.listAccountIds(effective);
        const defaultAccountId = plugin.config.defaultAccountId?.(effective) ?? accountIds[0] ?? session_key_js_1.DEFAULT_ACCOUNT_ID;
        const resolvedAccountIds = accountIds.length > 0 ? accountIds : [defaultAccountId];
        const entries = [];
        for (const accountId of resolvedAccountIds) {
            const sourceInspectedAccount = await inspectChannelAccount(plugin, sourceConfig, accountId);
            const resolvedInspectedAccount = await inspectChannelAccount(plugin, effective, accountId);
            const resolvedInspection = resolvedInspectedAccount;
            const sourceInspection = sourceInspectedAccount;
            const resolvedAccount = resolvedInspectedAccount ?? plugin.config.resolveAccount(effective, accountId);
            const useSourceUnavailableAccount = Boolean(sourceInspectedAccount &&
                (0, account_snapshot_fields_js_1.hasConfiguredUnavailableCredentialStatus)(sourceInspectedAccount) &&
                (!(0, account_snapshot_fields_js_1.hasResolvedCredentialValue)(resolvedAccount) ||
                    (sourceInspection?.configured === true && resolvedInspection?.configured === false)));
            const account = useSourceUnavailableAccount ? sourceInspectedAccount : resolvedAccount;
            const selectedInspection = useSourceUnavailableAccount
                ? sourceInspection
                : resolvedInspection;
            const enabled = selectedInspection?.enabled ??
                (0, account_summary_js_1.resolveChannelAccountEnabled)({ plugin, account, cfg: effective });
            const configured = selectedInspection?.configured ??
                (await (0, account_summary_js_1.resolveChannelAccountConfigured)({
                    plugin,
                    account,
                    cfg: effective,
                    readAccountConfiguredField: true,
                }));
            const snapshot = (0, account_summary_js_1.buildChannelAccountSnapshot)({
                plugin,
                account,
                cfg: effective,
                accountId,
                enabled,
                configured,
            });
            entries.push({ accountId, account, enabled, configured, snapshot });
        }
        const configuredEntries = entries.filter((entry) => entry.configured);
        const anyEnabled = entries.some((entry) => entry.enabled);
        const fallbackEntry = entries.find((entry) => entry.accountId === defaultAccountId) ?? entries[0];
        const summary = plugin.status?.buildChannelSummary
            ? await plugin.status.buildChannelSummary({
                account: fallbackEntry?.account ?? {},
                cfg: effective,
                defaultAccountId,
                snapshot: fallbackEntry?.snapshot ?? { accountId: defaultAccountId },
            })
            : undefined;
        const summaryRecord = summary;
        const linked = summaryRecord && typeof summaryRecord.linked === "boolean" ? summaryRecord.linked : null;
        const configured = summaryRecord && typeof summaryRecord.configured === "boolean"
            ? summaryRecord.configured
            : configuredEntries.length > 0;
        const status = !anyEnabled
            ? "disabled"
            : linked !== null
                ? linked
                    ? "linked"
                    : "not linked"
                : configured
                    ? "configured"
                    : "not configured";
        const statusColor = status === "linked" || status === "configured"
            ? theme_js_1.theme.success
            : status === "not linked"
                ? theme_js_1.theme.error
                : theme_js_1.theme.muted;
        const baseLabel = plugin.meta.label ?? plugin.id;
        let line = `${baseLabel}: ${status}`;
        const authAgeMs = summaryRecord && typeof summaryRecord.authAgeMs === "number" ? summaryRecord.authAgeMs : null;
        const self = summaryRecord?.self;
        if (self?.e164) {
            line += ` ${self.e164}`;
        }
        if (authAgeMs != null && authAgeMs >= 0) {
            line += ` auth ${(0, format_relative_ts_1.formatTimeAgo)(authAgeMs)}`;
        }
        lines.push(tint(line, statusColor));
        if (configuredEntries.length > 0) {
            for (const entry of configuredEntries) {
                const details = buildAccountDetails({
                    entry,
                    plugin,
                    cfg: effective,
                    includeAllowFrom: resolved.includeAllowFrom,
                });
                lines.push(accountLine(formatAccountLabel({
                    accountId: entry.accountId,
                    name: entry.snapshot.name,
                }), details));
            }
        }
    }
    return lines;
}
