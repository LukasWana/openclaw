"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerPluginsCli = registerPluginsCli;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const config_js_1 = require("../config/config.js");
const paths_js_1 = require("../config/paths.js");
const enable_js_1 = require("../plugins/enable.js");
const marketplace_js_1 = require("../plugins/marketplace.js");
const source_display_js_1 = require("../plugins/source-display.js");
const status_js_1 = require("../plugins/status.js");
const uninstall_js_1 = require("../plugins/uninstall.js");
const runtime_js_1 = require("../runtime.js");
const links_js_1 = require("../terminal/links.js");
const table_js_1 = require("../terminal/table.js");
const theme_js_1 = require("../terminal/theme.js");
const utils_js_1 = require("../utils.js");
const plugins_command_helpers_js_1 = require("./plugins-command-helpers.js");
const plugins_config_js_1 = require("./plugins-config.js");
const plugins_install_command_js_1 = require("./plugins-install-command.js");
const plugins_list_format_js_1 = require("./plugins-list-format.js");
const plugins_uninstall_selection_js_1 = require("./plugins-uninstall-selection.js");
const plugins_update_command_js_1 = require("./plugins-update-command.js");
const prompt_js_1 = require("./prompt.js");
function formatInspectSection(title, lines) {
    if (lines.length === 0) {
        return [];
    }
    return ["", theme_js_1.theme.muted(`${title}:`), ...lines];
}
function formatCapabilityKinds(capabilities) {
    if (capabilities.length === 0) {
        return "-";
    }
    return capabilities.map((entry) => entry.kind).join(", ");
}
function formatHookSummary(params) {
    const parts = [];
    if (params.usesLegacyBeforeAgentStart) {
        parts.push("before_agent_start");
    }
    const nonLegacyTypedHookCount = params.typedHookCount - (params.usesLegacyBeforeAgentStart ? 1 : 0);
    if (nonLegacyTypedHookCount > 0) {
        parts.push(`${nonLegacyTypedHookCount} typed`);
    }
    if (params.customHookCount > 0) {
        parts.push(`${params.customHookCount} custom`);
    }
    return parts.length > 0 ? parts.join(", ") : "-";
}
function formatInstallLines(install) {
    if (!install) {
        return [];
    }
    const lines = [`Source: ${install.source}`];
    if (install.spec) {
        lines.push(`Spec: ${install.spec}`);
    }
    if (install.sourcePath) {
        lines.push(`Source path: ${(0, utils_js_1.shortenHomePath)(install.sourcePath)}`);
    }
    if (install.installPath) {
        lines.push(`Install path: ${(0, utils_js_1.shortenHomePath)(install.installPath)}`);
    }
    if (install.version) {
        lines.push(`Recorded version: ${install.version}`);
    }
    if (install.installedAt) {
        lines.push(`Installed at: ${install.installedAt}`);
    }
    return lines;
}
function registerPluginsCli(program) {
    const plugins = program
        .command("plugins")
        .description("Manage OpenClaw plugins and extensions")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/plugins", "docs.openclaw.ai/cli/plugins")}\n`);
    plugins
        .command("list")
        .description("List discovered plugins")
        .option("--json", "Print JSON")
        .option("--enabled", "Only show enabled plugins", false)
        .option("--verbose", "Show detailed entries", false)
        .action((opts) => {
        const report = (0, status_js_1.buildPluginSnapshotReport)();
        const list = opts.enabled
            ? report.plugins.filter((p) => p.status === "loaded")
            : report.plugins;
        if (opts.json) {
            const payload = {
                workspaceDir: report.workspaceDir,
                plugins: list,
                diagnostics: report.diagnostics,
            };
            runtime_js_1.defaultRuntime.writeJson(payload);
            return;
        }
        if (list.length === 0) {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted("No plugins found."));
            return;
        }
        const loaded = list.filter((p) => p.status === "loaded").length;
        runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.heading("Plugins")} ${theme_js_1.theme.muted(`(${loaded}/${list.length} loaded)`)}`);
        if (!opts.verbose) {
            const tableWidth = (0, table_js_1.getTerminalTableWidth)();
            const sourceRoots = (0, source_display_js_1.resolvePluginSourceRoots)({
                workspaceDir: report.workspaceDir,
            });
            const usedRoots = new Set();
            const rows = list.map((plugin) => {
                const desc = plugin.description ? theme_js_1.theme.muted(plugin.description) : "";
                const formattedSource = (0, source_display_js_1.formatPluginSourceForTable)(plugin, sourceRoots);
                if (formattedSource.rootKey) {
                    usedRoots.add(formattedSource.rootKey);
                }
                const sourceLine = desc ? `${formattedSource.value}\n${desc}` : formattedSource.value;
                return {
                    Name: plugin.name || plugin.id,
                    ID: plugin.name && plugin.name !== plugin.id ? plugin.id : "",
                    Format: plugin.format ?? "openclaw",
                    Status: plugin.status === "loaded"
                        ? theme_js_1.theme.success("loaded")
                        : plugin.status === "disabled"
                            ? theme_js_1.theme.warn("disabled")
                            : theme_js_1.theme.error("error"),
                    Source: sourceLine,
                    Version: plugin.version ?? "",
                };
            });
            if (usedRoots.size > 0) {
                runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted("Source roots:"));
                for (const key of ["stock", "workspace", "global"]) {
                    if (!usedRoots.has(key)) {
                        continue;
                    }
                    const dir = sourceRoots[key];
                    if (!dir) {
                        continue;
                    }
                    runtime_js_1.defaultRuntime.log(`  ${theme_js_1.theme.command(`${key}:`)} ${theme_js_1.theme.muted(dir)}`);
                }
                runtime_js_1.defaultRuntime.log("");
            }
            runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
                width: tableWidth,
                columns: [
                    { key: "Name", header: "Name", minWidth: 14, flex: true },
                    { key: "ID", header: "ID", minWidth: 10, flex: true },
                    { key: "Format", header: "Format", minWidth: 9 },
                    { key: "Status", header: "Status", minWidth: 10 },
                    { key: "Source", header: "Source", minWidth: 26, flex: true },
                    { key: "Version", header: "Version", minWidth: 8 },
                ],
                rows,
            }).trimEnd());
            return;
        }
        const lines = [];
        for (const plugin of list) {
            lines.push((0, plugins_list_format_js_1.formatPluginLine)(plugin, true));
            lines.push("");
        }
        runtime_js_1.defaultRuntime.log(lines.join("\n").trim());
    });
    plugins
        .command("inspect")
        .alias("info")
        .description("Inspect plugin details")
        .argument("[id]", "Plugin id")
        .option("--all", "Inspect all plugins")
        .option("--json", "Print JSON")
        .action((id, opts) => {
        const cfg = (0, config_js_1.loadConfig)();
        const report = (0, status_js_1.buildPluginDiagnosticsReport)({ config: cfg });
        if (opts.all) {
            if (id) {
                runtime_js_1.defaultRuntime.error("Pass either a plugin id or --all, not both.");
                return runtime_js_1.defaultRuntime.exit(1);
            }
            const inspectAll = (0, status_js_1.buildAllPluginInspectReports)({
                config: cfg,
                report,
            });
            const inspectAllWithInstall = inspectAll.map((inspect) => ({
                ...inspect,
                install: cfg.plugins?.installs?.[inspect.plugin.id],
            }));
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(inspectAllWithInstall);
                return;
            }
            const tableWidth = (0, table_js_1.getTerminalTableWidth)();
            const rows = inspectAll.map((inspect) => ({
                Name: inspect.plugin.name || inspect.plugin.id,
                ID: inspect.plugin.name && inspect.plugin.name !== inspect.plugin.id
                    ? inspect.plugin.id
                    : "",
                Status: inspect.plugin.status === "loaded"
                    ? theme_js_1.theme.success("loaded")
                    : inspect.plugin.status === "disabled"
                        ? theme_js_1.theme.warn("disabled")
                        : theme_js_1.theme.error("error"),
                Shape: inspect.shape,
                Capabilities: formatCapabilityKinds(inspect.capabilities),
                Compatibility: inspect.compatibility.length > 0
                    ? inspect.compatibility
                        .map((entry) => (entry.severity === "warn" ? `warn:${entry.code}` : entry.code))
                        .join(", ")
                    : "none",
                Bundle: inspect.bundleCapabilities.length > 0 ? inspect.bundleCapabilities.join(", ") : "-",
                Hooks: formatHookSummary({
                    usesLegacyBeforeAgentStart: inspect.usesLegacyBeforeAgentStart,
                    typedHookCount: inspect.typedHooks.length,
                    customHookCount: inspect.customHooks.length,
                }),
            }));
            runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
                width: tableWidth,
                columns: [
                    { key: "Name", header: "Name", minWidth: 14, flex: true },
                    { key: "ID", header: "ID", minWidth: 10, flex: true },
                    { key: "Status", header: "Status", minWidth: 10 },
                    { key: "Shape", header: "Shape", minWidth: 18 },
                    { key: "Capabilities", header: "Capabilities", minWidth: 28, flex: true },
                    { key: "Compatibility", header: "Compatibility", minWidth: 24, flex: true },
                    { key: "Bundle", header: "Bundle", minWidth: 14, flex: true },
                    { key: "Hooks", header: "Hooks", minWidth: 20, flex: true },
                ],
                rows,
            }).trimEnd());
            return;
        }
        if (!id) {
            runtime_js_1.defaultRuntime.error("Provide a plugin id or use --all.");
            return runtime_js_1.defaultRuntime.exit(1);
        }
        const inspect = (0, status_js_1.buildPluginInspectReport)({
            id,
            config: cfg,
            report,
        });
        if (!inspect) {
            runtime_js_1.defaultRuntime.error(`Plugin not found: ${id}`);
            return runtime_js_1.defaultRuntime.exit(1);
        }
        const install = cfg.plugins?.installs?.[inspect.plugin.id];
        if (opts.json) {
            runtime_js_1.defaultRuntime.writeJson({
                ...inspect,
                install,
            });
            return;
        }
        const lines = [];
        lines.push(theme_js_1.theme.heading(inspect.plugin.name || inspect.plugin.id));
        if (inspect.plugin.name && inspect.plugin.name !== inspect.plugin.id) {
            lines.push(theme_js_1.theme.muted(`id: ${inspect.plugin.id}`));
        }
        if (inspect.plugin.description) {
            lines.push(inspect.plugin.description);
        }
        lines.push("");
        lines.push(`${theme_js_1.theme.muted("Status:")} ${inspect.plugin.status}`);
        if (inspect.plugin.failurePhase) {
            lines.push(`${theme_js_1.theme.muted("Failure phase:")} ${inspect.plugin.failurePhase}`);
        }
        if (inspect.plugin.failedAt) {
            lines.push(`${theme_js_1.theme.muted("Failed at:")} ${inspect.plugin.failedAt.toISOString()}`);
        }
        lines.push(`${theme_js_1.theme.muted("Format:")} ${inspect.plugin.format ?? "openclaw"}`);
        if (inspect.plugin.bundleFormat) {
            lines.push(`${theme_js_1.theme.muted("Bundle format:")} ${inspect.plugin.bundleFormat}`);
        }
        lines.push(`${theme_js_1.theme.muted("Source:")} ${(0, utils_js_1.shortenHomeInString)(inspect.plugin.source)}`);
        lines.push(`${theme_js_1.theme.muted("Origin:")} ${inspect.plugin.origin}`);
        if (inspect.plugin.version) {
            lines.push(`${theme_js_1.theme.muted("Version:")} ${inspect.plugin.version}`);
        }
        lines.push(`${theme_js_1.theme.muted("Shape:")} ${inspect.shape}`);
        lines.push(`${theme_js_1.theme.muted("Capability mode:")} ${inspect.capabilityMode}`);
        lines.push(`${theme_js_1.theme.muted("Legacy before_agent_start:")} ${inspect.usesLegacyBeforeAgentStart ? "yes" : "no"}`);
        if (inspect.bundleCapabilities.length > 0) {
            lines.push(`${theme_js_1.theme.muted("Bundle capabilities:")} ${inspect.bundleCapabilities.join(", ")}`);
        }
        lines.push(...formatInspectSection("Capabilities", inspect.capabilities.map((entry) => `${entry.kind}: ${entry.ids.length > 0 ? entry.ids.join(", ") : "(registered)"}`)));
        lines.push(...formatInspectSection("Typed hooks", inspect.typedHooks.map((entry) => entry.priority == null ? entry.name : `${entry.name} (priority ${entry.priority})`)));
        lines.push(...formatInspectSection("Compatibility warnings", inspect.compatibility.map(status_js_1.formatPluginCompatibilityNotice)));
        lines.push(...formatInspectSection("Custom hooks", inspect.customHooks.map((entry) => `${entry.name}: ${entry.events.join(", ")}`)));
        lines.push(...formatInspectSection("Tools", inspect.tools.map((entry) => {
            const names = entry.names.length > 0 ? entry.names.join(", ") : "(anonymous)";
            return entry.optional ? `${names} [optional]` : names;
        })));
        lines.push(...formatInspectSection("Commands", inspect.commands));
        lines.push(...formatInspectSection("CLI commands", inspect.cliCommands));
        lines.push(...formatInspectSection("Services", inspect.services));
        lines.push(...formatInspectSection("Gateway methods", inspect.gatewayMethods));
        lines.push(...formatInspectSection("MCP servers", inspect.mcpServers.map((entry) => entry.hasStdioTransport ? entry.name : `${entry.name} (unsupported transport)`)));
        lines.push(...formatInspectSection("LSP servers", inspect.lspServers.map((entry) => entry.hasStdioTransport ? entry.name : `${entry.name} (unsupported transport)`)));
        if (inspect.httpRouteCount > 0) {
            lines.push(...formatInspectSection("HTTP routes", [String(inspect.httpRouteCount)]));
        }
        const policyLines = [];
        if (typeof inspect.policy.allowPromptInjection === "boolean") {
            policyLines.push(`allowPromptInjection: ${inspect.policy.allowPromptInjection}`);
        }
        if (typeof inspect.policy.allowModelOverride === "boolean") {
            policyLines.push(`allowModelOverride: ${inspect.policy.allowModelOverride}`);
        }
        if (inspect.policy.hasAllowedModelsConfig) {
            policyLines.push(`allowedModels: ${inspect.policy.allowedModels.length > 0
                ? inspect.policy.allowedModels.join(", ")
                : "(configured but empty)"}`);
        }
        lines.push(...formatInspectSection("Policy", policyLines));
        lines.push(...formatInspectSection("Diagnostics", inspect.diagnostics.map((entry) => `${entry.level.toUpperCase()}: ${entry.message}`)));
        lines.push(...formatInspectSection("Install", formatInstallLines(install)));
        if (inspect.plugin.error) {
            lines.push("", `${theme_js_1.theme.error("Error:")} ${inspect.plugin.error}`);
        }
        runtime_js_1.defaultRuntime.log(lines.join("\n"));
    });
    plugins
        .command("enable")
        .description("Enable a plugin in config")
        .argument("<id>", "Plugin id")
        .action(async (id) => {
        const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
        const cfg = (snapshot.sourceConfig ?? snapshot.config);
        const enableResult = (0, enable_js_1.enablePluginInConfig)(cfg, id);
        let next = enableResult.config;
        const slotResult = (0, plugins_command_helpers_js_1.applySlotSelectionForPlugin)(next, id);
        next = slotResult.config;
        await (0, config_js_1.replaceConfigFile)({
            nextConfig: next,
            ...(snapshot.hash !== undefined ? { baseHash: snapshot.hash } : {}),
        });
        (0, plugins_command_helpers_js_1.logSlotWarnings)(slotResult.warnings);
        if (enableResult.enabled) {
            runtime_js_1.defaultRuntime.log(`Enabled plugin "${id}". Restart the gateway to apply.`);
            return;
        }
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(`Plugin "${id}" could not be enabled (${enableResult.reason ?? "unknown reason"}).`));
    });
    plugins
        .command("disable")
        .description("Disable a plugin in config")
        .argument("<id>", "Plugin id")
        .action(async (id) => {
        const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
        const cfg = (snapshot.sourceConfig ?? snapshot.config);
        const next = (0, plugins_config_js_1.setPluginEnabledInConfig)(cfg, id, false);
        await (0, config_js_1.replaceConfigFile)({
            nextConfig: next,
            ...(snapshot.hash !== undefined ? { baseHash: snapshot.hash } : {}),
        });
        runtime_js_1.defaultRuntime.log(`Disabled plugin "${id}". Restart the gateway to apply.`);
    });
    plugins
        .command("uninstall")
        .description("Uninstall a plugin")
        .argument("<id>", "Plugin id")
        .option("--keep-files", "Keep installed files on disk", false)
        .option("--keep-config", "Deprecated alias for --keep-files", false)
        .option("--force", "Skip confirmation prompt", false)
        .option("--dry-run", "Show what would be removed without making changes", false)
        .action(async (id, opts) => {
        const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
        const cfg = (snapshot.sourceConfig ?? snapshot.config);
        const report = (0, status_js_1.buildPluginDiagnosticsReport)({ config: cfg });
        const extensionsDir = node_path_1.default.join((0, paths_js_1.resolveStateDir)(process.env, node_os_1.default.homedir), "extensions");
        const keepFiles = Boolean(opts.keepFiles || opts.keepConfig);
        if (opts.keepConfig) {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn("`--keep-config` is deprecated, use `--keep-files`."));
        }
        const { plugin, pluginId } = (0, plugins_uninstall_selection_js_1.resolvePluginUninstallId)({
            rawId: id,
            config: cfg,
            plugins: report.plugins,
        });
        const hasEntry = pluginId in (cfg.plugins?.entries ?? {});
        const hasInstall = pluginId in (cfg.plugins?.installs ?? {});
        if (!hasEntry && !hasInstall) {
            if (plugin) {
                runtime_js_1.defaultRuntime.error(`Plugin "${pluginId}" is not managed by plugins config/install records and cannot be uninstalled.`);
            }
            else {
                runtime_js_1.defaultRuntime.error(`Plugin not found: ${id}`);
            }
            return runtime_js_1.defaultRuntime.exit(1);
        }
        const install = cfg.plugins?.installs?.[pluginId];
        const isLinked = install?.source === "path";
        const preview = [];
        if (hasEntry) {
            preview.push("config entry");
        }
        if (hasInstall) {
            preview.push("install record");
        }
        if (cfg.plugins?.allow?.includes(pluginId)) {
            preview.push("allowlist entry");
        }
        if (isLinked &&
            install?.sourcePath &&
            cfg.plugins?.load?.paths?.includes(install.sourcePath)) {
            preview.push("load path");
        }
        if (cfg.plugins?.slots?.memory === pluginId) {
            preview.push(`memory slot (will reset to "memory-core")`);
        }
        const channelIds = plugin?.status === "loaded" ? plugin.channelIds : undefined;
        const channels = cfg.channels;
        if (hasInstall && channels) {
            for (const key of (0, uninstall_js_1.resolveUninstallChannelConfigKeys)(pluginId, { channelIds })) {
                if (Object.hasOwn(channels, key)) {
                    preview.push(`channel config (channels.${key})`);
                }
            }
        }
        const deleteTarget = !keepFiles
            ? (0, uninstall_js_1.resolveUninstallDirectoryTarget)({
                pluginId,
                hasInstall,
                installRecord: install,
                extensionsDir,
            })
            : null;
        if (deleteTarget) {
            preview.push(`directory: ${(0, utils_js_1.shortenHomePath)(deleteTarget)}`);
        }
        const pluginName = plugin?.name || pluginId;
        runtime_js_1.defaultRuntime.log(`Plugin: ${theme_js_1.theme.command(pluginName)}${pluginName !== pluginId ? theme_js_1.theme.muted(` (${pluginId})`) : ""}`);
        runtime_js_1.defaultRuntime.log(`Will remove: ${preview.length > 0 ? preview.join(", ") : "(nothing)"}`);
        if (opts.dryRun) {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted("Dry run, no changes made."));
            return;
        }
        if (!opts.force) {
            const confirmed = await (0, prompt_js_1.promptYesNo)(`Uninstall plugin "${pluginId}"?`);
            if (!confirmed) {
                runtime_js_1.defaultRuntime.log("Cancelled.");
                return;
            }
        }
        const result = await (0, uninstall_js_1.uninstallPlugin)({
            config: cfg,
            pluginId,
            channelIds,
            deleteFiles: !keepFiles,
            extensionsDir,
        });
        if (!result.ok) {
            runtime_js_1.defaultRuntime.error(result.error);
            return runtime_js_1.defaultRuntime.exit(1);
        }
        for (const warning of result.warnings) {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(warning));
        }
        await (0, config_js_1.replaceConfigFile)({
            nextConfig: result.config,
            ...(snapshot.hash !== undefined ? { baseHash: snapshot.hash } : {}),
        });
        const removed = [];
        if (result.actions.entry) {
            removed.push("config entry");
        }
        if (result.actions.install) {
            removed.push("install record");
        }
        if (result.actions.allowlist) {
            removed.push("allowlist");
        }
        if (result.actions.loadPath) {
            removed.push("load path");
        }
        if (result.actions.memorySlot) {
            removed.push("memory slot");
        }
        if (result.actions.channelConfig) {
            removed.push("channel config");
        }
        if (result.actions.directory) {
            removed.push("directory");
        }
        runtime_js_1.defaultRuntime.log(`Uninstalled plugin "${pluginId}". Removed: ${removed.length > 0 ? removed.join(", ") : "nothing"}.`);
        runtime_js_1.defaultRuntime.log("Restart the gateway to apply changes.");
    });
    plugins
        .command("install")
        .description("Install a plugin or hook pack (path, archive, npm spec, clawhub:package, or marketplace entry)")
        .argument("<path-or-spec-or-plugin>", "Path (.ts/.js/.zip/.tgz/.tar.gz), npm package spec, or marketplace plugin name")
        .option("-l, --link", "Link a local path instead of copying", false)
        .option("--force", "Overwrite an existing installed plugin or hook pack", false)
        .option("--pin", "Record npm installs as exact resolved <name>@<version>", false)
        .option("--dangerously-force-unsafe-install", "Bypass built-in dangerous-code install blocking (plugin hooks may still block)", false)
        .option("--marketplace <source>", "Install a Claude marketplace plugin from a local repo/path or git/GitHub source")
        .action(async (raw, opts) => {
        await (0, plugins_install_command_js_1.runPluginInstallCommand)({ raw, opts });
    });
    plugins
        .command("update")
        .description("Update installed plugins and tracked hook packs")
        .argument("[id]", "Plugin or hook-pack id (omit with --all)")
        .option("--all", "Update all tracked plugins and hook packs", false)
        .option("--dry-run", "Show what would change without writing", false)
        .option("--dangerously-force-unsafe-install", "Bypass built-in dangerous-code update blocking for plugins (plugin hooks may still block)", false)
        .action(async (id, opts) => {
        await (0, plugins_update_command_js_1.runPluginUpdateCommand)({ id, opts });
    });
    plugins
        .command("doctor")
        .description("Report plugin load issues")
        .action(() => {
        const report = (0, status_js_1.buildPluginDiagnosticsReport)();
        const errors = report.plugins.filter((p) => p.status === "error");
        const diags = report.diagnostics.filter((d) => d.level === "error");
        const compatibility = (0, status_js_1.buildPluginCompatibilityNotices)({ report });
        if (errors.length === 0 && diags.length === 0 && compatibility.length === 0) {
            runtime_js_1.defaultRuntime.log("No plugin issues detected.");
            return;
        }
        const lines = [];
        if (errors.length > 0) {
            lines.push(theme_js_1.theme.error("Plugin errors:"));
            for (const entry of errors) {
                const phase = entry.failurePhase ? ` [${entry.failurePhase}]` : "";
                lines.push(`- ${entry.id}${phase}: ${entry.error ?? "failed to load"} (${entry.source})`);
            }
        }
        if (diags.length > 0) {
            if (lines.length > 0) {
                lines.push("");
            }
            lines.push(theme_js_1.theme.warn("Diagnostics:"));
            for (const diag of diags) {
                const target = diag.pluginId ? `${diag.pluginId}: ` : "";
                lines.push(`- ${target}${diag.message}`);
            }
        }
        if (compatibility.length > 0) {
            if (lines.length > 0) {
                lines.push("");
            }
            lines.push(theme_js_1.theme.warn("Compatibility:"));
            for (const notice of compatibility) {
                const marker = notice.severity === "warn" ? theme_js_1.theme.warn("warn") : theme_js_1.theme.muted("info");
                lines.push(`- ${(0, status_js_1.formatPluginCompatibilityNotice)(notice)} [${marker}]`);
            }
        }
        const docs = (0, links_js_1.formatDocsLink)("/plugin", "docs.openclaw.ai/plugin");
        lines.push("");
        lines.push(`${theme_js_1.theme.muted("Docs:")} ${docs}`);
        runtime_js_1.defaultRuntime.log(lines.join("\n"));
    });
    const marketplace = plugins
        .command("marketplace")
        .description("Inspect Claude-compatible plugin marketplaces");
    marketplace
        .command("list")
        .description("List plugins published by a marketplace source")
        .argument("<source>", "Local marketplace path/repo or git/GitHub source")
        .option("--json", "Print JSON")
        .action(async (source, opts) => {
        const result = await (0, marketplace_js_1.listMarketplacePlugins)({
            marketplace: source,
            logger: (0, plugins_command_helpers_js_1.createPluginInstallLogger)(),
        });
        if (!result.ok) {
            runtime_js_1.defaultRuntime.error(result.error);
            return runtime_js_1.defaultRuntime.exit(1);
        }
        if (opts.json) {
            runtime_js_1.defaultRuntime.writeJson({
                source: result.sourceLabel,
                name: result.manifest.name,
                version: result.manifest.version,
                plugins: result.manifest.plugins,
            });
            return;
        }
        if (result.manifest.plugins.length === 0) {
            runtime_js_1.defaultRuntime.log(`No plugins found in marketplace ${result.sourceLabel}.`);
            return;
        }
        runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.heading("Marketplace")} ${theme_js_1.theme.muted(result.manifest.name ?? result.sourceLabel)}`);
        for (const plugin of result.manifest.plugins) {
            const suffix = plugin.version ? theme_js_1.theme.muted(` v${plugin.version}`) : "";
            const desc = plugin.description ? ` - ${theme_js_1.theme.muted(plugin.description)}` : "";
            runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.command(plugin.name)}${suffix}${desc}`);
        }
    });
}
