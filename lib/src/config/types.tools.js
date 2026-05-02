"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TOOLS_BY_SENDER_KEY_TYPES = void 0;
exports.parseToolsBySenderTypedKey = parseToolsBySenderTypedKey;
const string_coerce_js_1 = require("../shared/string-coerce.js");
exports.TOOLS_BY_SENDER_KEY_TYPES = ["id", "e164", "username", "name"];
function parseToolsBySenderTypedKey(rawKey) {
    const trimmed = rawKey.trim();
    if (!trimmed) {
        return undefined;
    }
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    for (const type of exports.TOOLS_BY_SENDER_KEY_TYPES) {
        const prefix = `${type}:`;
        if (!lowered.startsWith(prefix)) {
            continue;
        }
        return {
            type,
            value: trimmed.slice(prefix.length),
        };
    }
    return undefined;
}
