"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerClawbotCli = registerClawbotCli;
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const qr_cli_js_1 = require("./qr-cli.js");
function registerClawbotCli(program) {
    const clawbot = program
        .command("clawbot")
        .description("Legacy clawbot command aliases")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/clawbot", "docs.openclaw.ai/cli/clawbot")}\n`);
    (0, qr_cli_js_1.registerQrCli)(clawbot);
}
