"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildChannelsTable = buildChannelsTable;
const node_fs_1 = __importDefault(require("node:fs"));
const account_snapshot_fields_js_1 = require("../../channels/account-snapshot-fields.js");
const account_summary_js_1 = require("../../channels/account-summary.js");
const helpers_js_1 = require("../../channels/plugins/helpers.js");
const index_js_1 = require("../../channels/plugins/index.js");
const read_only_account_inspect_js_1 = require("../../channels/read-only-account-inspect.js");
const record_coerce_js_1 = require("../../shared/record-coerce.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const channels_token_summary_js_1 = require("./channels-token-summary.js");
const format_js_1 = require("./format.js");
function existsSyncMaybe(p) {
    const path = (0, string_coerce_js_1.normalizeOptionalString)(p) ?? "";
    if (!path) {
        return null;
    }
    try {
        return node_fs_1.default.existsSync(path);
    }
    catch {
        return null;
    }
}
async function inspectChannelAccount(plugin, cfg, accountId) {
    return (plugin.config.inspectAccount?.(cfg, accountId) ??
        (await (0, read_only_account_inspect_js_1.inspectReadOnlyChannelAccount)({
            channelId: plugin.id,
            cfg,
            accountId,
        })));
}
async function resolveChannelAccountRow(params) {
    const { plugin, cfg, sourceConfig, accountId } = params;
    const sourceInspectedAccount = await inspectChannelAccount(plugin, sourceConfig, accountId);
    const resolvedInspectedAccount = await inspectChannelAccount(plugin, cfg, accountId);
    const resolvedInspection = resolvedInspectedAccount;
    const sourceInspection = sourceInspectedAccount;
    const resolvedAccount = resolvedInspectedAccount ?? plugin.config.resolveAccount(cfg, accountId);
    const useSourceUnavailableAccount = Boolean(sourceInspectedAccount &&
        (0, account_snapshot_fields_js_1.hasConfiguredUnavailableCredentialStatus)(sourceInspectedAccount) &&
        (!(0, account_snapshot_fields_js_1.hasResolvedCredentialValue)(resolvedAccount) ||
            (sourceInspection?.configured === true && resolvedInspection?.configured === false)));
    const account = useSourceUnavailableAccount ? sourceInspectedAccount : resolvedAccount;
    const selectedInspection = useSourceUnavailableAccount ? sourceInspection : resolvedInspection;
    const enabled = selectedInspection?.enabled ?? (0, account_summary_js_1.resolveChannelAccountEnabled)({ plugin, account, cfg });
    const configured = selectedInspection?.configured ??
        (await (0, account_summary_js_1.resolveChannelAccountConfigured)({
            plugin,
            account,
            cfg,
            readAccountConfiguredField: true,
        }));
    const snapshot = (0, account_summary_js_1.buildChannelAccountSnapshot)({
        plugin,
        cfg,
        accountId,
        account,
        enabled,
        configured,
    });
    return { accountId, account, enabled, configured, snapshot };
}
const formatAccountLabel = (params) => {
    const base = params.accountId || "default";
    if (params.name?.trim()) {
        return `${base} (${params.name.trim()})`;
    }
    return base;
};
const buildAccountNotes = (params) => {
    const { plugin, cfg, entry } = params;
    const notes = [];
    const snapshot = entry.snapshot;
    if (snapshot.enabled === false) {
        notes.push("disabled");
    }
    if (snapshot.dmPolicy) {
        notes.push(`dm:${snapshot.dmPolicy}`);
    }
    if (snapshot.tokenSource && snapshot.tokenSource !== "none") {
        notes.push(`token:${snapshot.tokenSource}`);
    }
    if (snapshot.botTokenSource && snapshot.botTokenSource !== "none") {
        notes.push(`bot:${snapshot.botTokenSource}`);
    }
    if (snapshot.appTokenSource && snapshot.appTokenSource !== "none") {
        notes.push(`app:${snapshot.appTokenSource}`);
    }
    if (snapshot.signingSecretSource &&
        snapshot.signingSecretSource !== "none" /* pragma: allowlist secret */) {
        notes.push(`signing:${snapshot.signingSecretSource}`);
    }
    if ((0, account_snapshot_fields_js_1.hasConfiguredUnavailableCredentialStatus)(entry.account)) {
        notes.push("secret unavailable in this command path");
    }
    if (snapshot.baseUrl) {
        notes.push(snapshot.baseUrl);
    }
    if (snapshot.port != null) {
        notes.push(`port:${snapshot.port}`);
    }
    if (snapshot.cliPath) {
        notes.push(`cli:${snapshot.cliPath}`);
    }
    if (snapshot.dbPath) {
        notes.push(`db:${snapshot.dbPath}`);
    }
    const allowFrom = plugin.config.resolveAllowFrom?.({ cfg, accountId: snapshot.accountId }) ?? snapshot.allowFrom;
    if (allowFrom?.length) {
        const formatted = (0, account_summary_js_1.formatChannelAllowFrom)({
            plugin,
            cfg,
            accountId: snapshot.accountId,
            allowFrom,
        }).slice(0, 3);
        if (formatted.length > 0) {
            notes.push(`allow:${formatted.join(",")}`);
        }
    }
    return notes;
};
function resolveLinkFields(summary) {
    const rec = (0, record_coerce_js_1.asRecord)(summary);
    const linked = typeof rec.linked === "boolean" ? rec.linked : null;
    const authAgeMs = typeof rec.authAgeMs === "number" ? rec.authAgeMs : null;
    const self = (0, record_coerce_js_1.asRecord)(rec.self);
    const selfE164 = typeof self.e164 === "string" && self.e164.trim() ? self.e164.trim() : null;
    return { linked, authAgeMs, selfE164 };
}
function collectMissingPaths(accounts) {
    const missing = [];
    for (const entry of accounts) {
        const accountRec = (0, record_coerce_js_1.asRecord)(entry.account);
        const snapshotRec = (0, record_coerce_js_1.asRecord)(entry.snapshot);
        for (const key of [
            "tokenFile",
            "botTokenFile",
            "appTokenFile",
            "cliPath",
            "dbPath",
            "authDir",
        ]) {
            const raw = accountRec[key] ?? snapshotRec[key];
            const ok = existsSyncMaybe(raw);
            if (ok === false) {
                missing.push(String(raw));
            }
        }
    }
    return missing;
}
// `status --all` channels table.
// Keep this generic: channel-specific rules belong in the channel plugin.
async function buildChannelsTable(cfg, opts) {
    const showSecrets = opts?.showSecrets === true;
    const rows = [];
    const details = [];
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        const accountIds = plugin.config.listAccountIds(cfg);
        const defaultAccountId = (0, helpers_js_1.resolveChannelDefaultAccountId)({
            plugin,
            cfg,
            accountIds,
        });
        const resolvedAccountIds = accountIds.length > 0 ? accountIds : [defaultAccountId];
        const accounts = [];
        const sourceConfig = opts?.sourceConfig ?? cfg;
        for (const accountId of resolvedAccountIds) {
            accounts.push(await resolveChannelAccountRow({
                plugin,
                cfg,
                sourceConfig,
                accountId,
            }));
        }
        const anyEnabled = accounts.some((a) => a.enabled);
        const enabledAccounts = accounts.filter((a) => a.enabled);
        const configuredAccounts = enabledAccounts.filter((a) => a.configured);
        const unavailableConfiguredAccounts = enabledAccounts.filter((a) => (0, account_snapshot_fields_js_1.hasConfiguredUnavailableCredentialStatus)(a.account));
        const defaultEntry = accounts.find((a) => a.accountId === defaultAccountId) ?? accounts[0];
        const summary = plugin.status?.buildChannelSummary
            ? await plugin.status.buildChannelSummary({
                account: defaultEntry?.account ?? {},
                cfg,
                defaultAccountId,
                snapshot: defaultEntry?.snapshot ?? { accountId: defaultAccountId },
            })
            : undefined;
        const link = resolveLinkFields(summary);
        const missingPaths = collectMissingPaths(enabledAccounts);
        const tokenSummary = (0, channels_token_summary_js_1.summarizeTokenConfig)({
            accounts,
            showSecrets,
        });
        const issues = plugin.status?.collectStatusIssues
            ? plugin.status.collectStatusIssues(accounts.map((a) => a.snapshot))
            : [];
        const label = plugin.meta.label ?? plugin.id;
        const state = (() => {
            if (!anyEnabled) {
                return "off";
            }
            if (missingPaths.length > 0) {
                return "warn";
            }
            if (issues.length > 0) {
                return "warn";
            }
            if (unavailableConfiguredAccounts.length > 0) {
                return "warn";
            }
            if (link.linked === false) {
                return "setup";
            }
            if (tokenSummary.state) {
                return tokenSummary.state;
            }
            if (link.linked === true) {
                return "ok";
            }
            if (configuredAccounts.length > 0) {
                return "ok";
            }
            return "setup";
        })();
        const detail = (() => {
            if (!anyEnabled) {
                if (!defaultEntry) {
                    return "disabled";
                }
                return plugin.config.disabledReason?.(defaultEntry.account, cfg) ?? "disabled";
            }
            if (missingPaths.length > 0) {
                return `missing file (${missingPaths[0]})`;
            }
            if (issues.length > 0) {
                return issues[0]?.message ?? "misconfigured";
            }
            if (link.linked !== null) {
                const base = link.linked ? "linked" : "not linked";
                const extra = [];
                if (link.linked && link.selfE164) {
                    extra.push(link.selfE164);
                }
                if (link.linked && link.authAgeMs != null && link.authAgeMs >= 0) {
                    extra.push(`auth ${(0, format_js_1.formatTimeAgo)(link.authAgeMs)}`);
                }
                if (accounts.length > 1 || plugin.meta.forceAccountBinding) {
                    extra.push(`accounts ${accounts.length || 1}`);
                }
                return extra.length > 0 ? `${base} · ${extra.join(" · ")}` : base;
            }
            if (unavailableConfiguredAccounts.length > 0) {
                if (tokenSummary.detail?.includes("unavailable")) {
                    return tokenSummary.detail;
                }
                return `configured credentials unavailable in this command path · accounts ${unavailableConfiguredAccounts.length}`;
            }
            if (tokenSummary.detail) {
                return tokenSummary.detail;
            }
            if (configuredAccounts.length > 0) {
                const head = "configured";
                if (accounts.length <= 1 && !plugin.meta.forceAccountBinding) {
                    return head;
                }
                return `${head} · accounts ${configuredAccounts.length}/${enabledAccounts.length || 1}`;
            }
            const reason = defaultEntry && plugin.config.unconfiguredReason
                ? plugin.config.unconfiguredReason(defaultEntry.account, cfg)
                : null;
            return reason ?? "not configured";
        })();
        rows.push({
            id: plugin.id,
            label,
            enabled: anyEnabled,
            state,
            detail,
        });
        if (configuredAccounts.length > 0) {
            details.push({
                title: `${label} accounts`,
                columns: ["Account", "Status", "Notes"],
                rows: configuredAccounts.map((entry) => {
                    const notes = buildAccountNotes({ plugin, cfg, entry });
                    return {
                        Account: formatAccountLabel({
                            accountId: entry.accountId,
                            name: entry.snapshot.name,
                        }),
                        Status: entry.enabled && !(0, account_snapshot_fields_js_1.hasConfiguredUnavailableCredentialStatus)(entry.account)
                            ? "OK"
                            : "WARN",
                        Notes: notes.join(" · "),
                    };
                }),
            });
        }
    }
    return {
        rows,
        details,
    };
}
