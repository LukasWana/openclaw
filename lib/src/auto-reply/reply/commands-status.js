"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildStatusText = void 0;
exports.buildStatusReply = buildStatusReply;
const globals_js_1 = require("../../globals.js");
const status_text_js_1 = require("../../status/status-text.js");
var status_text_js_2 = require("../../status/status-text.js");
Object.defineProperty(exports, "buildStatusText", { enumerable: true, get: function () { return status_text_js_2.buildStatusText; } });
async function buildStatusReply(params) {
    const { command } = params;
    if (!command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /status from unauthorized sender: ${command.senderId || "<unknown>"}`);
        return undefined;
    }
    return {
        text: await (0, status_text_js_1.buildStatusText)({
            ...params,
            statusChannel: command.channel,
        }),
    };
}
