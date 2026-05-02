"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseStandardSetUnsetSlashCommand = parseStandardSetUnsetSlashCommand;
const commands_setunset_js_1 = require("./commands-setunset.js");
function parseStandardSetUnsetSlashCommand(params) {
    return (0, commands_setunset_js_1.parseSlashCommandWithSetUnset)({
        raw: params.raw,
        slash: params.slash,
        invalidMessage: params.invalidMessage,
        usageMessage: params.usageMessage,
        onKnownAction: params.onKnownAction,
        onSet: params.onSet ?? ((path, value) => ({ action: "set", path, value })),
        onUnset: params.onUnset ?? ((path) => ({ action: "unset", path })),
        onError: params.onError ?? ((message) => ({ action: "error", message })),
    });
}
