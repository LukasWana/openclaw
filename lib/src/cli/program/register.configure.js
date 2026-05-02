"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerConfigureCommand = registerConfigureCommand;
const configure_js_1 = require("../../commands/configure.js");
const runtime_js_1 = require("../../runtime.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const cli_utils_js_1 = require("../cli-utils.js");
function registerConfigureCommand(program) {
    program
        .command("configure")
        .description("Interactive configuration for credentials, channels, gateway, and agent defaults")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/configure", "docs.openclaw.ai/cli/configure")}\n`)
        .option("--section <section>", `Configuration sections (repeatable). Options: ${configure_js_1.CONFIGURE_WIZARD_SECTIONS.join(", ")}`, (value, previous) => [...previous, value], [])
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, configure_js_1.configureCommandFromSectionsArg)(opts.section, runtime_js_1.defaultRuntime);
        });
    });
}
