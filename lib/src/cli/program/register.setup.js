"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerSetupCommand = registerSetupCommand;
const onboard_js_1 = require("../../commands/onboard.js");
const setup_js_1 = require("../../commands/setup.js");
const runtime_js_1 = require("../../runtime.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const cli_utils_js_1 = require("../cli-utils.js");
const command_options_js_1 = require("../command-options.js");
function registerSetupCommand(program) {
    program
        .command("setup")
        .description("Initialize the active OpenClaw config and agent workspace")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/setup", "docs.openclaw.ai/cli/setup")}\n`)
        .option("--workspace <dir>", "Agent workspace directory (default: ~/.openclaw/workspace; stored as agents.defaults.workspace)")
        .option("--wizard", "Run interactive onboarding", false)
        .option("--non-interactive", "Run onboarding without prompts", false)
        .option("--mode <mode>", "Onboard mode: local|remote")
        .option("--remote-url <url>", "Remote Gateway WebSocket URL")
        .option("--remote-token <token>", "Remote Gateway token (optional)")
        .action(async (opts, command) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            const hasWizardFlags = (0, command_options_js_1.hasExplicitOptions)(command, [
                "wizard",
                "nonInteractive",
                "mode",
                "remoteUrl",
                "remoteToken",
            ]);
            if (opts.wizard || hasWizardFlags) {
                await (0, onboard_js_1.setupWizardCommand)({
                    workspace: opts.workspace,
                    nonInteractive: Boolean(opts.nonInteractive),
                    mode: opts.mode,
                    remoteUrl: opts.remoteUrl,
                    remoteToken: opts.remoteToken,
                }, runtime_js_1.defaultRuntime);
                return;
            }
            await (0, setup_js_1.setupCommand)({ workspace: opts.workspace }, runtime_js_1.defaultRuntime);
        });
    });
}
