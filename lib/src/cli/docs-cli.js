"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerDocsCli = registerDocsCli;
const docs_js_1 = require("../commands/docs.js");
const runtime_js_1 = require("../runtime.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const cli_utils_js_1 = require("./cli-utils.js");
function registerDocsCli(program) {
    program
        .command("docs")
        .description("Search the live OpenClaw docs")
        .argument("[query...]", "Search query")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/docs", "docs.openclaw.ai/cli/docs")}\n`)
        .action(async (queryParts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            await (0, docs_js_1.docsSearchCommand)(queryParts, runtime_js_1.defaultRuntime);
        });
    });
}
