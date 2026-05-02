"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.configureProgramHelp = configureProgramHelp;
const git_commit_js_1 = require("../../infra/git-commit.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const utils_js_1 = require("../../utils.js");
const argv_js_1 = require("../argv.js");
const banner_js_1 = require("../banner.js");
const cli_name_js_1 = require("../cli-name.js");
const log_level_option_js_1 = require("../log-level-option.js");
const core_command_descriptors_js_1 = require("./core-command-descriptors.js");
const subcli_descriptors_js_1 = require("./subcli-descriptors.js");
const CLI_NAME = (0, cli_name_js_1.resolveCliName)();
const CLI_NAME_PATTERN = (0, utils_js_1.escapeRegExp)(CLI_NAME);
const ROOT_COMMANDS_WITH_SUBCOMMANDS = new Set([
    ...(0, core_command_descriptors_js_1.getCoreCliCommandsWithSubcommands)(),
    ...(0, subcli_descriptors_js_1.getSubCliCommandsWithSubcommands)(),
]);
const ROOT_COMMANDS_HINT = "Hint: commands suffixed with * have subcommands. Run <command> --help for details.";
const EXAMPLES = [
    ["openclaw models --help", "Show detailed help for the models command."],
    [
        "openclaw channels login --verbose",
        "Link personal WhatsApp Web and show QR + connection logs.",
    ],
    [
        'openclaw message send --target +15555550123 --message "Hi" --json',
        "Send via your web session and print JSON result.",
    ],
    ["openclaw gateway --port 18789", "Run the WebSocket Gateway locally."],
    ["openclaw --dev gateway", "Run a dev Gateway (isolated state/config) on ws://127.0.0.1:19001."],
    ["openclaw gateway --force", "Kill anything bound to the default gateway port, then start it."],
    ["openclaw gateway ...", "Gateway control via WebSocket."],
    [
        'openclaw agent --to +15555550123 --message "Run summary" --deliver',
        "Talk directly to the agent using the Gateway; optionally send the WhatsApp reply.",
    ],
    [
        'openclaw message send --channel telegram --target @mychat --message "Hi"',
        "Send via your Telegram bot.",
    ],
];
function configureProgramHelp(program, ctx) {
    program
        .name(CLI_NAME)
        .description("")
        .version(ctx.programVersion)
        .option("--container <name>", "Run the CLI inside a running Podman/Docker container named <name> (default: env OPENCLAW_CONTAINER)")
        .option("--dev", "Dev profile: isolate state under ~/.openclaw-dev, default gateway port 19001, and shift derived ports (browser/canvas)")
        .option("--profile <name>", "Use a named profile (isolates OPENCLAW_STATE_DIR/OPENCLAW_CONFIG_PATH under ~/.openclaw-<name>)")
        .option("--log-level <level>", `Global log level override for file + console (${log_level_option_js_1.CLI_LOG_LEVEL_VALUES})`, log_level_option_js_1.parseCliLogLevelOption);
    program.option("--no-color", "Disable ANSI colors", false);
    program.helpOption("-h, --help", "Display help for command");
    program.helpCommand("help [command]", "Display help for command");
    program.configureHelp({
        // sort options and subcommands alphabetically
        sortSubcommands: true,
        sortOptions: true,
        optionTerm: (option) => theme_js_1.theme.option(option.flags),
        subcommandTerm: (cmd) => {
            const isRootCommand = cmd.parent === program;
            const hasSubcommands = isRootCommand && ROOT_COMMANDS_WITH_SUBCOMMANDS.has(cmd.name());
            return theme_js_1.theme.command(hasSubcommands ? `${cmd.name()} *` : cmd.name());
        },
    });
    const formatHelpOutput = (str) => {
        let output = str;
        const isRootHelp = new RegExp(`^Usage:\\s+${CLI_NAME_PATTERN}\\s+\\[options\\]\\s+\\[command\\]\\s*$`, "m").test(output);
        if (isRootHelp && /^Commands:/m.test(output)) {
            output = output.replace(/^Commands:/m, `Commands:\n  ${theme_js_1.theme.muted(ROOT_COMMANDS_HINT)}`);
        }
        return output
            .replace(/^Usage:/gm, theme_js_1.theme.heading("Usage:"))
            .replace(/^Options:/gm, theme_js_1.theme.heading("Options:"))
            .replace(/^Commands:/gm, theme_js_1.theme.heading("Commands:"));
    };
    program.configureOutput({
        writeOut: (str) => {
            process.stdout.write(formatHelpOutput(str));
        },
        writeErr: (str) => {
            process.stderr.write(formatHelpOutput(str));
        },
        outputError: (str, write) => write(theme_js_1.theme.error(str)),
    });
    if ((0, argv_js_1.hasFlag)(process.argv, "-V") ||
        (0, argv_js_1.hasFlag)(process.argv, "--version") ||
        (0, argv_js_1.hasRootVersionAlias)(process.argv)) {
        const commit = (0, git_commit_js_1.resolveCommitHash)({ moduleUrl: import.meta.url });
        console.log(commit ? `OpenClaw ${ctx.programVersion} (${commit})` : `OpenClaw ${ctx.programVersion}`);
        process.exit(0);
    }
    program.addHelpText("beforeAll", () => {
        if ((0, banner_js_1.hasEmittedCliBanner)()) {
            return "";
        }
        const rich = (0, theme_js_1.isRich)();
        const line = (0, banner_js_1.formatCliBannerLine)(ctx.programVersion, { richTty: rich });
        return `\n${line}\n`;
    });
    const fmtExamples = EXAMPLES.map(([cmd, desc]) => `  ${theme_js_1.theme.command((0, cli_name_js_1.replaceCliName)(cmd, CLI_NAME))}\n    ${theme_js_1.theme.muted(desc)}`).join("\n");
    program.addHelpText("afterAll", ({ command }) => {
        if (command !== program) {
            return "";
        }
        const docs = (0, links_js_1.formatDocsLink)("/cli", "docs.openclaw.ai/cli");
        return `\n${theme_js_1.theme.heading("Examples:")}\n${fmtExamples}\n\n${theme_js_1.theme.muted("Docs:")} ${docs}\n`;
    });
}
