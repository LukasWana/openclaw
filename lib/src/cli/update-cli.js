"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateWizardCommand = exports.updateStatusCommand = exports.updateCommand = void 0;
exports.registerUpdateCli = registerUpdateCli;
const runtime_js_1 = require("../runtime.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const command_options_js_1 = require("./command-options.js");
const help_format_js_1 = require("./help-format.js");
const status_js_1 = require("./update-cli/status.js");
Object.defineProperty(exports, "updateStatusCommand", { enumerable: true, get: function () { return status_js_1.updateStatusCommand; } });
const update_command_js_1 = require("./update-cli/update-command.js");
Object.defineProperty(exports, "updateCommand", { enumerable: true, get: function () { return update_command_js_1.updateCommand; } });
const wizard_js_1 = require("./update-cli/wizard.js");
Object.defineProperty(exports, "updateWizardCommand", { enumerable: true, get: function () { return wizard_js_1.updateWizardCommand; } });
function inheritedUpdateJson(command) {
    return Boolean((0, command_options_js_1.inheritOptionFromParent)(command, "json"));
}
function inheritedUpdateTimeout(opts, command) {
    const timeout = opts.timeout;
    if (timeout) {
        return timeout;
    }
    return (0, command_options_js_1.inheritOptionFromParent)(command, "timeout");
}
function registerUpdateCli(program) {
    program.enablePositionalOptions();
    const update = program
        .command("update")
        .description("Update OpenClaw and inspect update channel status")
        .option("--json", "Output result as JSON", false)
        .option("--no-restart", "Skip restarting the gateway service after a successful update")
        .option("--dry-run", "Preview update actions without making changes", false)
        .option("--channel <stable|beta|dev>", "Persist update channel (git + npm)")
        .option("--tag <dist-tag|version|spec>", "Override the package target for this update (dist-tag, version, or package spec)")
        .option("--timeout <seconds>", "Timeout for each update step in seconds (default: 1200)")
        .option("--yes", "Skip confirmation prompts (non-interactive)", false)
        .addHelpText("after", () => {
        const examples = [
            ["openclaw update", "Update a source checkout (git)"],
            ["openclaw update --channel beta", "Switch to beta channel (git + npm)"],
            ["openclaw update --channel dev", "Switch to dev channel (git + npm)"],
            ["openclaw update --tag beta", "One-off update to a dist-tag or version"],
            ["openclaw update --tag main", "One-off package install from GitHub main"],
            ["openclaw update --dry-run", "Preview actions without changing anything"],
            ["openclaw update --no-restart", "Update without restarting the service"],
            ["openclaw update --json", "Output result as JSON"],
            ["openclaw update --yes", "Non-interactive (accept downgrade prompts)"],
            ["openclaw update wizard", "Interactive update wizard"],
            ["openclaw --update", "Shorthand for openclaw update"],
        ];
        const fmtExamples = examples
            .map(([cmd, desc]) => `  ${theme_js_1.theme.command(cmd)} ${theme_js_1.theme.muted(`# ${desc}`)}`)
            .join("\n");
        return `
${theme_js_1.theme.heading("What this does:")}
  - Git checkouts: fetches, rebases, installs deps, builds, and runs doctor
  - npm installs: updates via detected package manager

${theme_js_1.theme.heading("Switch channels:")}
  - Use --channel stable|beta|dev to persist the update channel in config
  - Run openclaw update status to see the active channel and source
  - Use --tag <dist-tag|version|spec> for a one-off package update without persisting

${theme_js_1.theme.heading("Non-interactive:")}
  - Use --yes to accept downgrade prompts
  - Combine with --channel/--tag/--restart/--json/--timeout as needed
  - Use --dry-run to preview actions without writing config/installing/restarting

${theme_js_1.theme.heading("Examples:")}
${fmtExamples}

${theme_js_1.theme.heading("Notes:")}
  - Switch channels with --channel stable|beta|dev
  - For global installs: auto-updates via detected package manager when possible (see docs/install/updating.md)
  - Downgrades require confirmation (can break configuration)
  - Skips update if the working directory has uncommitted changes

${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/update", "docs.openclaw.ai/cli/update")}`;
    })
        .action(async (opts) => {
        try {
            await (0, update_command_js_1.updateCommand)({
                json: Boolean(opts.json),
                restart: Boolean(opts.restart),
                dryRun: Boolean(opts.dryRun),
                channel: opts.channel,
                tag: opts.tag,
                timeout: opts.timeout,
                yes: Boolean(opts.yes),
            });
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(String(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    update
        .command("wizard")
        .description("Interactive update wizard")
        .option("--timeout <seconds>", "Timeout for each update step in seconds (default: 1200)")
        .addHelpText("after", `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/update", "docs.openclaw.ai/cli/update")}\n`)
        .action(async (opts, command) => {
        try {
            await (0, wizard_js_1.updateWizardCommand)({
                timeout: inheritedUpdateTimeout(opts, command),
            });
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(String(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    update
        .command("status")
        .description("Show update channel and version status")
        .option("--json", "Output result as JSON", false)
        .option("--timeout <seconds>", "Timeout for update checks in seconds (default: 3)")
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)([
        ["openclaw update status", "Show channel + version status."],
        ["openclaw update status --json", "JSON output."],
        ["openclaw update status --timeout 10", "Custom timeout."],
    ])}\n\n${theme_js_1.theme.heading("Notes:")}\n${theme_js_1.theme.muted("- Shows current update channel (stable/beta/dev) and source")}\n${theme_js_1.theme.muted("- Includes git tag/branch/SHA for source checkouts")}\n\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/update", "docs.openclaw.ai/cli/update")}`)
        .action(async (opts, command) => {
        try {
            await (0, status_js_1.updateStatusCommand)({
                json: Boolean(opts.json) || inheritedUpdateJson(command),
                timeout: inheritedUpdateTimeout(opts, command),
            });
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(String(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
}
