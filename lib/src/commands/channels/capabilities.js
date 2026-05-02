"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.channelsCapabilitiesCommand = channelsCapabilitiesCommand;
const helpers_js_1 = require("../../channels/plugins/helpers.js");
const index_js_1 = require("../../channels/plugins/index.js");
const message_action_discovery_js_1 = require("../../channels/plugins/message-action-discovery.js");
const config_js_1 = require("../../config/config.js");
const globals_js_1 = require("../../globals.js");
const errors_js_1 = require("../../infra/errors.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const theme_js_1 = require("../../terminal/theme.js");
const channel_plugin_resolution_js_1 = require("../channel-setup/channel-plugin-resolution.js");
const shared_js_1 = require("./shared.js");
function normalizeTimeout(raw, fallback = 10000) {
    const value = typeof raw === "string" ? Number(raw) : Number(raw);
    if (!Number.isFinite(value) || value <= 0) {
        return fallback;
    }
    return value;
}
function formatSupport(capabilities) {
    if (!capabilities) {
        return "unknown";
    }
    const bits = [];
    if (capabilities.chatTypes?.length) {
        bits.push(`chatTypes=${capabilities.chatTypes.join(",")}`);
    }
    if (capabilities.polls) {
        bits.push("polls");
    }
    if (capabilities.reactions) {
        bits.push("reactions");
    }
    if (capabilities.edit) {
        bits.push("edit");
    }
    if (capabilities.unsend) {
        bits.push("unsend");
    }
    if (capabilities.reply) {
        bits.push("reply");
    }
    if (capabilities.effects) {
        bits.push("effects");
    }
    if (capabilities.groupManagement) {
        bits.push("groupManagement");
    }
    if (capabilities.threads) {
        bits.push("threads");
    }
    if (capabilities.media) {
        bits.push("media");
    }
    if (capabilities.nativeCommands) {
        bits.push("nativeCommands");
    }
    if (capabilities.blockStreaming) {
        bits.push("blockStreaming");
    }
    return bits.length ? bits.join(" ") : "none";
}
function formatGenericProbeLines(probe) {
    if (!probe || typeof probe !== "object") {
        return [];
    }
    const probeObj = probe;
    const ok = typeof probeObj.ok === "boolean" ? probeObj.ok : undefined;
    if (ok === true) {
        return [{ text: "Probe: ok" }];
    }
    if (ok === false) {
        const error = typeof probeObj.error === "string" && probeObj.error ? ` (${probeObj.error})` : "";
        return [{ text: `Probe: failed${error}`, tone: "error" }];
    }
    return [];
}
function renderDisplayLine(line) {
    switch (line.tone) {
        case "muted":
            return theme_js_1.theme.muted(line.text);
        case "success":
            return theme_js_1.theme.success(line.text);
        case "warn":
            return theme_js_1.theme.warn(line.text);
        case "error":
            return theme_js_1.theme.error(line.text);
        default:
            return line.text;
    }
}
async function resolveChannelReports(params) {
    const { plugin, cfg, timeoutMs } = params;
    const accountIds = params.accountOverride
        ? [params.accountOverride]
        : (() => {
            const ids = plugin.config.listAccountIds(cfg);
            return ids.length > 0
                ? ids
                : [(0, helpers_js_1.resolveChannelDefaultAccountId)({ plugin, cfg, accountIds: ids })];
        })();
    const reports = [];
    for (const accountId of accountIds) {
        const resolvedAccount = plugin.config.resolveAccount(cfg, accountId);
        const configured = plugin.config.isConfigured
            ? await plugin.config.isConfigured(resolvedAccount, cfg)
            : Boolean(resolvedAccount);
        const enabled = plugin.config.isEnabled
            ? plugin.config.isEnabled(resolvedAccount, cfg)
            : resolvedAccount.enabled !== false;
        let probe;
        if (configured && enabled && plugin.status?.probeAccount) {
            try {
                probe = await plugin.status.probeAccount({
                    account: resolvedAccount,
                    timeoutMs,
                    cfg,
                });
            }
            catch (err) {
                probe = { ok: false, error: (0, errors_js_1.formatErrorMessage)(err) };
            }
        }
        const diagnostics = configured && enabled
            ? await plugin.status?.buildCapabilitiesDiagnostics?.({
                account: resolvedAccount,
                timeoutMs,
                cfg,
                probe,
                target: params.target,
            })
            : undefined;
        const discoveredActions = (0, message_action_discovery_js_1.resolveMessageActionDiscoveryForPlugin)({
            pluginId: plugin.id,
            actions: plugin.actions,
            context: (0, message_action_discovery_js_1.createMessageActionDiscoveryContext)({
                cfg,
                accountId,
            }),
            includeActions: true,
        }).actions;
        const actions = Array.from(new Set(["send", "broadcast", ...discoveredActions.map((action) => action)]));
        reports.push({
            plugin,
            channel: plugin.id,
            accountId,
            accountName: typeof resolvedAccount.name === "string"
                ? (0, string_coerce_js_1.normalizeOptionalString)(resolvedAccount.name)
                : undefined,
            configured,
            enabled,
            support: plugin.capabilities,
            probe,
            actions,
            diagnostics,
        });
    }
    return reports;
}
async function channelsCapabilitiesCommand(opts, runtime = runtime_js_1.defaultRuntime) {
    const sourceSnapshotPromise = (0, config_js_1.readConfigFileSnapshot)().catch(() => null);
    const loadedCfg = await (0, shared_js_1.requireValidConfig)(runtime);
    if (!loadedCfg) {
        return;
    }
    let cfg = loadedCfg;
    const timeoutMs = normalizeTimeout(opts.timeout, 10000);
    const rawChannel = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(opts.channel);
    const rawTarget = (0, string_coerce_js_1.normalizeOptionalString)(opts.target) ?? "";
    if (opts.account && (!rawChannel || rawChannel === "all")) {
        runtime.error((0, globals_js_1.danger)("--account requires a specific --channel."));
        runtime.exit(1);
        return;
    }
    if (rawTarget && (!rawChannel || rawChannel === "all")) {
        runtime.error((0, globals_js_1.danger)("--target requires a specific --channel."));
        runtime.exit(1);
        return;
    }
    const plugins = (0, index_js_1.listChannelPlugins)();
    const selected = !rawChannel || rawChannel === "all"
        ? plugins
        : await (async () => {
            const resolved = await (0, channel_plugin_resolution_js_1.resolveInstallableChannelPlugin)({
                cfg,
                runtime,
                rawChannel,
                allowInstall: true,
            });
            if (resolved.configChanged) {
                cfg = resolved.cfg;
                await (0, config_js_1.replaceConfigFile)({
                    nextConfig: cfg,
                    baseHash: (await sourceSnapshotPromise)?.hash,
                });
            }
            return resolved.plugin ? [resolved.plugin] : null;
        })();
    if (!selected || selected.length === 0) {
        runtime.error((0, globals_js_1.danger)(`Unknown channel "${rawChannel}".`));
        runtime.exit(1);
        return;
    }
    const reports = [];
    for (const plugin of selected) {
        const accountOverride = (0, string_coerce_js_1.normalizeOptionalString)(opts.account);
        reports.push(...(await resolveChannelReports({
            plugin,
            cfg,
            timeoutMs,
            accountOverride,
            target: rawTarget || undefined,
        })));
    }
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, { channels: reports });
        return;
    }
    const lines = [];
    for (const report of reports) {
        const label = (0, shared_js_1.formatChannelAccountLabel)({
            channel: report.channel,
            accountId: report.accountId,
            name: report.accountName,
            channelStyle: theme_js_1.theme.accent,
            accountStyle: theme_js_1.theme.heading,
        });
        lines.push(theme_js_1.theme.heading(label));
        lines.push(`Support: ${formatSupport(report.support)}`);
        if (report.actions && report.actions.length > 0) {
            lines.push(`Actions: ${report.actions.join(", ")}`);
        }
        if (report.configured === false || report.enabled === false) {
            const configuredLabel = report.configured === false ? "not configured" : "configured";
            const enabledLabel = report.enabled === false ? "disabled" : "enabled";
            lines.push(`Status: ${configuredLabel}, ${enabledLabel}`);
        }
        const probeLines = report.plugin.status?.formatCapabilitiesProbe?.({
            probe: report.probe,
        }) ?? formatGenericProbeLines(report.probe);
        if (probeLines.length > 0) {
            lines.push(...probeLines.map(renderDisplayLine));
        }
        else if (report.configured && report.enabled) {
            lines.push(theme_js_1.theme.muted("Probe: unavailable"));
        }
        if (report.diagnostics?.lines?.length) {
            lines.push(...report.diagnostics.lines.map(renderDisplayLine));
        }
        lines.push("");
    }
    runtime.log(lines.join("\n").trimEnd());
}
