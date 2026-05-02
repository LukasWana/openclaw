"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerMaintenanceCommands = registerMaintenanceCommands;
const dashboard_js_1 = require("../../commands/dashboard.js");
const doctor_js_1 = require("../../commands/doctor.js");
const reset_js_1 = require("../../commands/reset.js");
const uninstall_js_1 = require("../../commands/uninstall.js");
const runtime_js_1 = require("../../runtime.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const cli_utils_js_1 = require("../cli-utils.js");
function registerMaintenanceCommands(program) {
    program
        .command("doctor")
        .description("Health checks + quick fixes for the gateway and channels")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/doctor", "docs.openclaw.ai/cli/doctor")}\n`)
        .option("--no-workspace-suggestions", "Disable workspace memory system suggestions", false)
        .option("--yes", "Accept defaults without prompting", false)
        .option("--repair", "Apply recommended repairs without prompting", false)
        .option("--fix", "Apply recommended repairs (alias for --repair)", false)
        .option("--force", "Apply aggressive repairs (overwrites custom service config)", false)
        .option("--non-interactive", "Run without prompts (safe migrations only)", false)
        .option("--generate-gateway-token", "Generate and configure a gateway token", false)
        .option("--deep", "Scan system services for extra gateway installs", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, doctor_js_1.doctorCommand)(runtime_js_1.defaultRuntime, {
                workspaceSuggestions: opts.workspaceSuggestions,
                yes: Boolean(opts.yes),
                repair: Boolean(opts.repair) || Boolean(opts.fix),
                force: Boolean(opts.force),
                nonInteractive: Boolean(opts.nonInteractive),
                generateGatewayToken: Boolean(opts.generateGatewayToken),
                deep: Boolean(opts.deep),
            });
            runtime_js_1.defaultRuntime.exit(0);
        });
    });
    program
        .command("dashboard")
        .description("Open the Control UI with your current token")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/dashboard", "docs.openclaw.ai/cli/dashboard")}\n`)
        .option("--no-open", "Print URL but do not launch a browser")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, dashboard_js_1.dashboardCommand)(runtime_js_1.defaultRuntime, {
                noOpen: opts.open === false,
            });
        });
    });
    program
        .command("reset")
        .description("Reset local config/state (keeps the CLI installed)")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/reset", "docs.openclaw.ai/cli/reset")}\n`)
        .option("--scope <scope>", "config|config+creds+sessions|full (default: interactive prompt)")
        .option("--yes", "Skip confirmation prompts", false)
        .option("--non-interactive", "Disable prompts (requires --scope + --yes)", false)
        .option("--dry-run", "Print actions without removing files", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, reset_js_1.resetCommand)(runtime_js_1.defaultRuntime, {
                scope: opts.scope,
                yes: Boolean(opts.yes),
                nonInteractive: Boolean(opts.nonInteractive),
                dryRun: Boolean(opts.dryRun),
            });
        });
    });
    program
        .command("uninstall")
        .description("Uninstall the gateway service + local data (CLI remains)")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/uninstall", "docs.openclaw.ai/cli/uninstall")}\n`)
        .option("--service", "Remove the gateway service", false)
        .option("--state", "Remove state + config", false)
        .option("--workspace", "Remove workspace dirs", false)
        .option("--app", "Remove the macOS app", false)
        .option("--all", "Remove service + state + workspace + app", false)
        .option("--yes", "Skip confirmation prompts", false)
        .option("--non-interactive", "Disable prompts (requires --yes)", false)
        .option("--dry-run", "Print actions without removing files", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, uninstall_js_1.uninstallCommand)(runtime_js_1.defaultRuntime, {
                service: Boolean(opts.service),
                state: Boolean(opts.state),
                workspace: Boolean(opts.workspace),
                app: Boolean(opts.app),
                all: Boolean(opts.all),
                yes: Boolean(opts.yes),
                nonInteractive: Boolean(opts.nonInteractive),
                dryRun: Boolean(opts.dryRun),
            });
        });
    });
}
