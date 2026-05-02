"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatConfigChannelsStatusLines = void 0;
exports.formatGatewayChannelsStatusLines = formatGatewayChannelsStatusLines;
exports.channelsStatusCommand = channelsStatusCommand;
const account_snapshot_fields_js_1 = require("../../channels/account-snapshot-fields.js");
const index_js_1 = require("../../channels/plugins/index.js");
const command_config_resolution_js_1 = require("../../cli/command-config-resolution.js");
const command_format_js_1 = require("../../cli/command-format.js");
const command_secret_targets_js_1 = require("../../cli/command-secret-targets.js");
const progress_js_1 = require("../../cli/progress.js");
const config_js_1 = require("../../config/config.js");
const call_js_1 = require("../../gateway/call.js");
const channels_status_issues_js_1 = require("../../infra/channels-status-issues.js");
const format_relative_ts_1 = require("../../infra/format-time/format-relative.ts");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const shared_js_1 = require("./shared.js");
const status_config_format_js_1 = require("./status-config-format.js");
var status_config_format_js_2 = require("./status-config-format.js");
Object.defineProperty(exports, "formatConfigChannelsStatusLines", { enumerable: true, get: function () { return status_config_format_js_2.formatConfigChannelsStatusLines; } });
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
    const labelText = (0, shared_js_1.formatChannelAccountLabel)({
        channel: provider,
        accountId,
        name: name || undefined,
    });
    return `- ${labelText}: ${bits.join(", ")}`;
}
function formatGatewayChannelsStatusLines(payload) {
    const lines = [];
    lines.push(theme_js_1.theme.success("Gateway reachable."));
    const accountLines = (provider, accounts) => accounts.map((account) => {
        const bits = [];
        appendEnabledConfiguredLinkedBits(bits, account);
        if (typeof account.running === "boolean") {
            bits.push(account.running ? "running" : "stopped");
        }
        if (typeof account.connected === "boolean") {
            bits.push(account.connected ? "connected" : "disconnected");
        }
        const inboundAt = typeof account.lastInboundAt === "number" && Number.isFinite(account.lastInboundAt)
            ? account.lastInboundAt
            : null;
        const outboundAt = typeof account.lastOutboundAt === "number" && Number.isFinite(account.lastOutboundAt)
            ? account.lastOutboundAt
            : null;
        if (inboundAt) {
            bits.push(`in:${(0, format_relative_ts_1.formatTimeAgo)(Date.now() - inboundAt)}`);
        }
        if (outboundAt) {
            bits.push(`out:${(0, format_relative_ts_1.formatTimeAgo)(Date.now() - outboundAt)}`);
        }
        appendModeBit(bits, account);
        const botUsername = (() => {
            const bot = account.bot;
            const probeBot = account.probe?.bot;
            const raw = bot?.username ?? probeBot?.username ?? "";
            if (typeof raw !== "string") {
                return "";
            }
            const trimmed = raw.trim();
            if (!trimmed) {
                return "";
            }
            return trimmed.startsWith("@") ? trimmed : `@${trimmed}`;
        })();
        if (botUsername) {
            bits.push(`bot:${botUsername}`);
        }
        if (typeof account.dmPolicy === "string" && account.dmPolicy.length > 0) {
            bits.push(`dm:${account.dmPolicy}`);
        }
        if (Array.isArray(account.allowFrom) && account.allowFrom.length > 0) {
            bits.push(`allow:${account.allowFrom.slice(0, 2).join(",")}`);
        }
        appendTokenSourceBits(bits, account);
        const application = account.application;
        const messageContent = application?.intents?.messageContent;
        if (typeof messageContent === "string" &&
            messageContent.length > 0 &&
            messageContent !== "enabled") {
            bits.push(`intents:content=${messageContent}`);
        }
        if (account.allowUnmentionedGroups === true) {
            bits.push("groups:unmentioned");
        }
        appendBaseUrlBit(bits, account);
        const probe = account.probe;
        if (probe && typeof probe.ok === "boolean") {
            bits.push(probe.ok ? "works" : "probe failed");
        }
        const audit = account.audit;
        if (audit && typeof audit.ok === "boolean") {
            bits.push(audit.ok ? "audit ok" : "audit failed");
        }
        if (typeof account.lastError === "string" && account.lastError) {
            bits.push(`error:${account.lastError}`);
        }
        return buildChannelAccountLine(provider, account, bits);
    });
    const plugins = (0, index_js_1.listChannelPlugins)();
    const accountsByChannel = payload.channelAccounts;
    const accountPayloads = {};
    for (const plugin of plugins) {
        const raw = accountsByChannel?.[plugin.id];
        if (Array.isArray(raw)) {
            accountPayloads[plugin.id] = raw;
        }
    }
    for (const plugin of plugins) {
        const accounts = accountPayloads[plugin.id];
        if (accounts && accounts.length > 0) {
            lines.push(...accountLines(plugin.id, accounts));
        }
    }
    lines.push("");
    const issues = (0, channels_status_issues_js_1.collectChannelStatusIssues)(payload);
    if (issues.length > 0) {
        lines.push(theme_js_1.theme.warn("Warnings:"));
        for (const issue of issues) {
            lines.push(`- ${issue.channel} ${issue.accountId}: ${issue.message}${issue.fix ? ` (${issue.fix})` : ""}`);
        }
        lines.push(`- Run: ${(0, command_format_js_1.formatCliCommand)("openclaw doctor")}`);
        lines.push("");
    }
    lines.push(`Tip: ${(0, links_js_1.formatDocsLink)("/cli#status", "status --deep")} adds gateway health probes to status output (requires a reachable gateway).`);
    return lines;
}
async function channelsStatusCommand(opts, runtime = runtime_js_1.defaultRuntime) {
    const timeoutMs = Number(opts.timeout ?? 10000);
    const statusLabel = opts.probe ? "Checking channel status (probe)…" : "Checking channel status…";
    const shouldLogStatus = opts.json !== true && !process.stderr.isTTY;
    if (shouldLogStatus) {
        runtime.log(statusLabel);
    }
    try {
        const payload = await (0, progress_js_1.withProgress)({
            label: statusLabel,
            indeterminate: true,
            enabled: opts.json !== true,
        }, async () => await (0, call_js_1.callGateway)({
            method: "channels.status",
            params: { probe: Boolean(opts.probe), timeoutMs },
            timeoutMs,
        }));
        if (opts.json) {
            (0, runtime_js_1.writeRuntimeJson)(runtime, payload);
            return;
        }
        runtime.log(formatGatewayChannelsStatusLines(payload).join("\n"));
    }
    catch (err) {
        runtime.error(`Gateway not reachable: ${String(err)}`);
        const cfg = await (0, shared_js_1.requireValidConfigSnapshot)(runtime);
        if (!cfg) {
            return;
        }
        const { resolvedConfig } = await (0, command_config_resolution_js_1.resolveCommandConfigWithSecrets)({
            config: cfg,
            commandName: "channels status",
            targetIds: (0, command_secret_targets_js_1.getChannelsCommandSecretTargetIds)(),
            mode: "read_only_status",
            runtime,
        });
        const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
        const mode = cfg.gateway?.mode === "remote" ? "remote" : "local";
        runtime.log((await (0, status_config_format_js_1.formatConfigChannelsStatusLines)(resolvedConfig, {
            path: snapshot.path,
            mode,
        }, { sourceConfig: cfg })).join("\n"));
    }
}
