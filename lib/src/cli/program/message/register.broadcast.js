"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerMessageBroadcastCommand = registerMessageBroadcastCommand;
const channel_target_js_1 = require("../../../infra/outbound/channel-target.js");
function registerMessageBroadcastCommand(message, helpers) {
    helpers
        .withMessageBase(message.command("broadcast").description("Broadcast a message to multiple targets"))
        .requiredOption("--targets <target...>", channel_target_js_1.CHANNEL_TARGETS_DESCRIPTION)
        .option("--message <text>", "Message to send")
        .option("--media <url>", "Media URL")
        .action(async (options) => {
        await helpers.runMessageAction("broadcast", options);
    });
}
