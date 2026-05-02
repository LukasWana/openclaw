"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseConfigCommand = parseConfigCommand;
const commands_setunset_standard_js_1 = require("./commands-setunset-standard.js");
function parseConfigCommand(raw) {
    return (0, commands_setunset_standard_js_1.parseStandardSetUnsetSlashCommand)({
        raw,
        slash: "/config",
        invalidMessage: "Invalid /config syntax.",
        usageMessage: "Usage: /config show|set|unset",
        onKnownAction: (action, args) => {
            if (action === "show" || action === "get") {
                return { action: "show", path: args || undefined };
            }
            return undefined;
        },
    });
}
