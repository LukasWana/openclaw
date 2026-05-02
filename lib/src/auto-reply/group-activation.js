"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeGroupActivation = normalizeGroupActivation;
exports.parseActivationCommand = parseActivationCommand;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeGroupActivation(raw) {
    const value = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (value === "mention") {
        return "mention";
    }
    if (value === "always") {
        return "always";
    }
    return undefined;
}
function parseActivationCommand(raw) {
    if (!raw) {
        return { hasCommand: false };
    }
    const trimmed = raw.trim();
    if (!trimmed) {
        return { hasCommand: false };
    }
    const normalized = trimmed.replace(/^\/([^\s:]+)\s*:(.*)$/, (_, cmd, rest) => {
        const trimmedRest = rest.trimStart();
        return trimmedRest ? `/${cmd} ${trimmedRest}` : `/${cmd}`;
    });
    const match = normalized.match(/^\/activation(?:\s+([a-zA-Z]+))?\s*$/i);
    if (!match) {
        return { hasCommand: false };
    }
    const mode = normalizeGroupActivation(match[1]);
    return { hasCommand: true, mode };
}
