"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.channelsListCommand = channelsListCommand;
const auth_profiles_js_1 = require("../../agents/auth-profiles.js");
const exposure_js_1 = require("../../channels/plugins/exposure.js");
const index_js_1 = require("../../channels/plugins/index.js");
const status_js_1 = require("../../channels/plugins/status.js");
const progress_js_1 = require("../../cli/progress.js");
const provider_usage_js_1 = require("../../infra/provider-usage.js");
const runtime_js_1 = require("../../runtime.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const shared_js_1 = require("./shared.js");
const colorValue = (value) => {
    if (value === "none") {
        return theme_js_1.theme.error(value);
    }
    if (value === "env") {
        return theme_js_1.theme.accent(value);
    }
    return theme_js_1.theme.success(value);
};
function formatEnabled(value) {
    return value === false ? theme_js_1.theme.error("disabled") : theme_js_1.theme.success("enabled");
}
function formatConfigured(value) {
    return value ? theme_js_1.theme.success("configured") : theme_js_1.theme.warn("not configured");
}
function formatTokenSource(source) {
    const value = source || "none";
    return `token=${colorValue(value)}`;
}
function formatSource(label, source) {
    const value = source || "none";
    return `${label}=${colorValue(value)}`;
}
function formatLinked(value) {
    return value ? theme_js_1.theme.success("linked") : theme_js_1.theme.warn("not linked");
}
function shouldShowConfigured(channel) {
    return (0, exposure_js_1.isChannelVisibleInConfiguredLists)(channel.meta);
}
function formatAccountLine(params) {
    const { channel, snapshot } = params;
    const label = (0, shared_js_1.formatChannelAccountLabel)({
        channel: channel.id,
        accountId: snapshot.accountId,
        name: snapshot.name,
        channelStyle: theme_js_1.theme.accent,
        accountStyle: theme_js_1.theme.heading,
    });
    const bits = [];
    if (snapshot.linked !== undefined) {
        bits.push(formatLinked(snapshot.linked));
    }
    if (shouldShowConfigured(channel) && typeof snapshot.configured === "boolean") {
        bits.push(formatConfigured(snapshot.configured));
    }
    if (snapshot.tokenSource) {
        bits.push(formatTokenSource(snapshot.tokenSource));
    }
    if (snapshot.botTokenSource) {
        bits.push(formatSource("bot", snapshot.botTokenSource));
    }
    if (snapshot.appTokenSource) {
        bits.push(formatSource("app", snapshot.appTokenSource));
    }
    if (snapshot.baseUrl) {
        bits.push(`base=${theme_js_1.theme.muted(snapshot.baseUrl)}`);
    }
    if (typeof snapshot.enabled === "boolean") {
        bits.push(formatEnabled(snapshot.enabled));
    }
    return `- ${label}: ${bits.join(", ")}`;
}
async function loadUsageWithProgress(runtime) {
    try {
        return await (0, progress_js_1.withProgress)({ label: "Fetching usage snapshot…", indeterminate: true, enabled: true }, async () => await (0, provider_usage_js_1.loadProviderUsageSummary)());
    }
    catch (err) {
        runtime.error(String(err));
        return null;
    }
}
async function channelsListCommand(opts, runtime = runtime_js_1.defaultRuntime) {
    const cfg = await (0, shared_js_1.requireValidConfig)(runtime);
    if (!cfg) {
        return;
    }
    const includeUsage = opts.usage !== false;
    const plugins = (0, index_js_1.listChannelPlugins)();
    const authStore = (0, auth_profiles_js_1.loadAuthProfileStore)();
    const authProfiles = Object.entries(authStore.profiles).map(([profileId, profile]) => ({
        id: profileId,
        provider: profile.provider,
        type: profile.type,
        isExternal: false,
    }));
    if (opts.json) {
        const usage = includeUsage ? await (0, provider_usage_js_1.loadProviderUsageSummary)() : undefined;
        const chat = {};
        for (const plugin of plugins) {
            chat[plugin.id] = plugin.config.listAccountIds(cfg);
        }
        const payload = { chat, auth: authProfiles, ...(usage ? { usage } : {}) };
        (0, runtime_js_1.writeRuntimeJson)(runtime, payload);
        return;
    }
    const lines = [];
    lines.push(theme_js_1.theme.heading("Chat channels:"));
    for (const plugin of plugins) {
        const accounts = plugin.config.listAccountIds(cfg);
        if (!accounts || accounts.length === 0) {
            continue;
        }
        for (const accountId of accounts) {
            const snapshot = await (0, status_js_1.buildChannelAccountSnapshot)({
                plugin,
                cfg,
                accountId,
            });
            lines.push(formatAccountLine({
                channel: plugin,
                snapshot,
            }));
        }
    }
    lines.push("");
    lines.push(theme_js_1.theme.heading("Auth providers (OAuth + API keys):"));
    if (authProfiles.length === 0) {
        lines.push(theme_js_1.theme.muted("- none"));
    }
    else {
        for (const profile of authProfiles) {
            const external = profile.isExternal ? theme_js_1.theme.muted(" (synced)") : "";
            lines.push(`- ${theme_js_1.theme.accent(profile.id)} (${theme_js_1.theme.success(profile.type)}${external})`);
        }
    }
    runtime.log(lines.join("\n"));
    if (includeUsage) {
        runtime.log("");
        const usage = await loadUsageWithProgress(runtime);
        if (usage) {
            const usageLines = (0, provider_usage_js_1.formatUsageReportLines)(usage);
            if (usageLines.length > 0) {
                usageLines[0] = theme_js_1.theme.accent(usageLines[0]);
                runtime.log(usageLines.join("\n"));
            }
        }
    }
    runtime.log("");
    runtime.log(`Docs: ${(0, links_js_1.formatDocsLink)("/gateway/configuration", "gateway/configuration")}`);
}
