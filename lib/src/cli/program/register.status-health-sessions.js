"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerStatusHealthSessionsCommands = registerStatusHealthSessionsCommands;
const flows_js_1 = require("../../commands/flows.js");
const health_js_1 = require("../../commands/health.js");
const sessions_cleanup_js_1 = require("../../commands/sessions-cleanup.js");
const sessions_js_1 = require("../../commands/sessions.js");
const status_js_1 = require("../../commands/status.js");
const tasks_js_1 = require("../../commands/tasks.js");
const globals_js_1 = require("../../globals.js");
const runtime_js_1 = require("../../runtime.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const cli_utils_js_1 = require("../cli-utils.js");
const help_format_js_1 = require("../help-format.js");
const helpers_js_1 = require("./helpers.js");
function resolveVerbose(opts) {
    return Boolean(opts.verbose || opts.debug);
}
function parseTimeoutMs(timeout) {
    const parsed = (0, helpers_js_1.parsePositiveIntOrUndefined)(timeout);
    if (timeout !== undefined && parsed === undefined) {
        runtime_js_1.defaultRuntime.error("--timeout must be a positive integer (milliseconds)");
        runtime_js_1.defaultRuntime.exit(1);
        return null;
    }
    return parsed;
}
async function runWithVerboseAndTimeout(opts, action) {
    const verbose = resolveVerbose(opts);
    (0, globals_js_1.setVerbose)(verbose);
    const timeoutMs = parseTimeoutMs(opts.timeout);
    if (timeoutMs === null) {
        return;
    }
    await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
        await action({ verbose, timeoutMs });
    });
}
function registerStatusHealthSessionsCommands(program) {
    program
        .command("status")
        .description("Show channel health and recent session recipients")
        .option("--json", "Output JSON instead of text", false)
        .option("--all", "Full diagnosis (read-only, pasteable)", false)
        .option("--usage", "Show model provider usage/quota snapshots", false)
        .option("--deep", "Probe channels (WhatsApp Web + Telegram + Discord + Slack + Signal)", false)
        .option("--timeout <ms>", "Probe timeout in milliseconds", "10000")
        .option("--verbose", "Verbose logging", false)
        .option("--debug", "Alias for --verbose", false)
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)([
        ["openclaw status", "Show channel health + session summary."],
        ["openclaw status --all", "Full diagnosis (read-only)."],
        ["openclaw status --json", "Machine-readable output."],
        ["openclaw status --usage", "Show model provider usage/quota snapshots."],
        [
            "openclaw status --deep",
            "Run channel probes (WA + Telegram + Discord + Slack + Signal).",
        ],
        ["openclaw status --deep --timeout 5000", "Tighten probe timeout."],
    ])}`)
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/status", "docs.openclaw.ai/cli/status")}\n`)
        .action(async (opts) => {
        await runWithVerboseAndTimeout(opts, async ({ verbose, timeoutMs }) => {
            await (0, status_js_1.statusCommand)({
                json: Boolean(opts.json),
                all: Boolean(opts.all),
                deep: Boolean(opts.deep),
                usage: Boolean(opts.usage),
                timeoutMs,
                verbose,
            }, runtime_js_1.defaultRuntime);
        });
    });
    program
        .command("health")
        .description("Fetch health from the running gateway")
        .option("--json", "Output JSON instead of text", false)
        .option("--timeout <ms>", "Connection timeout in milliseconds", "10000")
        .option("--verbose", "Verbose logging", false)
        .option("--debug", "Alias for --verbose", false)
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/health", "docs.openclaw.ai/cli/health")}\n`)
        .action(async (opts) => {
        await runWithVerboseAndTimeout(opts, async ({ verbose, timeoutMs }) => {
            await (0, health_js_1.healthCommand)({
                json: Boolean(opts.json),
                timeoutMs,
                verbose,
            }, runtime_js_1.defaultRuntime);
        });
    });
    const sessionsCmd = program
        .command("sessions")
        .description("List stored conversation sessions")
        .option("--json", "Output as JSON", false)
        .option("--verbose", "Verbose logging", false)
        .option("--store <path>", "Path to session store (default: resolved from config)")
        .option("--agent <id>", "Agent id to inspect (default: configured default agent)")
        .option("--all-agents", "Aggregate sessions across all configured agents", false)
        .option("--active <minutes>", "Only show sessions updated within the past N minutes")
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)([
        ["openclaw sessions", "List all sessions."],
        ["openclaw sessions --agent work", "List sessions for one agent."],
        ["openclaw sessions --all-agents", "Aggregate sessions across agents."],
        ["openclaw sessions --active 120", "Only last 2 hours."],
        ["openclaw sessions --json", "Machine-readable output."],
        ["openclaw sessions --store ./tmp/sessions.json", "Use a specific session store."],
    ])}\n\n${theme_js_1.theme.muted("Shows token usage per session when the agent reports it; set agents.defaults.contextTokens to cap the window and show %.")}`)
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/sessions", "docs.openclaw.ai/cli/sessions")}\n`)
        .action(async (opts) => {
        (0, globals_js_1.setVerbose)(Boolean(opts.verbose));
        await (0, sessions_js_1.sessionsCommand)({
            json: Boolean(opts.json),
            store: opts.store,
            agent: opts.agent,
            allAgents: Boolean(opts.allAgents),
            active: opts.active,
        }, runtime_js_1.defaultRuntime);
    });
    sessionsCmd.enablePositionalOptions();
    sessionsCmd
        .command("cleanup")
        .description("Run session-store maintenance now")
        .option("--store <path>", "Path to session store (default: resolved from config)")
        .option("--agent <id>", "Agent id to maintain (default: configured default agent)")
        .option("--all-agents", "Run maintenance across all configured agents", false)
        .option("--dry-run", "Preview maintenance actions without writing", false)
        .option("--enforce", "Apply maintenance even when configured mode is warn", false)
        .option("--fix-missing", "Remove store entries whose transcript files are missing (bypasses age/count retention)", false)
        .option("--active-key <key>", "Protect this session key from budget-eviction")
        .option("--json", "Output JSON", false)
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)([
        ["openclaw sessions cleanup --dry-run", "Preview stale/cap cleanup."],
        [
            "openclaw sessions cleanup --dry-run --fix-missing",
            "Also preview pruning entries with missing transcript files.",
        ],
        ["openclaw sessions cleanup --enforce", "Apply maintenance now."],
        ["openclaw sessions cleanup --agent work --dry-run", "Preview one agent store."],
        ["openclaw sessions cleanup --all-agents --dry-run", "Preview all agent stores."],
        [
            "openclaw sessions cleanup --enforce --store ./tmp/sessions.json",
            "Use a specific store.",
        ],
    ])}`)
        .action(async (opts, command) => {
        const parentOpts = command.parent?.opts();
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, sessions_cleanup_js_1.sessionsCleanupCommand)({
                store: opts.store ?? parentOpts?.store,
                agent: opts.agent ?? parentOpts?.agent,
                allAgents: Boolean(opts.allAgents || parentOpts?.allAgents),
                dryRun: Boolean(opts.dryRun),
                enforce: Boolean(opts.enforce),
                fixMissing: Boolean(opts.fixMissing),
                activeKey: opts.activeKey,
                json: Boolean(opts.json || parentOpts?.json),
            }, runtime_js_1.defaultRuntime);
        });
    });
    const tasksCmd = program
        .command("tasks")
        .description("Inspect durable background tasks and TaskFlow state")
        .option("--json", "Output as JSON", false)
        .option("--runtime <name>", "Filter by kind (subagent, acp, cron, cli)")
        .option("--status <name>", "Filter by status (queued, running, succeeded, failed, timed_out, cancelled, lost)")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, tasks_js_1.tasksListCommand)({
                json: Boolean(opts.json),
                runtime: opts.runtime,
                status: opts.status,
            }, runtime_js_1.defaultRuntime);
        });
    });
    tasksCmd.enablePositionalOptions();
    tasksCmd
        .command("list")
        .description("List tracked background tasks")
        .option("--json", "Output as JSON", false)
        .option("--runtime <name>", "Filter by kind (subagent, acp, cron, cli)")
        .option("--status <name>", "Filter by status (queued, running, succeeded, failed, timed_out, cancelled, lost)")
        .action(async (opts, command) => {
        const parentOpts = command.parent?.opts();
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, tasks_js_1.tasksListCommand)({
                json: Boolean(opts.json || parentOpts?.json),
                runtime: opts.runtime ?? parentOpts?.runtime,
                status: opts.status ?? parentOpts?.status,
            }, runtime_js_1.defaultRuntime);
        });
    });
    tasksCmd
        .command("audit")
        .description("Show stale or broken background tasks and TaskFlows")
        .option("--json", "Output as JSON", false)
        .option("--severity <level>", "Filter by severity (warn, error)")
        .option("--code <name>", "Filter by finding code (stale_queued, stale_running, lost, delivery_failed, missing_cleanup, inconsistent_timestamps, restore_failed, stale_waiting, stale_blocked, cancel_stuck, missing_linked_tasks, blocked_task_missing)")
        .option("--limit <n>", "Limit displayed findings")
        .action(async (opts, command) => {
        const parentOpts = command.parent?.opts();
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, tasks_js_1.tasksAuditCommand)({
                json: Boolean(opts.json || parentOpts?.json),
                severity: opts.severity,
                code: opts.code,
                limit: (0, helpers_js_1.parsePositiveIntOrUndefined)(opts.limit),
            }, runtime_js_1.defaultRuntime);
        });
    });
    tasksCmd
        .command("maintenance")
        .description("Preview or apply tasks and TaskFlow maintenance")
        .option("--json", "Output as JSON", false)
        .option("--apply", "Apply reconciliation, cleanup stamping, and pruning", false)
        .action(async (opts, command) => {
        const parentOpts = command.parent?.opts();
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, tasks_js_1.tasksMaintenanceCommand)({
                json: Boolean(opts.json || parentOpts?.json),
                apply: Boolean(opts.apply),
            }, runtime_js_1.defaultRuntime);
        });
    });
    tasksCmd
        .command("show")
        .description("Show one background task by task id, run id, or session key")
        .argument("<lookup>", "Task id, run id, or session key")
        .option("--json", "Output as JSON", false)
        .action(async (lookup, opts, command) => {
        const parentOpts = command.parent?.opts();
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, tasks_js_1.tasksShowCommand)({
                lookup,
                json: Boolean(opts.json || parentOpts?.json),
            }, runtime_js_1.defaultRuntime);
        });
    });
    tasksCmd
        .command("notify")
        .description("Set task notify policy")
        .argument("<lookup>", "Task id, run id, or session key")
        .argument("<notify>", "Notify policy (done_only, state_changes, silent)")
        .action(async (lookup, notify) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, tasks_js_1.tasksNotifyCommand)({
                lookup,
                notify: notify,
            }, runtime_js_1.defaultRuntime);
        });
    });
    tasksCmd
        .command("cancel")
        .description("Cancel a running background task")
        .argument("<lookup>", "Task id, run id, or session key")
        .action(async (lookup) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, tasks_js_1.tasksCancelCommand)({
                lookup,
            }, runtime_js_1.defaultRuntime);
        });
    });
    const tasksFlowCmd = tasksCmd
        .command("flow")
        .description("Inspect durable TaskFlow state under tasks");
    tasksFlowCmd
        .command("list")
        .description("List tracked TaskFlows")
        .option("--json", "Output as JSON", false)
        .option("--status <name>", "Filter by status (queued, running, waiting, blocked, succeeded, failed, cancelled, lost)")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, flows_js_1.flowsListCommand)({
                json: Boolean(opts.json),
                status: opts.status,
            }, runtime_js_1.defaultRuntime);
        });
    });
    tasksFlowCmd
        .command("show")
        .description("Show one TaskFlow by flow id or owner key")
        .argument("<lookup>", "Flow id or owner key")
        .option("--json", "Output as JSON", false)
        .action(async (lookup, opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, flows_js_1.flowsShowCommand)({
                lookup,
                json: Boolean(opts.json),
            }, runtime_js_1.defaultRuntime);
        });
    });
    tasksFlowCmd
        .command("cancel")
        .description("Cancel a running TaskFlow")
        .argument("<lookup>", "Flow id or owner key")
        .action(async (lookup) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, flows_js_1.flowsCancelCommand)({
                lookup,
            }, runtime_js_1.defaultRuntime);
        });
    });
}
