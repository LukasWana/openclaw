"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerAgentCommands = registerAgentCommands;
const agent_via_gateway_js_1 = require("../../commands/agent-via-gateway.js");
const agents_js_1 = require("../../commands/agents.js");
const globals_js_1 = require("../../globals.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const cli_utils_js_1 = require("../cli-utils.js");
const command_options_js_1 = require("../command-options.js");
const deps_js_1 = require("../deps.js");
const help_format_js_1 = require("../help-format.js");
const helpers_js_1 = require("./helpers.js");
function registerAgentCommands(program, args) {
    program
        .command("agent")
        .description("Run an agent turn via the Gateway (use --local for embedded)")
        .requiredOption("-m, --message <text>", "Message body for the agent")
        .option("-t, --to <number>", "Recipient number in E.164 used to derive the session key")
        .option("--session-id <id>", "Use an explicit session id")
        .option("--agent <id>", "Agent id (overrides routing bindings)")
        .option("--thinking <level>", "Thinking level: off | minimal | low | medium | high | xhigh")
        .option("--verbose <on|off>", "Persist agent verbose level for the session")
        .option("--channel <channel>", `Delivery channel: ${args.agentChannelOptions} (omit to use the main session channel)`)
        .option("--reply-to <target>", "Delivery target override (separate from session routing)")
        .option("--reply-channel <channel>", "Delivery channel override (separate from routing)")
        .option("--reply-account <id>", "Delivery account id override")
        .option("--local", "Run the embedded agent locally (requires model provider API keys in your shell)", false)
        .option("--deliver", "Send the agent's reply back to the selected channel", false)
        .option("--json", "Output result as JSON", false)
        .option("--timeout <seconds>", "Override agent command timeout (seconds, default 600 or config value)")
        .addHelpText("after", () => `
${theme_js_1.theme.heading("Examples:")}
${(0, help_format_js_1.formatHelpExamples)([
        ['openclaw agent --to +15555550123 --message "status update"', "Start a new session."],
        ['openclaw agent --agent ops --message "Summarize logs"', "Use a specific agent."],
        [
            'openclaw agent --session-id 1234 --message "Summarize inbox" --thinking medium',
            "Target a session with explicit thinking level.",
        ],
        [
            'openclaw agent --to +15555550123 --message "Trace logs" --verbose on --json',
            "Enable verbose logging and JSON output.",
        ],
        ['openclaw agent --to +15555550123 --message "Summon reply" --deliver', "Deliver reply."],
        [
            'openclaw agent --agent ops --message "Generate report" --deliver --reply-channel slack --reply-to "#reports"',
            "Send reply to a different channel/target.",
        ],
    ])}

${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/agent", "docs.openclaw.ai/cli/agent")}`)
        .action(async (opts) => {
        const verboseLevel = typeof opts.verbose === "string" ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(opts.verbose) : "";
        (0, globals_js_1.setVerbose)(verboseLevel === "on");
        // Build default deps (keeps parity with other commands; future-proofing).
        const deps = (0, deps_js_1.createDefaultDeps)();
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, agent_via_gateway_js_1.agentCliCommand)(opts, runtime_js_1.defaultRuntime, deps);
        });
    });
    const agents = program
        .command("agents")
        .description("Manage isolated agents (workspaces + auth + routing)")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/agents", "docs.openclaw.ai/cli/agents")}\n`);
    agents
        .command("list")
        .description("List configured agents")
        .option("--json", "Output JSON instead of text", false)
        .option("--bindings", "Include routing bindings", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, agents_js_1.agentsListCommand)({ json: Boolean(opts.json), bindings: Boolean(opts.bindings) }, runtime_js_1.defaultRuntime);
        });
    });
    agents
        .command("bindings")
        .description("List routing bindings")
        .option("--agent <id>", "Filter by agent id")
        .option("--json", "Output JSON instead of text", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, agents_js_1.agentsBindingsCommand)({
                agent: opts.agent,
                json: Boolean(opts.json),
            }, runtime_js_1.defaultRuntime);
        });
    });
    agents
        .command("bind")
        .description("Add routing bindings for an agent")
        .option("--agent <id>", "Agent id (defaults to current default agent)")
        .option("--bind <channel[:accountId]>", "Binding to add (repeatable). If omitted, accountId is resolved by channel defaults/hooks.", helpers_js_1.collectOption, [])
        .option("--json", "Output JSON summary", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, agents_js_1.agentsBindCommand)({
                agent: opts.agent,
                bind: Array.isArray(opts.bind) ? opts.bind : undefined,
                json: Boolean(opts.json),
            }, runtime_js_1.defaultRuntime);
        });
    });
    agents
        .command("unbind")
        .description("Remove routing bindings for an agent")
        .option("--agent <id>", "Agent id (defaults to current default agent)")
        .option("--bind <channel[:accountId]>", "Binding to remove (repeatable)", helpers_js_1.collectOption, [])
        .option("--all", "Remove all bindings for this agent", false)
        .option("--json", "Output JSON summary", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, agents_js_1.agentsUnbindCommand)({
                agent: opts.agent,
                bind: Array.isArray(opts.bind) ? opts.bind : undefined,
                all: Boolean(opts.all),
                json: Boolean(opts.json),
            }, runtime_js_1.defaultRuntime);
        });
    });
    agents
        .command("add [name]")
        .description("Add a new isolated agent")
        .option("--workspace <dir>", "Workspace directory for the new agent")
        .option("--model <id>", "Model id for this agent")
        .option("--agent-dir <dir>", "Agent state directory for this agent")
        .option("--bind <channel[:accountId]>", "Route channel binding (repeatable)", helpers_js_1.collectOption, [])
        .option("--non-interactive", "Disable prompts; requires --workspace", false)
        .option("--json", "Output JSON summary", false)
        .action(async (name, opts, command) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            const hasFlags = (0, command_options_js_1.hasExplicitOptions)(command, [
                "workspace",
                "model",
                "agentDir",
                "bind",
                "nonInteractive",
            ]);
            await (0, agents_js_1.agentsAddCommand)({
                name: typeof name === "string" ? name : undefined,
                workspace: opts.workspace,
                model: opts.model,
                agentDir: opts.agentDir,
                bind: Array.isArray(opts.bind) ? opts.bind : undefined,
                nonInteractive: Boolean(opts.nonInteractive),
                json: Boolean(opts.json),
            }, runtime_js_1.defaultRuntime, { hasFlags });
        });
    });
    agents
        .command("set-identity")
        .description("Update an agent identity (name/theme/emoji/avatar)")
        .option("--agent <id>", "Agent id to update")
        .option("--workspace <dir>", "Workspace directory used to locate the agent + IDENTITY.md")
        .option("--identity-file <path>", "Explicit IDENTITY.md path to read")
        .option("--from-identity", "Read values from IDENTITY.md", false)
        .option("--name <name>", "Identity name")
        .option("--theme <theme>", "Identity theme")
        .option("--emoji <emoji>", "Identity emoji")
        .option("--avatar <value>", "Identity avatar (workspace path, http(s) URL, or data URI)")
        .option("--json", "Output JSON summary", false)
        .addHelpText("after", () => `
${theme_js_1.theme.heading("Examples:")}
${(0, help_format_js_1.formatHelpExamples)([
        ['openclaw agents set-identity --agent main --name "OpenClaw" --emoji "🦞"', "Set name + emoji."],
        ["openclaw agents set-identity --agent main --avatar avatars/openclaw.png", "Set avatar path."],
        [
            "openclaw agents set-identity --workspace ~/.openclaw/workspace --from-identity",
            "Load from IDENTITY.md.",
        ],
        [
            "openclaw agents set-identity --identity-file ~/.openclaw/workspace/IDENTITY.md --agent main",
            "Use a specific IDENTITY.md.",
        ],
    ])}
`)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, agents_js_1.agentsSetIdentityCommand)({
                agent: opts.agent,
                workspace: opts.workspace,
                identityFile: opts.identityFile,
                fromIdentity: Boolean(opts.fromIdentity),
                name: opts.name,
                theme: opts.theme,
                emoji: opts.emoji,
                avatar: opts.avatar,
                json: Boolean(opts.json),
            }, runtime_js_1.defaultRuntime);
        });
    });
    agents
        .command("delete <id>")
        .description("Delete an agent and prune workspace/state")
        .option("--force", "Skip confirmation", false)
        .option("--json", "Output JSON summary", false)
        .action(async (id, opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, agents_js_1.agentsDeleteCommand)({
                id: String(id),
                force: Boolean(opts.force),
                json: Boolean(opts.json),
            }, runtime_js_1.defaultRuntime);
        });
    });
    agents.action(async () => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, agents_js_1.agentsListCommand)({}, runtime_js_1.defaultRuntime);
        });
    });
}
