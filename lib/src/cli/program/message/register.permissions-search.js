"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerMessagePermissionsCommand = registerMessagePermissionsCommand;
exports.registerMessageSearchCommand = registerMessageSearchCommand;
const helpers_js_1 = require("../helpers.js");
function registerMessagePermissionsCommand(message, helpers) {
    helpers
        .withMessageBase(helpers.withRequiredMessageTarget(message.command("permissions").description("Fetch channel permissions")))
        .action(async (opts) => {
        await helpers.runMessageAction("permissions", opts);
    });
}
function registerMessageSearchCommand(message, helpers) {
    helpers
        .withMessageBase(message.command("search").description("Search Discord messages"))
        .requiredOption("--guild-id <id>", "Guild id")
        .requiredOption("--query <text>", "Search query")
        .option("--channel-id <id>", "Channel id")
        .option("--channel-ids <id>", "Channel id (repeat)", helpers_js_1.collectOption, [])
        .option("--author-id <id>", "Author id")
        .option("--author-ids <id>", "Author id (repeat)", helpers_js_1.collectOption, [])
        .option("--limit <n>", "Result limit")
        .action(async (opts) => {
        await helpers.runMessageAction("search", opts);
    });
}
