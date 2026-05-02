"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerBackupCommand = registerBackupCommand;
const backup_verify_js_1 = require("../../commands/backup-verify.js");
const backup_js_1 = require("../../commands/backup.js");
const runtime_js_1 = require("../../runtime.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const cli_utils_js_1 = require("../cli-utils.js");
const help_format_js_1 = require("../help-format.js");
function registerBackupCommand(program) {
    const backup = program
        .command("backup")
        .description("Create and verify local backup archives for OpenClaw state")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/backup", "docs.openclaw.ai/cli/backup")}\n`);
    backup
        .command("create")
        .description("Write a backup archive for config, credentials, sessions, and workspaces")
        .option("--output <path>", "Archive path or destination directory")
        .option("--json", "Output JSON", false)
        .option("--dry-run", "Print the backup plan without writing the archive", false)
        .option("--verify", "Verify the archive after writing it", false)
        .option("--only-config", "Back up only the active JSON config file", false)
        .option("--no-include-workspace", "Exclude workspace directories from the backup")
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)([
        ["openclaw backup create", "Create a timestamped backup in the current directory."],
        [
            "openclaw backup create --output ~/Backups",
            "Write the archive into an existing backup directory.",
        ],
        [
            "openclaw backup create --dry-run --json",
            "Preview the archive plan without writing any files.",
        ],
        [
            "openclaw backup create --verify",
            "Create the archive and immediately validate its manifest and payload layout.",
        ],
        [
            "openclaw backup create --no-include-workspace",
            "Back up state/config without agent workspace files.",
        ],
        ["openclaw backup create --only-config", "Back up only the active JSON config file."],
    ])}`)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, backup_js_1.backupCreateCommand)(runtime_js_1.defaultRuntime, {
                output: opts.output,
                json: Boolean(opts.json),
                dryRun: Boolean(opts.dryRun),
                verify: Boolean(opts.verify),
                onlyConfig: Boolean(opts.onlyConfig),
                includeWorkspace: opts.includeWorkspace,
            });
        });
    });
    backup
        .command("verify <archive>")
        .description("Validate a backup archive and its embedded manifest")
        .option("--json", "Output JSON", false)
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)([
        [
            "openclaw backup verify ./2026-03-09T00-00-00.000Z-openclaw-backup.tar.gz",
            "Check that the archive structure and manifest are intact.",
        ],
        [
            "openclaw backup verify ~/Backups/latest.tar.gz --json",
            "Emit machine-readable verification output.",
        ],
    ])}`)
        .action(async (archive, opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, backup_verify_js_1.backupVerifyCommand)(runtime_js_1.defaultRuntime, {
                archive: archive,
                json: Boolean(opts.json),
            });
        });
    });
}
