"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerDaemonCli = registerDaemonCli;
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const register_service_commands_js_1 = require("./register-service-commands.js");
function registerDaemonCli(program) {
    const daemon = program
        .command("daemon")
        .description("Manage the Gateway service (launchd/systemd/schtasks)")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/gateway", "docs.openclaw.ai/cli/gateway")}\n`);
    (0, register_service_commands_js_1.addGatewayServiceCommands)(daemon, {
        statusDescription: "Show service install status + probe the Gateway",
    });
}
