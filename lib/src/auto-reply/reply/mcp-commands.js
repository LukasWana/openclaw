"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseMcpCommand = parseMcpCommand;
const commands_setunset_standard_js_1 = require("./commands-setunset-standard.js");
function parseMcpCommand(raw) {
    return (0, commands_setunset_standard_js_1.parseStandardSetUnsetSlashCommand)({
        raw,
        slash: "/mcp",
        invalidMessage: "Invalid /mcp syntax.",
        usageMessage: "Usage: /mcp show|set|unset",
        onKnownAction: (action, args) => {
            if (action === "show" || action === "get") {
                return { action: "show", name: args || undefined };
            }
            return undefined;
        },
        onSet: (name, value) => ({ action: "set", name, value }),
        onUnset: (name) => ({ action: "unset", name }),
    });
}
