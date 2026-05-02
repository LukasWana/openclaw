"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isBtwRequestText = isBtwRequestText;
exports.extractBtwQuestion = extractBtwQuestion;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const commands_registry_js_1 = require("../commands-registry.js");
const BTW_COMMAND_RE = /^\/btw(?::|\s|$)/i;
function isBtwRequestText(text, options) {
    if (!text) {
        return false;
    }
    const normalized = (0, commands_registry_js_1.normalizeCommandBody)(text, options).trim();
    return BTW_COMMAND_RE.test(normalized);
}
function extractBtwQuestion(text, options) {
    if (!text) {
        return null;
    }
    const normalized = (0, commands_registry_js_1.normalizeCommandBody)(text, options).trim();
    const match = normalized.match(/^\/btw(?:\s+(.*))?$/i);
    if (!match) {
        return null;
    }
    return (0, string_coerce_js_1.normalizeOptionalString)(match[1]) ?? "";
}
