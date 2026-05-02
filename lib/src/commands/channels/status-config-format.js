"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatConfigChannelsStatusLines = formatConfigChannelsStatusLines;
const account_snapshot_fields_js_1 = require("../../channels/account-snapshot-fields.js");
const index_js_1 = require("../../channels/plugins/index.js");
const status_js_1 = require("../../channels/plugins/status.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
function formatAccountLabel(params) {
    const base = params.accountId || "default";
    if (params.name?.trim()) {
        return `${base} (${params.name.trim()})`;
    }
    return base;
}
function formatChannelAccountLabel(params) {
    const channelText = (0, index_js_1.listChannelPlugins)().find((plugin) => plugin.id === params.channel)?.meta.label ??
        params.channel;
    return `${channelText} ${formatAccountLabel({
        accountId: params.accountId,
        name: params.name,
    })}`;
}
function appendEnabledConfiguredLinkedBits(bits, account) {
    if (typeof account.enabled === "boolean") {
        bits.push(account.enabled ? "enabled" : "disabled");
    }
    if (typeof account.configured === "boolean") {
        if (account.configured) {
            bits.push("configured");
            if ((0, account_snapshot_fields_js_1.hasConfiguredUnavailableCredentialStatus)(account)) {
                bits.push("secret unavailable in this command path");
            }
        }
        else {
            bits.push("not configured");
        }
    }
    if (typeof account.linked === "boolean") {
        bits.push(account.linked ? "linked" : "not linked");
    }
}
function appendModeBit(bits, account) {
    if (typeof account.mode === "string" && account.mode.length > 0) {
        bits.push(`mode:${account.mode}`);
    }
}
function appendTokenSourceBits(bits, account) {
    const appendSourceBit = (label, sourceKey, statusKey) => {
        const source = account[sourceKey];
        if (typeof source !== "string" || !source || source === "none") {
            return;
        }
        const status = account[statusKey];
        const unavailable = status === "configured_unavailable" ? " (unavailable)" : "";
        bits.push(`${label}:${source}${unavailable}`);
    };
    appendSourceBit("token", "tokenSource", "tokenStatus");
    appendSourceBit("bot", "botTokenSource", "botTokenStatus");
    appendSourceBit("app", "appTokenSource", "appTokenStatus");
    appendSourceBit("signing", "signingSecretSource", "signingSecretStatus");
}
function appendBaseUrlBit(bits, account) {
    if (typeof account.baseUrl === "string" && account.baseUrl) {
        bits.push(`url:${account.baseUrl}`);
    }
}
function buildChannelAccountLine(provider, account, bits) {
    const accountId = typeof account.accountId === "string" ? account.accountId : "default";
    const name = (0, string_coerce_js_1.normalizeOptionalString)(account.name) ?? "";
    const labelText = formatChannelAccountLabel({
        channel: provider,
        accountId,
        name: name || undefined,
    });
    return `- ${labelText}: ${bits.join(", ")}`;
}
async function formatConfigChannelsStatusLines(cfg, meta, opts) {
    const lines = [];
    lines.push(theme_js_1.theme.warn("Gateway not reachable; showing config-only status."));
    if (meta.path) {
        lines.push(`Config: ${meta.path}`);
    }
    if (meta.mode) {
        lines.push(`Mode: ${meta.mode}`);
    }
    if (meta.path || meta.mode) {
        lines.push("");
    }
    const accountLines = (provider, accounts) => accounts.map((account) => {
        const bits = [];
        appendEnabledConfiguredLinkedBits(bits, account);
        appendModeBit(bits, account);
        appendTokenSourceBits(bits, account);
        appendBaseUrlBit(bits, account);
        return buildChannelAccountLine(provider, account, bits);
    });
    const plugins = (0, index_js_1.listChannelPlugins)();
    const sourceConfig = opts?.sourceConfig ?? cfg;
    for (const plugin of plugins) {
        const accountIds = plugin.config.listAccountIds(cfg);
        if (!accountIds.length) {
            continue;
        }
        const snapshots = [];
        for (const accountId of accountIds) {
            const sourceSnapshot = await (0, status_js_1.buildReadOnlySourceChannelAccountSnapshot)({
                plugin,
                cfg: sourceConfig,
                accountId,
            });
            const resolvedSnapshot = await (0, status_js_1.buildChannelAccountSnapshot)({
                plugin,
                cfg,
                accountId,
            });
            snapshots.push(sourceSnapshot &&
                (0, account_snapshot_fields_js_1.hasConfiguredUnavailableCredentialStatus)(sourceSnapshot) &&
                (!(0, account_snapshot_fields_js_1.hasResolvedCredentialValue)(resolvedSnapshot) ||
                    (sourceSnapshot.configured === true && resolvedSnapshot.configured === false))
                ? sourceSnapshot
                : resolvedSnapshot);
        }
        if (snapshots.length > 0) {
            lines.push(...accountLines(plugin.id, snapshots));
        }
    }
    lines.push("");
    lines.push(`Tip: ${(0, links_js_1.formatDocsLink)("/cli#status", "status --deep")} adds gateway health probes to status output (requires a reachable gateway).`);
    return lines;
}
