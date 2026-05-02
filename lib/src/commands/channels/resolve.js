"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.channelsResolveCommand = channelsResolveCommand;
const index_js_1 = require("../../channels/plugins/index.js");
const command_config_resolution_js_1 = require("../../cli/command-config-resolution.js");
const command_secret_targets_js_1 = require("../../cli/command-secret-targets.js");
const config_js_1 = require("../../config/config.js");
const globals_js_1 = require("../../globals.js");
const channel_selection_js_1 = require("../../infra/outbound/channel-selection.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const channel_plugin_resolution_js_1 = require("../channel-setup/channel-plugin-resolution.js");
function resolvePreferredKind(kind) {
    if (!kind || kind === "auto") {
        return undefined;
    }
    if (kind === "user") {
        return "user";
    }
    return "group";
}
function detectAutoKind(input) {
    const trimmed = input.trim();
    if (!trimmed) {
        return "group";
    }
    if (trimmed.startsWith("@")) {
        return "user";
    }
    if (/^<@!?/.test(trimmed)) {
        return "user";
    }
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        return "user";
    }
    if (/^user:/i.test(trimmed)) {
        return "user";
    }
    return "group";
}
function detectAutoKindForPlugin(input, plugin) {
    const generic = detectAutoKind(input);
    if (generic === "user" || !plugin) {
        return generic;
    }
    const trimmed = input.trim();
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    const prefixes = [plugin.id, ...(plugin.meta?.aliases ?? [])]
        .map((entry) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry))
        .filter((entry) => Boolean(entry));
    for (const prefix of prefixes) {
        if (!lowered.startsWith(`${prefix}:`)) {
            continue;
        }
        const remainder = lowered.slice(prefix.length + 1);
        if (remainder.startsWith("group:") ||
            remainder.startsWith("channel:") ||
            remainder.startsWith("room:") ||
            remainder.startsWith("conversation:") ||
            remainder.startsWith("spaces/") ||
            remainder.startsWith("channels/")) {
            return "group";
        }
        return "user";
    }
    return generic;
}
function formatResolveResult(result) {
    if (!result.resolved || !result.id) {
        return `${result.input} -> unresolved`;
    }
    const name = result.name ? ` (${result.name})` : "";
    const note = result.note ? ` [${result.note}]` : "";
    return `${result.input} -> ${result.id}${name}${note}`;
}
async function channelsResolveCommand(opts, runtime) {
    const sourceSnapshotPromise = (0, config_js_1.readConfigFileSnapshot)().catch(() => null);
    const loadedRaw = (0, config_js_1.loadConfig)();
    let { effectiveConfig: cfg } = await (0, command_config_resolution_js_1.resolveCommandConfigWithSecrets)({
        config: loadedRaw,
        commandName: "channels resolve",
        targetIds: (0, command_secret_targets_js_1.getChannelsCommandSecretTargetIds)(),
        mode: "read_only_operational",
        runtime,
        autoEnable: true,
    });
    const entries = (opts.entries ?? []).map((entry) => entry.trim()).filter(Boolean);
    if (entries.length === 0) {
        throw new Error("At least one entry is required.");
    }
    const explicitChannel = opts.channel?.trim();
    const resolvedExplicit = explicitChannel
        ? await (0, channel_plugin_resolution_js_1.resolveInstallableChannelPlugin)({
            cfg,
            runtime,
            rawChannel: explicitChannel,
            allowInstall: true,
            supports: (plugin) => Boolean(plugin.resolver?.resolveTargets),
        })
        : null;
    if (resolvedExplicit?.configChanged) {
        cfg = resolvedExplicit.cfg;
        await (0, config_js_1.replaceConfigFile)({
            nextConfig: cfg,
            baseHash: (await sourceSnapshotPromise)?.hash,
        });
    }
    const selection = explicitChannel
        ? {
            channel: resolvedExplicit?.channelId,
        }
        : await (0, channel_selection_js_1.resolveMessageChannelSelection)({
            cfg,
            channel: opts.channel ?? null,
        });
    const plugin = (explicitChannel ? resolvedExplicit?.plugin : undefined) ??
        (selection.channel ? (0, index_js_1.getChannelPlugin)(selection.channel) : undefined);
    if (!plugin?.resolver?.resolveTargets) {
        const channelText = selection.channel ?? explicitChannel ?? "";
        throw new Error(`Channel ${channelText} does not support resolve.`);
    }
    const preferredKind = resolvePreferredKind(opts.kind);
    let results = [];
    if (preferredKind) {
        const resolved = await plugin.resolver.resolveTargets({
            cfg,
            accountId: opts.account ?? null,
            inputs: entries,
            kind: preferredKind,
            runtime,
        });
        results = resolved.map((entry) => ({
            input: entry.input,
            resolved: entry.resolved,
            id: entry.id,
            name: entry.name,
            note: entry.note,
        }));
    }
    else {
        const byKind = new Map();
        for (const entry of entries) {
            const kind = detectAutoKindForPlugin(entry, plugin);
            byKind.set(kind, [...(byKind.get(kind) ?? []), entry]);
        }
        const resolved = [];
        for (const [kind, inputs] of byKind.entries()) {
            const batch = await plugin.resolver.resolveTargets({
                cfg,
                accountId: opts.account ?? null,
                inputs,
                kind,
                runtime,
            });
            resolved.push(...batch);
        }
        const byInput = new Map(resolved.map((entry) => [entry.input, entry]));
        results = entries.map((input) => {
            const entry = byInput.get(input);
            return {
                input,
                resolved: entry?.resolved ?? false,
                id: entry?.id,
                name: entry?.name,
                note: entry?.note,
            };
        });
    }
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, results);
        return;
    }
    for (const result of results) {
        if (result.resolved && result.id) {
            runtime.log(formatResolveResult(result));
        }
        else {
            runtime.error((0, globals_js_1.danger)(`${result.input} -> unresolved${result.error ? ` (${result.error})` : result.note ? ` (${result.note})` : ""}`));
        }
    }
}
