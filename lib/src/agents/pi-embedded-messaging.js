"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isMessagingTool = isMessagingTool;
exports.isMessagingToolSendAction = isMessagingToolSendAction;
const index_js_1 = require("../channels/plugins/index.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const CORE_MESSAGING_TOOLS = new Set(["sessions_send", "message"]);
// Provider docking: any plugin with `actions` opts into messaging tool handling.
function isMessagingTool(toolName) {
    if (CORE_MESSAGING_TOOLS.has(toolName)) {
        return true;
    }
    const providerId = (0, index_js_1.normalizeChannelId)(toolName);
    return Boolean(providerId && (0, index_js_1.getChannelPlugin)(providerId)?.actions);
}
function isMessagingToolSendAction(toolName, args) {
    const action = (0, string_coerce_js_1.normalizeOptionalString)(args.action) ?? "";
    if (toolName === "sessions_send") {
        return true;
    }
    if (toolName === "message") {
        return action === "send" || action === "thread-reply";
    }
    const providerId = (0, index_js_1.normalizeChannelId)(toolName);
    if (!providerId) {
        return false;
    }
    const plugin = (0, index_js_1.getChannelPlugin)(providerId);
    if (!plugin?.actions?.extractToolSend) {
        return false;
    }
    return Boolean(plugin.actions.extractToolSend({ args })?.to);
}
