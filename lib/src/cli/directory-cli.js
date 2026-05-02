"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerDirectoryCli = registerDirectoryCli;
const helpers_js_1 = require("../channels/plugins/helpers.js");
const index_js_1 = require("../channels/plugins/index.js");
const channel_plugin_resolution_js_1 = require("../commands/channel-setup/channel-plugin-resolution.js");
const config_js_1 = require("../config/config.js");
const plugin_auto_enable_js_1 = require("../config/plugin-auto-enable.js");
const globals_js_1 = require("../globals.js");
const channel_selection_js_1 = require("../infra/outbound/channel-selection.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const links_js_1 = require("../terminal/links.js");
const table_js_1 = require("../terminal/table.js");
const theme_js_1 = require("../terminal/theme.js");
const help_format_js_1 = require("./help-format.js");
function parseLimit(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
        if (value <= 0) {
            return null;
        }
        return Math.floor(value);
    }
    if (typeof value !== "string") {
        return null;
    }
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(value) ?? "";
    if (!raw) {
        return null;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
        return null;
    }
    return parsed;
}
function buildRows(entries) {
    return entries.map((entry) => ({
        ID: entry.id,
        Name: (0, string_coerce_js_1.normalizeOptionalString)(entry.name) ?? "",
    }));
}
function printDirectoryList(params) {
    if (params.entries.length === 0) {
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted(params.emptyMessage));
        return;
    }
    const tableWidth = (0, table_js_1.getTerminalTableWidth)();
    runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.heading(params.title)} ${theme_js_1.theme.muted(`(${params.entries.length})`)}`);
    runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
        width: tableWidth,
        columns: [
            { key: "ID", header: "ID", minWidth: 16, flex: true },
            { key: "Name", header: "Name", minWidth: 18, flex: true },
        ],
        rows: buildRows(params.entries),
    }).trimEnd());
}
function registerDirectoryCli(program) {
    const directory = program
        .command("directory")
        .description("Lookup contact and group IDs (self, peers, groups) for supported chat channels")
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)([
        ["openclaw directory self --channel slack", "Show the connected account identity."],
        [
            'openclaw directory peers list --channel slack --query "alice"',
            "Search contact/user IDs by name.",
        ],
        ["openclaw directory groups list --channel discord", "List available groups/channels."],
        [
            "openclaw directory groups members --channel discord --group-id <id>",
            "List members for a specific group.",
        ],
    ])}\n\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/directory", "docs.openclaw.ai/cli/directory")}\n`)
        .action(() => {
        directory.help({ error: true });
    });
    const withChannel = (cmd) => cmd
        .option("--channel <name>", "Channel (auto when only one is configured)")
        .option("--account <id>", "Account id (accountId)")
        .option("--json", "Output JSON", false);
    const resolve = async (opts) => {
        const sourceSnapshotPromise = (0, config_js_1.readConfigFileSnapshot)().catch(() => null);
        const autoEnabled = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
            config: (0, config_js_1.loadConfig)(),
            env: process.env,
        });
        let cfg = autoEnabled.config;
        const explicitChannel = opts.channel?.trim();
        const resolvedExplicit = explicitChannel
            ? await (0, channel_plugin_resolution_js_1.resolveInstallableChannelPlugin)({
                cfg,
                runtime: runtime_js_1.defaultRuntime,
                rawChannel: explicitChannel,
                allowInstall: true,
                supports: (plugin) => Boolean(plugin.directory),
            })
            : null;
        if (resolvedExplicit?.configChanged) {
            cfg = resolvedExplicit.cfg;
            await (0, config_js_1.replaceConfigFile)({
                nextConfig: cfg,
                baseHash: (await sourceSnapshotPromise)?.hash,
            });
        }
        else if (autoEnabled.changes.length > 0) {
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
        const channelId = selection.channel;
        const plugin = resolvedExplicit?.plugin ?? (channelId ? (0, index_js_1.getChannelPlugin)(channelId) : undefined);
        if (!plugin) {
            throw new Error(`Unsupported channel: ${String(channelId)}`);
        }
        const accountId = (0, string_coerce_js_1.normalizeOptionalString)(opts.account) || (0, helpers_js_1.resolveChannelDefaultAccountId)({ plugin, cfg });
        return { cfg, channelId, accountId, plugin };
    };
    const runDirectoryList = async (params) => {
        const { cfg, channelId, accountId, plugin } = await resolve({
            channel: params.opts.channel,
            account: params.opts.account,
        });
        const fn = params.action === "listPeers" ? plugin.directory?.listPeers : plugin.directory?.listGroups;
        if (!fn) {
            throw new Error(`Channel ${channelId} does not support directory ${params.unsupported}`);
        }
        const result = await fn({
            cfg,
            accountId,
            query: params.opts.query ?? null,
            limit: parseLimit(params.opts.limit),
            runtime: runtime_js_1.defaultRuntime,
        });
        if (params.opts.json) {
            runtime_js_1.defaultRuntime.writeJson(result);
            return;
        }
        printDirectoryList({ title: params.title, emptyMessage: params.emptyMessage, entries: result });
    };
    withChannel(directory.command("self").description("Show the current account user")).action(async (opts) => {
        try {
            const { cfg, channelId, accountId, plugin } = await resolve({
                channel: opts.channel,
                account: opts.account,
            });
            const fn = plugin.directory?.self;
            if (!fn) {
                throw new Error(`Channel ${channelId} does not support directory self`);
            }
            const result = await fn({ cfg, accountId, runtime: runtime_js_1.defaultRuntime });
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(result);
                return;
            }
            if (!result) {
                runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted("Not available."));
                return;
            }
            const tableWidth = (0, table_js_1.getTerminalTableWidth)();
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.heading("Self"));
            runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
                width: tableWidth,
                columns: [
                    { key: "ID", header: "ID", minWidth: 16, flex: true },
                    { key: "Name", header: "Name", minWidth: 18, flex: true },
                ],
                rows: buildRows([result]),
            }).trimEnd());
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    const peers = directory.command("peers").description("Peer directory (contacts/users)");
    withChannel(peers.command("list").description("List peers"))
        .option("--query <text>", "Optional search query")
        .option("--limit <n>", "Limit results")
        .action(async (opts) => {
        try {
            await runDirectoryList({
                opts,
                action: "listPeers",
                unsupported: "peers",
                title: "Peers",
                emptyMessage: "No peers found.",
            });
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    const groups = directory.command("groups").description("Group directory");
    withChannel(groups.command("list").description("List groups"))
        .option("--query <text>", "Optional search query")
        .option("--limit <n>", "Limit results")
        .action(async (opts) => {
        try {
            await runDirectoryList({
                opts,
                action: "listGroups",
                unsupported: "groups",
                title: "Groups",
                emptyMessage: "No groups found.",
            });
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    withChannel(groups
        .command("members")
        .description("List group members")
        .requiredOption("--group-id <id>", "Group id"))
        .option("--limit <n>", "Limit results")
        .action(async (opts) => {
        try {
            const { cfg, channelId, accountId, plugin } = await resolve({
                channel: opts.channel,
                account: opts.account,
            });
            const fn = plugin.directory?.listGroupMembers;
            if (!fn) {
                throw new Error(`Channel ${channelId} does not support group members listing`);
            }
            const groupId = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(opts.groupId) ?? "";
            if (!groupId) {
                throw new Error("Missing --group-id");
            }
            const result = await fn({
                cfg,
                accountId,
                groupId,
                limit: parseLimit(opts.limit),
                runtime: runtime_js_1.defaultRuntime,
            });
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(result);
                return;
            }
            printDirectoryList({
                title: "Group Members",
                emptyMessage: "No group members found.",
                entries: result,
            });
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
}
