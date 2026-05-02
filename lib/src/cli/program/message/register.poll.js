"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerMessagePollCommand = registerMessagePollCommand;
const helpers_js_1 = require("../helpers.js");
function registerMessagePollCommand(message, helpers) {
    helpers
        .withMessageBase(helpers.withRequiredMessageTarget(message.command("poll").description("Send a poll")))
        .requiredOption("--poll-question <text>", "Poll question")
        .option("--poll-option <choice>", "Poll option (repeat 2-12 times)", helpers_js_1.collectOption, [])
        .option("--poll-multi", "Allow multiple selections", false)
        .option("--poll-duration-hours <n>", "Poll duration in hours (Discord)")
        .option("--poll-duration-seconds <n>", "Poll duration in seconds (Telegram; 5-600)")
        .option("--poll-anonymous", "Send an anonymous poll (Telegram)", false)
        .option("--poll-public", "Send a non-anonymous poll (Telegram)", false)
        .option("-m, --message <text>", "Optional message body")
        .option("--silent", "Send poll silently without notification (Telegram + Discord where supported)", false)
        .option("--thread-id <id>", "Thread id (Telegram forum topic / Slack thread ts)")
        .action(async (opts) => {
        await helpers.runMessageAction("poll", opts);
    });
}
