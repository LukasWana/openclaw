"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerSandboxCli = registerSandboxCli;
const sandbox_explain_js_1 = require("../commands/sandbox-explain.js");
const sandbox_js_1 = require("../commands/sandbox.js");
const runtime_js_1 = require("../runtime.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const help_format_js_1 = require("./help-format.js");
// --- Helpers ---
const SANDBOX_EXAMPLES = {
    main: [
        ["openclaw sandbox list", "List all sandbox containers."],
        ["openclaw sandbox list --browser", "List only browser containers."],
        ["openclaw sandbox recreate --all", "Recreate all containers."],
        ["openclaw sandbox recreate --session main", "Recreate a specific session."],
        ["openclaw sandbox recreate --agent mybot", "Recreate agent containers."],
        ["openclaw sandbox explain", "Explain effective sandbox config."],
    ],
    list: [
        ["openclaw sandbox list", "List all sandbox containers."],
        ["openclaw sandbox list --browser", "List only browser containers."],
        ["openclaw sandbox list --json", "JSON output."],
    ],
    recreate: [
        ["openclaw sandbox recreate --all", "Recreate all containers."],
        ["openclaw sandbox recreate --session main", "Recreate a specific session."],
        ["openclaw sandbox recreate --agent mybot", "Recreate a specific agent (includes sub-agents)."],
        ["openclaw sandbox recreate --browser --all", "Recreate only browser containers."],
        ["openclaw sandbox recreate --all --force", "Skip confirmation."],
    ],
    explain: [
        ["openclaw sandbox explain", "Show effective sandbox config."],
        ["openclaw sandbox explain --session agent:main:main", "Explain a specific session."],
        ["openclaw sandbox explain --agent work", "Explain an agent sandbox."],
        ["openclaw sandbox explain --json", "JSON output."],
    ],
};
function createRunner(commandFn) {
    return async (opts) => {
        try {
            await commandFn(opts, runtime_js_1.defaultRuntime);
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(String(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    };
}
// --- Registration ---
function registerSandboxCli(program) {
    const sandbox = program
        .command("sandbox")
        .description("Manage sandbox containers (Docker-based agent isolation)")
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)(SANDBOX_EXAMPLES.main)}\n`)
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/sandbox", "docs.openclaw.ai/cli/sandbox")}\n`)
        .action(() => {
        sandbox.help({ error: true });
    });
    // --- List Command ---
    sandbox
        .command("list")
        .description("List sandbox containers and their status")
        .option("--json", "Output result as JSON", false)
        .option("--browser", "List browser containers only", false)
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)(SANDBOX_EXAMPLES.list)}\n\n${theme_js_1.theme.heading("Output includes:")}\n${theme_js_1.theme.muted("- Container name and status (running/stopped)")}\n${theme_js_1.theme.muted("- Docker image and whether it matches current config")}\n${theme_js_1.theme.muted("- Age (time since creation)")}\n${theme_js_1.theme.muted("- Idle time (time since last use)")}\n${theme_js_1.theme.muted("- Associated session/agent ID")}`)
        .action(createRunner((opts) => (0, sandbox_js_1.sandboxListCommand)({
        browser: Boolean(opts.browser),
        json: Boolean(opts.json),
    }, runtime_js_1.defaultRuntime)));
    // --- Recreate Command ---
    sandbox
        .command("recreate")
        .description("Remove containers to force recreation with updated config")
        .option("--all", "Recreate all sandbox containers", false)
        .option("--session <key>", "Recreate container for specific session")
        .option("--agent <id>", "Recreate containers for specific agent")
        .option("--browser", "Only recreate browser containers", false)
        .option("--force", "Skip confirmation prompt", false)
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)(SANDBOX_EXAMPLES.recreate)}\n\n${theme_js_1.theme.heading("Why use this?")}\n${theme_js_1.theme.muted("After updating Docker images or sandbox configuration, existing containers continue running with old settings.")}\n${theme_js_1.theme.muted("This command removes them so they'll be recreated automatically with current config when next needed.")}\n\n${theme_js_1.theme.heading("Filter options:")}\n${theme_js_1.theme.muted("  --all          Remove all sandbox containers")}\n${theme_js_1.theme.muted("  --session      Remove container for specific session key")}\n${theme_js_1.theme.muted("  --agent        Remove containers for agent (includes agent:id:* variants)")}\n\n${theme_js_1.theme.heading("Modifiers:")}\n${theme_js_1.theme.muted("  --browser      Only affect browser containers (not regular sandbox)")}\n${theme_js_1.theme.muted("  --force        Skip confirmation prompt")}`)
        .action(createRunner((opts) => (0, sandbox_js_1.sandboxRecreateCommand)({
        all: Boolean(opts.all),
        session: opts.session,
        agent: opts.agent,
        browser: Boolean(opts.browser),
        force: Boolean(opts.force),
    }, runtime_js_1.defaultRuntime)));
    // --- Explain Command ---
    sandbox
        .command("explain")
        .description("Explain effective sandbox/tool policy for a session/agent")
        .option("--session <key>", "Session key to inspect (defaults to agent main)")
        .option("--agent <id>", "Agent id to inspect (defaults to derived agent)")
        .option("--json", "Output result as JSON", false)
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)(SANDBOX_EXAMPLES.explain)}\n`)
        .action(createRunner((opts) => (0, sandbox_explain_js_1.sandboxExplainCommand)({
        session: opts.session,
        agent: opts.agent,
        json: Boolean(opts.json),
    }, runtime_js_1.defaultRuntime)));
}
