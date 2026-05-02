"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatHealthChannelLines = void 0;
exports.formatHealthCheckFailure = formatHealthCheckFailure;
const index_js_1 = require("../channels/plugins/index.js");
const record_coerce_js_1 = require("../shared/record-coerce.js");
const theme_js_1 = require("../terminal/theme.js");
const formatKv = (line, rich) => {
    const idx = line.indexOf(": ");
    if (idx <= 0) {
        return (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, line);
    }
    const key = line.slice(0, idx);
    const value = line.slice(idx + 2);
    const valueColor = key === "Gateway target" || key === "Config"
        ? theme_js_1.theme.command
        : key === "Source"
            ? theme_js_1.theme.muted
            : theme_js_1.theme.info;
    return `${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, `${key}:`)} ${(0, theme_js_1.colorize)(rich, valueColor, value)}`;
};
function formatHealthCheckFailure(err, opts = {}) {
    const rich = opts.rich ?? (0, theme_js_1.isRich)();
    const raw = String(err);
    const message = err instanceof Error ? err.message : raw;
    if (!rich) {
        return `Health check failed: ${raw}`;
    }
    const lines = message
        .split("\n")
        .map((l) => l.trimEnd())
        .filter(Boolean);
    const detailsIdx = lines.findIndex((l) => l.startsWith("Gateway target: "));
    const summaryLines = (detailsIdx >= 0 ? lines.slice(0, detailsIdx) : lines)
        .map((l) => l.trim())
        .filter(Boolean);
    const detailLines = detailsIdx >= 0 ? lines.slice(detailsIdx) : [];
    const summary = summaryLines.length > 0 ? summaryLines.join(" ") : message;
    const header = (0, theme_js_1.colorize)(rich, theme_js_1.theme.error.bold, "Health check failed");
    const out = [`${header}: ${summary}`];
    for (const line of detailLines) {
        out.push(`  ${formatKv(line, rich)}`);
    }
    return out.join("\n");
}
const formatProbeLine = (probe, opts = {}) => {
    const record = (0, record_coerce_js_1.asNullableRecord)(probe);
    if (!record) {
        return null;
    }
    const ok = typeof record.ok === "boolean" ? record.ok : undefined;
    if (ok === undefined) {
        return null;
    }
    const elapsedMs = typeof record.elapsedMs === "number" ? record.elapsedMs : null;
    const status = typeof record.status === "number" ? record.status : null;
    const error = typeof record.error === "string" ? record.error : null;
    const bot = (0, record_coerce_js_1.asNullableRecord)(record.bot);
    const botUsername = bot && typeof bot.username === "string" ? bot.username : null;
    const webhook = (0, record_coerce_js_1.asNullableRecord)(record.webhook);
    const webhookUrl = webhook && typeof webhook.url === "string" ? webhook.url : null;
    const usernames = new Set();
    if (botUsername) {
        usernames.add(botUsername);
    }
    for (const extra of opts.botUsernames ?? []) {
        if (extra) {
            usernames.add(extra);
        }
    }
    if (ok) {
        let label = "ok";
        if (usernames.size > 0) {
            label += ` (@${Array.from(usernames).join(", @")})`;
        }
        if (elapsedMs != null) {
            label += ` (${elapsedMs}ms)`;
        }
        if (webhookUrl) {
            label += ` - webhook ${webhookUrl}`;
        }
        return label;
    }
    let label = `failed (${status ?? "unknown"})`;
    if (error) {
        label += ` - ${error}`;
    }
    return label;
};
const formatAccountProbeTiming = (summary) => {
    const probe = (0, record_coerce_js_1.asNullableRecord)(summary.probe);
    if (!probe) {
        return null;
    }
    const elapsedMs = typeof probe.elapsedMs === "number" ? Math.round(probe.elapsedMs) : null;
    const ok = typeof probe.ok === "boolean" ? probe.ok : null;
    if (elapsedMs == null && ok !== true) {
        return null;
    }
    const accountId = summary.accountId || "default";
    const botRecord = (0, record_coerce_js_1.asNullableRecord)(probe.bot);
    const botUsername = botRecord && typeof botRecord.username === "string" ? botRecord.username : null;
    const handle = botUsername ? `@${botUsername}` : accountId;
    const timing = elapsedMs != null ? `${elapsedMs}ms` : "ok";
    return `${handle}:${accountId}:${timing}`;
};
const isProbeFailure = (summary) => {
    const probe = (0, record_coerce_js_1.asNullableRecord)(summary.probe);
    if (!probe) {
        return false;
    }
    const ok = typeof probe.ok === "boolean" ? probe.ok : null;
    return ok === false;
};
const formatHealthChannelLines = (summary, opts = {}) => {
    const channels = summary.channels ?? {};
    const channelOrder = summary.channelOrder?.length > 0 ? summary.channelOrder : Object.keys(channels);
    const accountMode = opts.accountMode ?? "default";
    const lines = [];
    for (const channelId of channelOrder) {
        const channelSummary = channels[channelId];
        if (!channelSummary) {
            continue;
        }
        const plugin = (0, index_js_1.getChannelPlugin)(channelId);
        const label = summary.channelLabels?.[channelId] ?? plugin?.meta.label ?? channelId;
        const accountSummaries = channelSummary.accounts ?? {};
        const accountIds = opts.accountIdsByChannel?.[channelId];
        const filteredSummaries = accountIds && accountIds.length > 0
            ? accountIds
                .map((accountId) => accountSummaries[accountId])
                .filter((entry) => Boolean(entry))
            : undefined;
        const listSummaries = accountMode === "all"
            ? Object.values(accountSummaries)
            : (filteredSummaries ?? (channelSummary.accounts ? Object.values(accountSummaries) : []));
        const baseSummary = filteredSummaries && filteredSummaries.length > 0 ? filteredSummaries[0] : channelSummary;
        const botUsernames = listSummaries
            ? listSummaries
                .map((account) => {
                const probeRecord = (0, record_coerce_js_1.asNullableRecord)(account.probe);
                const bot = probeRecord ? (0, record_coerce_js_1.asNullableRecord)(probeRecord.bot) : null;
                return bot && typeof bot.username === "string" ? bot.username : null;
            })
                .filter((value) => Boolean(value))
            : [];
        const linked = typeof baseSummary.linked === "boolean" ? baseSummary.linked : null;
        if (linked !== null) {
            if (linked) {
                const authAgeMs = typeof baseSummary.authAgeMs === "number" ? baseSummary.authAgeMs : null;
                const authLabel = authAgeMs != null ? ` (auth age ${Math.round(authAgeMs / 60000)}m)` : "";
                lines.push(`${label}: linked${authLabel}`);
            }
            else {
                lines.push(`${label}: not linked`);
            }
            continue;
        }
        const configured = typeof baseSummary.configured === "boolean" ? baseSummary.configured : null;
        if (configured === false) {
            lines.push(`${label}: not configured`);
            continue;
        }
        const accountTimings = accountMode === "all"
            ? listSummaries
                .map((account) => formatAccountProbeTiming(account))
                .filter((value) => Boolean(value))
            : [];
        const failedSummary = listSummaries.find((summary) => isProbeFailure(summary));
        if (failedSummary) {
            const failureLine = formatProbeLine(failedSummary.probe, { botUsernames });
            if (failureLine) {
                lines.push(`${label}: ${failureLine}`);
                continue;
            }
        }
        if (accountTimings.length > 0) {
            lines.push(`${label}: ok (${accountTimings.join(", ")})`);
            continue;
        }
        const probeLine = formatProbeLine(baseSummary.probe, { botUsernames });
        if (probeLine) {
            lines.push(`${label}: ${probeLine}`);
            continue;
        }
        if (configured === true) {
            lines.push(`${label}: configured`);
            continue;
        }
        lines.push(`${label}: unknown`);
    }
    return lines;
};
exports.formatHealthChannelLines = formatHealthChannelLines;
