"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatHooksList = formatHooksList;
exports.formatHookInfo = formatHookInfo;
exports.formatHooksCheck = formatHooksCheck;
exports.enableHook = enableHook;
exports.disableHook = disableHook;
exports.registerHooksCli = registerHooksCli;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const config_js_1 = require("../config/config.js");
const hooks_status_js_1 = require("../hooks/hooks-status.js");
const policy_js_1 = require("../hooks/policy.js");
const workspace_js_1 = require("../hooks/workspace.js");
const errors_js_1 = require("../infra/errors.js");
const status_js_1 = require("../plugins/status.js");
const runtime_js_1 = require("../runtime.js");
const links_js_1 = require("../terminal/links.js");
const table_js_1 = require("../terminal/table.js");
const theme_js_1 = require("../terminal/theme.js");
const utils_js_1 = require("../utils.js");
const command_format_js_1 = require("./command-format.js");
const plugins_install_command_js_1 = require("./plugins-install-command.js");
const plugins_update_command_js_1 = require("./plugins-update-command.js");
function mergeHookEntries(pluginEntries, workspaceEntries) {
    return (0, policy_js_1.resolveHookEntries)([...pluginEntries, ...workspaceEntries]);
}
function buildHooksReport(config) {
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(config, (0, agent_scope_js_1.resolveDefaultAgentId)(config));
    const workspaceEntries = (0, workspace_js_1.loadWorkspaceHookEntries)(workspaceDir, { config });
    const pluginReport = (0, status_js_1.buildPluginDiagnosticsReport)({ config, workspaceDir });
    const pluginEntries = pluginReport.hooks.map((hook) => hook.entry);
    const entries = mergeHookEntries(pluginEntries, workspaceEntries);
    return (0, hooks_status_js_1.buildWorkspaceHookStatus)(workspaceDir, { config, entries });
}
function resolveHookForToggle(report, hookName, opts) {
    const hook = report.hooks.find((h) => h.name === hookName);
    if (!hook) {
        throw new Error(`Hook "${hookName}" not found`);
    }
    if (hook.managedByPlugin) {
        throw new Error(`Hook "${hookName}" is managed by plugin "${hook.pluginId ?? "unknown"}" and cannot be enabled/disabled.`);
    }
    if (opts?.requireEligible && !hook.requirementsSatisfied) {
        throw new Error(`Hook "${hookName}" is not eligible (missing requirements)`);
    }
    return hook;
}
function buildConfigWithHookEnabled(params) {
    const entries = { ...params.config.hooks?.internal?.entries };
    entries[params.hookName] = { ...entries[params.hookName], enabled: params.enabled };
    const internal = {
        ...params.config.hooks?.internal,
        ...(params.ensureHooksEnabled ? { enabled: true } : {}),
        entries,
    };
    return {
        ...params.config,
        hooks: {
            ...params.config.hooks,
            internal,
        },
    };
}
function formatHookStatus(hook) {
    if (hook.loadable) {
        return theme_js_1.theme.success("✓ ready");
    }
    if (!hook.enabledByConfig) {
        return theme_js_1.theme.warn("⏸ disabled");
    }
    return theme_js_1.theme.error("✗ missing");
}
function formatHookName(hook) {
    const emoji = hook.emoji ?? "🔗";
    return `${emoji} ${theme_js_1.theme.command(hook.name)}`;
}
function formatHookSource(hook) {
    if (!hook.managedByPlugin) {
        return hook.source;
    }
    return `plugin:${hook.pluginId ?? "unknown"}`;
}
function formatHookMissingSummary(hook) {
    const missing = [];
    if (hook.missing.bins.length > 0) {
        missing.push(`bins: ${hook.missing.bins.join(", ")}`);
    }
    if (hook.missing.anyBins.length > 0) {
        missing.push(`anyBins: ${hook.missing.anyBins.join(", ")}`);
    }
    if (hook.missing.env.length > 0) {
        missing.push(`env: ${hook.missing.env.join(", ")}`);
    }
    if (hook.missing.config.length > 0) {
        missing.push(`config: ${hook.missing.config.join(", ")}`);
    }
    if (hook.missing.os.length > 0) {
        missing.push(`os: ${hook.missing.os.join(", ")}`);
    }
    return missing.join("; ");
}
function exitHooksCliWithError(err) {
    runtime_js_1.defaultRuntime.error(`${theme_js_1.theme.error("Error:")} ${(0, errors_js_1.formatErrorMessage)(err)}`);
    process.exit(1);
}
function writeHooksOutput(value, json) {
    if (json) {
        runtime_js_1.defaultRuntime.writeStdout(value);
        return;
    }
    runtime_js_1.defaultRuntime.log(value);
}
async function runHooksCliAction(action) {
    try {
        await action();
    }
    catch (err) {
        exitHooksCliWithError(err);
    }
}
/**
 * Format the hooks list output
 */
function formatHooksList(report, opts) {
    const hooks = opts.eligible ? report.hooks.filter((h) => h.loadable) : report.hooks;
    if (opts.json) {
        const jsonReport = {
            workspaceDir: report.workspaceDir,
            managedHooksDir: report.managedHooksDir,
            hooks: hooks.map((h) => ({
                name: h.name,
                description: h.description,
                emoji: h.emoji,
                eligible: h.loadable,
                disabled: !h.enabledByConfig,
                enabledByConfig: h.enabledByConfig,
                requirementsSatisfied: h.requirementsSatisfied,
                loadable: h.loadable,
                blockedReason: h.blockedReason,
                source: h.source,
                pluginId: h.pluginId,
                events: h.events,
                homepage: h.homepage,
                missing: h.missing,
                managedByPlugin: h.managedByPlugin,
            })),
        };
        return JSON.stringify(jsonReport, null, 2);
    }
    if (hooks.length === 0) {
        const message = opts.eligible
            ? `No eligible hooks found. Run \`${(0, command_format_js_1.formatCliCommand)("openclaw hooks list")}\` to see all hooks.`
            : "No hooks found.";
        return message;
    }
    const eligible = hooks.filter((h) => h.loadable);
    const tableWidth = (0, table_js_1.getTerminalTableWidth)();
    const rows = hooks.map((hook) => {
        const missing = formatHookMissingSummary(hook);
        return {
            Status: formatHookStatus(hook),
            Hook: formatHookName(hook),
            Description: theme_js_1.theme.muted(hook.description),
            Source: formatHookSource(hook),
            Missing: missing ? theme_js_1.theme.warn(missing) : "",
        };
    });
    const columns = [
        { key: "Status", header: "Status", minWidth: 10 },
        { key: "Hook", header: "Hook", minWidth: 18, flex: true },
        { key: "Description", header: "Description", minWidth: 24, flex: true },
        { key: "Source", header: "Source", minWidth: 12, flex: true },
    ];
    if (opts.verbose) {
        columns.push({ key: "Missing", header: "Missing", minWidth: 18, flex: true });
    }
    const lines = [];
    lines.push(`${theme_js_1.theme.heading("Hooks")} ${theme_js_1.theme.muted(`(${eligible.length}/${hooks.length} ready)`)}`);
    lines.push((0, table_js_1.renderTable)({
        width: tableWidth,
        columns,
        rows,
    }).trimEnd());
    return lines.join("\n");
}
/**
 * Format detailed info for a single hook
 */
function formatHookInfo(report, hookName, opts) {
    const hook = report.hooks.find((h) => h.name === hookName || h.hookKey === hookName);
    if (!hook) {
        if (opts.json) {
            return JSON.stringify({ error: "not found", hook: hookName }, null, 2);
        }
        return `Hook "${hookName}" not found. Run \`${(0, command_format_js_1.formatCliCommand)("openclaw hooks list")}\` to see available hooks.`;
    }
    if (opts.json) {
        return JSON.stringify({
            ...hook,
            eligible: hook.loadable,
            disabled: !hook.enabledByConfig,
        }, null, 2);
    }
    const lines = [];
    const emoji = hook.emoji ?? "🔗";
    const status = hook.loadable
        ? theme_js_1.theme.success("✓ Ready")
        : !hook.enabledByConfig
            ? theme_js_1.theme.warn("⏸ Disabled")
            : theme_js_1.theme.error("✗ Missing requirements");
    lines.push(`${emoji} ${theme_js_1.theme.heading(hook.name)} ${status}`);
    lines.push("");
    lines.push(hook.description);
    lines.push("");
    // Details
    lines.push(theme_js_1.theme.heading("Details:"));
    if (hook.managedByPlugin) {
        lines.push(`${theme_js_1.theme.muted("  Source:")} ${hook.source} (${hook.pluginId ?? "unknown"})`);
    }
    else {
        lines.push(`${theme_js_1.theme.muted("  Source:")} ${hook.source}`);
    }
    lines.push(`${theme_js_1.theme.muted("  Path:")} ${(0, utils_js_1.shortenHomePath)(hook.filePath)}`);
    lines.push(`${theme_js_1.theme.muted("  Handler:")} ${(0, utils_js_1.shortenHomePath)(hook.handlerPath)}`);
    if (hook.homepage) {
        lines.push(`${theme_js_1.theme.muted("  Homepage:")} ${hook.homepage}`);
    }
    if (hook.events.length > 0) {
        lines.push(`${theme_js_1.theme.muted("  Events:")} ${hook.events.join(", ")}`);
    }
    if (hook.managedByPlugin) {
        lines.push(theme_js_1.theme.muted("  Managed by plugin; enable/disable via hooks CLI not available."));
    }
    if (hook.blockedReason) {
        lines.push(`${theme_js_1.theme.muted("  Blocked reason:")} ${hook.blockedReason}`);
    }
    // Requirements
    const hasRequirements = hook.requirements.bins.length > 0 ||
        hook.requirements.anyBins.length > 0 ||
        hook.requirements.env.length > 0 ||
        hook.requirements.config.length > 0 ||
        hook.requirements.os.length > 0;
    if (hasRequirements) {
        lines.push("");
        lines.push(theme_js_1.theme.heading("Requirements:"));
        if (hook.requirements.bins.length > 0) {
            const binsStatus = hook.requirements.bins.map((bin) => {
                const missing = hook.missing.bins.includes(bin);
                return missing ? theme_js_1.theme.error(`✗ ${bin}`) : theme_js_1.theme.success(`✓ ${bin}`);
            });
            lines.push(`${theme_js_1.theme.muted("  Binaries:")} ${binsStatus.join(", ")}`);
        }
        if (hook.requirements.anyBins.length > 0) {
            const anyBinsStatus = hook.missing.anyBins.length > 0
                ? theme_js_1.theme.error(`✗ (any of: ${hook.requirements.anyBins.join(", ")})`)
                : theme_js_1.theme.success(`✓ (any of: ${hook.requirements.anyBins.join(", ")})`);
            lines.push(`${theme_js_1.theme.muted("  Any binary:")} ${anyBinsStatus}`);
        }
        if (hook.requirements.env.length > 0) {
            const envStatus = hook.requirements.env.map((env) => {
                const missing = hook.missing.env.includes(env);
                return missing ? theme_js_1.theme.error(`✗ ${env}`) : theme_js_1.theme.success(`✓ ${env}`);
            });
            lines.push(`${theme_js_1.theme.muted("  Environment:")} ${envStatus.join(", ")}`);
        }
        if (hook.requirements.config.length > 0) {
            const configStatus = hook.configChecks.map((check) => {
                return check.satisfied ? theme_js_1.theme.success(`✓ ${check.path}`) : theme_js_1.theme.error(`✗ ${check.path}`);
            });
            lines.push(`${theme_js_1.theme.muted("  Config:")} ${configStatus.join(", ")}`);
        }
        if (hook.requirements.os.length > 0) {
            const osStatus = hook.missing.os.length > 0
                ? theme_js_1.theme.error(`✗ (${hook.requirements.os.join(", ")})`)
                : theme_js_1.theme.success(`✓ (${hook.requirements.os.join(", ")})`);
            lines.push(`${theme_js_1.theme.muted("  OS:")} ${osStatus}`);
        }
    }
    return lines.join("\n");
}
/**
 * Format check output
 */
function formatHooksCheck(report, opts) {
    if (opts.json) {
        const eligible = report.hooks.filter((h) => h.loadable);
        const notEligible = report.hooks.filter((h) => !h.loadable);
        return JSON.stringify({
            total: report.hooks.length,
            eligible: eligible.length,
            notEligible: notEligible.length,
            hooks: {
                eligible: eligible.map((h) => h.name),
                notEligible: notEligible.map((h) => ({
                    name: h.name,
                    blockedReason: h.blockedReason,
                    missing: h.missing,
                })),
            },
        }, null, 2);
    }
    const eligible = report.hooks.filter((h) => h.loadable);
    const notEligible = report.hooks.filter((h) => !h.loadable);
    const lines = [];
    lines.push(theme_js_1.theme.heading("Hooks Status"));
    lines.push("");
    lines.push(`${theme_js_1.theme.muted("Total hooks:")} ${report.hooks.length}`);
    lines.push(`${theme_js_1.theme.success("Ready:")} ${eligible.length}`);
    lines.push(`${theme_js_1.theme.warn("Not ready:")} ${notEligible.length}`);
    if (notEligible.length > 0) {
        lines.push("");
        lines.push(theme_js_1.theme.heading("Hooks not ready:"));
        for (const hook of notEligible) {
            const reasons = [];
            if (hook.blockedReason && hook.blockedReason !== "missing requirements") {
                reasons.push(hook.blockedReason);
            }
            if (hook.missing.bins.length > 0) {
                reasons.push(`bins: ${hook.missing.bins.join(", ")}`);
            }
            if (hook.missing.anyBins.length > 0) {
                reasons.push(`anyBins: ${hook.missing.anyBins.join(", ")}`);
            }
            if (hook.missing.env.length > 0) {
                reasons.push(`env: ${hook.missing.env.join(", ")}`);
            }
            if (hook.missing.config.length > 0) {
                reasons.push(`config: ${hook.missing.config.join(", ")}`);
            }
            if (hook.missing.os.length > 0) {
                reasons.push(`os: ${hook.missing.os.join(", ")}`);
            }
            lines.push(`  ${hook.emoji ?? "🔗"} ${hook.name} - ${reasons.join("; ")}`);
        }
    }
    return lines.join("\n");
}
async function enableHook(hookName) {
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    const config = (snapshot.sourceConfig ?? snapshot.config);
    const hook = resolveHookForToggle(buildHooksReport(config), hookName, { requireEligible: true });
    const nextConfig = buildConfigWithHookEnabled({
        config,
        hookName,
        enabled: true,
        ensureHooksEnabled: true,
    });
    await (0, config_js_1.replaceConfigFile)({
        nextConfig,
        ...(snapshot.hash !== undefined ? { baseHash: snapshot.hash } : {}),
    });
    runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.success("✓")} Enabled hook: ${hook.emoji ?? "🔗"} ${theme_js_1.theme.command(hookName)}`);
}
async function disableHook(hookName) {
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    const config = (snapshot.sourceConfig ?? snapshot.config);
    const hook = resolveHookForToggle(buildHooksReport(config), hookName);
    const nextConfig = buildConfigWithHookEnabled({ config, hookName, enabled: false });
    await (0, config_js_1.replaceConfigFile)({
        nextConfig,
        ...(snapshot.hash !== undefined ? { baseHash: snapshot.hash } : {}),
    });
    runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.warn("⏸")} Disabled hook: ${hook.emoji ?? "🔗"} ${theme_js_1.theme.command(hookName)}`);
}
function registerHooksCli(program) {
    const hooks = program
        .command("hooks")
        .description("Manage internal agent hooks")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/hooks", "docs.openclaw.ai/cli/hooks")}\n`);
    hooks
        .command("list")
        .description("List all hooks")
        .option("--eligible", "Show only eligible hooks", false)
        .option("--json", "Output as JSON", false)
        .option("-v, --verbose", "Show more details including missing requirements", false)
        .action(async (opts) => runHooksCliAction(async () => {
        const config = (0, config_js_1.loadConfig)();
        const report = buildHooksReport(config);
        writeHooksOutput(formatHooksList(report, opts), opts.json);
    }));
    hooks
        .command("info <name>")
        .description("Show detailed information about a hook")
        .option("--json", "Output as JSON", false)
        .action(async (name, opts) => runHooksCliAction(async () => {
        const config = (0, config_js_1.loadConfig)();
        const report = buildHooksReport(config);
        writeHooksOutput(formatHookInfo(report, name, opts), opts.json);
    }));
    hooks
        .command("check")
        .description("Check hooks eligibility status")
        .option("--json", "Output as JSON", false)
        .action(async (opts) => runHooksCliAction(async () => {
        const config = (0, config_js_1.loadConfig)();
        const report = buildHooksReport(config);
        writeHooksOutput(formatHooksCheck(report, opts), opts.json);
    }));
    hooks
        .command("enable <name>")
        .description("Enable a hook")
        .action(async (name) => runHooksCliAction(async () => {
        await enableHook(name);
    }));
    hooks
        .command("disable <name>")
        .description("Disable a hook")
        .action(async (name) => runHooksCliAction(async () => {
        await disableHook(name);
    }));
    hooks
        .command("install")
        .description("Deprecated: install a hook pack via `openclaw plugins install`")
        .argument("<path-or-spec>", "Path to a hook pack or npm package spec")
        .option("-l, --link", "Link a local path instead of copying", false)
        .option("--pin", "Record npm installs as exact resolved <name>@<version>", false)
        .action(async (raw, opts) => {
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn("`openclaw hooks install` is deprecated; use `openclaw plugins install`."));
        await (0, plugins_install_command_js_1.runPluginInstallCommand)({ raw, opts });
    });
    hooks
        .command("update")
        .description("Deprecated: update hook packs via `openclaw plugins update`")
        .argument("[id]", "Hook pack id (omit with --all)")
        .option("--all", "Update all tracked hooks", false)
        .option("--dry-run", "Show what would change without writing", false)
        .action(async (id, opts) => {
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn("`openclaw hooks update` is deprecated; use `openclaw plugins update`."));
        await (0, plugins_update_command_js_1.runPluginUpdateCommand)({ id, opts });
    });
    hooks.action(async () => runHooksCliAction(async () => {
        const config = (0, config_js_1.loadConfig)();
        const report = buildHooksReport(config);
        runtime_js_1.defaultRuntime.log(formatHooksList(report, {}));
    }));
}
