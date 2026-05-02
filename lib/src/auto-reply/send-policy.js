"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeSendPolicyOverride = normalizeSendPolicyOverride;
exports.parseSendPolicyCommand = parseSendPolicyCommand;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const commands_registry_js_1 = require("./commands-registry.js");
const strip_inbound_meta_js_1 = require("./reply/strip-inbound-meta.js");
function normalizeSendPolicyOverride(raw) {
    const value = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!value) {
        return undefined;
    }
    if (value === "allow" || value === "on") {
        return "allow";
    }
    if (value === "deny" || value === "off") {
        return "deny";
    }
    return undefined;
}
function parseSendPolicyCommand(raw) {
    if (!raw) {
        return { hasCommand: false };
    }
    const trimmed = raw.trim();
    if (!trimmed) {
        return { hasCommand: false };
    }
    const stripped = (0, strip_inbound_meta_js_1.stripInboundMetadata)(trimmed);
    const normalized = (0, commands_registry_js_1.normalizeCommandBody)(stripped);
    const match = normalized.match(/^\/send(?:\s+([a-zA-Z]+))?\s*$/i);
    if (!match) {
        return { hasCommand: false };
    }
    const token = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(match[1]);
    if (!token) {
        return { hasCommand: true };
    }
    if (token === "inherit" || token === "default" || token === "reset") {
        return { hasCommand: true, mode: "inherit" };
    }
    const mode = normalizeSendPolicyOverride(token);
    return { hasCommand: true, mode };
}
