"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parsePluginsCommand = parsePluginsCommand;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function parsePluginsCommand(raw) {
    const match = raw.match(/^\/plugins?(?:\s+(.*))?$/i);
    if (!match) {
        return null;
    }
    const tail = (0, string_coerce_js_1.normalizeOptionalString)(match?.[1]) ?? "";
    if (!tail) {
        return { action: "list" };
    }
    const [rawAction, ...rest] = tail.split(/\s+/);
    const action = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(rawAction);
    const name = rest.join(" ").trim();
    if (action === "list") {
        return name
            ? {
                action: "error",
                message: "Usage: /plugins list|inspect|show|get|enable|disable [plugin]",
            }
            : { action: "list" };
    }
    if (action === "inspect" || action === "show" || action === "get") {
        return { action: "inspect", name: name || undefined };
    }
    if (action === "install" || action === "add") {
        if (!name) {
            return {
                action: "error",
                message: "Usage: /plugins install <path|archive|npm-spec|clawhub:pkg>",
            };
        }
        return { action: "install", spec: name };
    }
    if (action === "enable" || action === "disable") {
        if (!name) {
            return {
                action: "error",
                message: `Usage: /plugins ${action} <plugin-id-or-name>`,
            };
        }
        return { action, name };
    }
    return {
        action: "error",
        message: "Usage: /plugins list|inspect|show|get|install|enable|disable [plugin]",
    };
}
