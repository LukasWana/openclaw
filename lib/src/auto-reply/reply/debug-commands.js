"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseDebugCommand = parseDebugCommand;
const commands_setunset_standard_js_1 = require("./commands-setunset-standard.js");
function parseDebugCommand(raw) {
    return (0, commands_setunset_standard_js_1.parseStandardSetUnsetSlashCommand)({
        raw,
        slash: "/debug",
        invalidMessage: "Invalid /debug syntax.",
        usageMessage: "Usage: /debug show|set|unset|reset",
        onKnownAction: (action) => {
            if (action === "show") {
                return { action: "show" };
            }
            if (action === "reset") {
                return { action: "reset" };
            }
            return undefined;
        },
    });
}
