"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerCronCli = registerCronCli;
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const register_cron_add_js_1 = require("./register.cron-add.js");
const register_cron_edit_js_1 = require("./register.cron-edit.js");
const register_cron_simple_js_1 = require("./register.cron-simple.js");
function registerCronCli(program) {
    const cron = program
        .command("cron")
        .description("Manage cron jobs (via Gateway)")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/cron", "docs.openclaw.ai/cli/cron")}\n${theme_js_1.theme.muted("Upgrade tip:")} run \`openclaw doctor --fix\` to normalize legacy cron job storage.\n`);
    (0, register_cron_add_js_1.registerCronStatusCommand)(cron);
    (0, register_cron_add_js_1.registerCronListCommand)(cron);
    (0, register_cron_add_js_1.registerCronAddCommand)(cron);
    (0, register_cron_simple_js_1.registerCronSimpleCommands)(cron);
    (0, register_cron_edit_js_1.registerCronEditCommand)(cron);
}
