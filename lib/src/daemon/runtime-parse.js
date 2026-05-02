"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseKeyValueOutput = parseKeyValueOutput;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function parseKeyValueOutput(output, separator) {
    const entries = {};
    for (const rawLine of output.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) {
            continue;
        }
        const idx = line.indexOf(separator);
        if (idx <= 0) {
            continue;
        }
        const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(line.slice(0, idx));
        if (!key) {
            continue;
        }
        const value = line.slice(idx + separator.length).trim();
        entries[key] = value;
    }
    return entries;
}
