"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildPairingReply = buildPairingReply;
const command_format_js_1 = require("../cli/command-format.js");
function buildPairingReply(params) {
    const { channel, idLine, code } = params;
    const approveCommand = (0, command_format_js_1.formatCliCommand)(`openclaw pairing approve ${channel} ${code}`);
    return [
        "OpenClaw: access not configured.",
        "",
        idLine,
        "Pairing code:",
        "```",
        code,
        "```",
        "",
        "Ask the bot owner to approve with:",
        (0, command_format_js_1.formatCliCommand)(`openclaw pairing approve ${channel} ${code}`),
        "```",
        approveCommand,
        "```",
    ].join("\n");
}
