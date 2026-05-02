"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectChannelStatus = collectChannelStatus;
exports.noteChannelStatus = noteChannelStatus;
exports.noteChannelPrimer = noteChannelPrimer;
exports.resolveQuickstartDefault = resolveQuickstartDefault;
exports.resolveChannelSelectionNoteLines = resolveChannelSelectionNoteLines;
exports.resolveChannelSetupSelectionContributions = resolveChannelSetupSelectionContributions;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const chat_meta_js_1 = require("../channels/chat-meta.js");
const setup_registry_js_1 = require("../channels/plugins/setup-registry.js");
const registry_js_1 = require("../channels/registry.js");
const command_format_js_1 = require("../cli/command-format.js");
const discovery_js_1 = require("../commands/channel-setup/discovery.js");
const discovery_js_2 = require("../commands/channel-setup/discovery.js");
const registry_js_2 = require("../commands/channel-setup/registry.js");
const channel_configured_js_1 = require("../config/channel-configured.js");
const links_js_1 = require("../terminal/links.js");
const safe_text_js_1 = require("../terminal/safe-text.js");
function buildChannelSetupSelectionContribution(params) {
    return {
        id: `channel:setup:${params.channel}`,
        kind: "channel",
        surface: "setup",
        channel: params.channel,
        option: {
            value: params.channel,
            label: params.label,
            ...(params.hint ? { hint: params.hint } : {}),
        },
        source: params.source,
    };
}
function formatSetupSelectionLabel(label, fallback) {
    return ((0, safe_text_js_1.sanitizeTerminalText)(label).trim() ||
        (0, safe_text_js_1.sanitizeTerminalText)(fallback).trim() ||
        "<invalid channel>");
}
function formatSetupSelectionHint(hint) {
    if (!hint) {
        return undefined;
    }
    return (0, safe_text_js_1.sanitizeTerminalText)(hint) || undefined;
}
function formatSetupDisplayText(value, fallback = "") {
    return ((0, safe_text_js_1.sanitizeTerminalText)(value ?? "").trim() ||
        (0, safe_text_js_1.sanitizeTerminalText)(fallback).trim() ||
        "<invalid channel>");
}
function formatSetupFreeText(value) {
    return (0, safe_text_js_1.sanitizeTerminalText)(value ?? "").trim();
}
function formatSetupOptionalDisplayText(value) {
    const safe = (0, safe_text_js_1.sanitizeTerminalText)(value ?? "").trim();
    return safe || undefined;
}
function formatSetupDisplayList(values) {
    const safe = (values ?? []).flatMap((value) => {
        const sanitized = formatSetupOptionalDisplayText(value);
        return sanitized ? [sanitized] : [];
    });
    return safe.length > 0 ? safe : undefined;
}
function formatSetupDisplayMeta(meta) {
    const safeId = formatSetupDisplayText(meta.id, "<invalid channel>");
    const safeLabel = formatSetupDisplayText(meta.label, safeId);
    const safeSelectionDocsPrefix = formatSetupOptionalDisplayText(meta.selectionDocsPrefix);
    const safeSelectionExtras = formatSetupDisplayList(meta.selectionExtras);
    return {
        ...meta,
        id: safeId,
        label: safeLabel,
        selectionLabel: formatSetupDisplayText(meta.selectionLabel, safeLabel),
        docsPath: formatSetupDisplayText(meta.docsPath, "/"),
        ...(meta.docsLabel ? { docsLabel: formatSetupDisplayText(meta.docsLabel, safeId) } : {}),
        blurb: formatSetupFreeText(meta.blurb),
        ...(safeSelectionDocsPrefix ? { selectionDocsPrefix: safeSelectionDocsPrefix } : {}),
        ...(safeSelectionExtras ? { selectionExtras: safeSelectionExtras } : {}),
    };
}
async function collectChannelStatus(params) {
    const installedPlugins = params.installedPlugins ?? (0, setup_registry_js_1.listChannelSetupPlugins)();
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg));
    const { installedCatalogEntries, installableCatalogEntries } = (0, discovery_js_1.resolveChannelSetupEntries)({
        cfg: params.cfg,
        installedPlugins,
        workspaceDir,
    });
    const resolveAdapter = params.resolveAdapter ??
        ((channel) => (0, registry_js_2.resolveChannelSetupWizardAdapterForPlugin)(installedPlugins.find((plugin) => plugin.id === channel)));
    const statusEntries = await Promise.all(installedPlugins.flatMap((plugin) => {
        if (!(0, discovery_js_2.shouldShowChannelInSetup)(plugin.meta)) {
            return [];
        }
        const adapter = resolveAdapter(plugin.id);
        if (!adapter) {
            return [];
        }
        return adapter.getStatus({
            cfg: params.cfg,
            options: params.options,
            accountOverrides: params.accountOverrides,
        });
    }));
    const statusByChannel = new Map(statusEntries.map((entry) => [entry.channel, entry]));
    const fallbackStatuses = (0, chat_meta_js_1.listChatChannels)()
        .filter((meta) => (0, discovery_js_2.shouldShowChannelInSetup)(meta))
        .filter((meta) => !statusByChannel.has(meta.id))
        .map((meta) => {
        const configured = (0, channel_configured_js_1.isChannelConfigured)(params.cfg, meta.id);
        const statusLabel = configured ? "configured (plugin disabled)" : "not configured";
        return {
            channel: meta.id,
            configured,
            statusLines: [`${formatSetupSelectionLabel(meta.label, meta.id)}: ${statusLabel}`],
            selectionHint: configured ? "configured · plugin disabled" : "not configured",
            quickstartScore: 0,
        };
    });
    const discoveredPluginStatuses = installedCatalogEntries
        .filter((entry) => !statusByChannel.has(entry.id))
        .map((entry) => {
        const configured = (0, channel_configured_js_1.isChannelConfigured)(params.cfg, entry.id);
        const pluginEnabled = params.cfg.plugins?.entries?.[entry.pluginId ?? entry.id]?.enabled !== false;
        const statusLabel = configured
            ? pluginEnabled
                ? "configured"
                : "configured (plugin disabled)"
            : pluginEnabled
                ? "installed"
                : "installed (plugin disabled)";
        return {
            channel: entry.id,
            configured,
            statusLines: [`${formatSetupSelectionLabel(entry.meta.label, entry.id)}: ${statusLabel}`],
            selectionHint: statusLabel,
            quickstartScore: 0,
        };
    });
    const catalogStatuses = installableCatalogEntries.map((entry) => ({
        channel: entry.id,
        configured: false,
        statusLines: [
            `${formatSetupSelectionLabel(entry.meta.label, entry.id)}: install plugin to enable`,
        ],
        selectionHint: "plugin · install",
        quickstartScore: 0,
    }));
    const combinedStatuses = [
        ...statusEntries,
        ...fallbackStatuses,
        ...discoveredPluginStatuses,
        ...catalogStatuses,
    ];
    const mergedStatusByChannel = new Map(combinedStatuses.map((entry) => [entry.channel, entry]));
    const statusLines = combinedStatuses.flatMap((entry) => entry.statusLines);
    return {
        installedPlugins,
        catalogEntries: installableCatalogEntries,
        installedCatalogEntries,
        statusByChannel: mergedStatusByChannel,
        statusLines,
    };
}
async function noteChannelStatus(params) {
    const { statusLines } = await collectChannelStatus({
        cfg: params.cfg,
        options: params.options,
        accountOverrides: params.accountOverrides ?? {},
        installedPlugins: params.installedPlugins,
        resolveAdapter: params.resolveAdapter,
    });
    if (statusLines.length > 0) {
        await params.prompter.note(statusLines.join("\n"), "Channel status");
    }
}
async function noteChannelPrimer(prompter, channels) {
    const channelLines = channels.map((channel) => (0, registry_js_1.formatChannelPrimerLine)(formatSetupDisplayMeta({
        id: channel.id,
        label: channel.label,
        selectionLabel: channel.label,
        docsPath: "/",
        blurb: channel.blurb,
    })));
    await prompter.note([
        "DM security: default is pairing; unknown DMs get a pairing code.",
        `Approve with: ${(0, command_format_js_1.formatCliCommand)("openclaw pairing approve <channel> <code>")}`,
        'Public DMs require dmPolicy="open" + allowFrom=["*"].',
        "Multi-user DMs: run: " +
            (0, command_format_js_1.formatCliCommand)('openclaw config set session.dmScope "per-channel-peer"') +
            ' (or "per-account-channel-peer" for multi-account channels) to isolate sessions.',
        `Docs: ${(0, links_js_1.formatDocsLink)("/channels/pairing", "channels/pairing")}`,
        "",
        ...channelLines,
    ].join("\n"), "How channels work");
}
function resolveQuickstartDefault(statusByChannel) {
    let best = null;
    for (const [channel, status] of statusByChannel) {
        if (status.quickstartScore == null) {
            continue;
        }
        if (!best || status.quickstartScore > best.score) {
            best = { channel, score: status.quickstartScore };
        }
    }
    return best?.channel;
}
function resolveChannelSelectionNoteLines(params) {
    const { entries } = (0, discovery_js_1.resolveChannelSetupEntries)({
        cfg: params.cfg,
        installedPlugins: params.installedPlugins,
        workspaceDir: (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg)),
    });
    const selectionNotes = new Map();
    for (const entry of entries) {
        selectionNotes.set(entry.id, (0, registry_js_1.formatChannelSelectionLine)(formatSetupDisplayMeta(entry.meta), links_js_1.formatDocsLink));
    }
    return params.selection
        .map((channel) => selectionNotes.get(channel))
        .filter((line) => Boolean(line));
}
function resolveChannelSetupSelectionContributions(params) {
    const bundledChannelIds = new Set((0, chat_meta_js_1.listChatChannels)().map((channel) => channel.id));
    return params.entries
        .filter((entry) => (0, discovery_js_2.shouldShowChannelInSetup)(entry.meta))
        .toSorted((left, right) => compareChannelSetupSelectionEntries(left, right))
        .map((entry) => {
        const disabledHint = params.resolveDisabledHint(entry.id);
        const statusHint = params.statusByChannel.get(entry.id)?.selectionHint;
        const hint = [statusHint, disabledHint].filter(Boolean).join(" · ") || undefined;
        return buildChannelSetupSelectionContribution({
            channel: entry.id,
            label: formatSetupSelectionLabel(entry.meta.selectionLabel ?? entry.meta.label, entry.id),
            hint: formatSetupSelectionHint(hint),
            source: bundledChannelIds.has(entry.id) ? "core" : "plugin",
        });
    });
}
function compareChannelSetupSelectionEntries(left, right) {
    const leftLabel = left.meta.selectionLabel ?? left.meta.label;
    const rightLabel = right.meta.selectionLabel ?? right.meta.label;
    return (leftLabel.localeCompare(rightLabel, undefined, { numeric: true, sensitivity: "base" }) ||
        left.id.localeCompare(right.id, undefined, { numeric: true, sensitivity: "base" }));
}
