"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inferParamBFromIdOrName = inferParamBFromIdOrName;
const string_coerce_js_1 = require("./string-coerce.js");
function inferParamBFromIdOrName(text) {
    const raw = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(text);
    const matches = raw.matchAll(/(?:^|[^a-z0-9])[a-z]?(\d+(?:\.\d+)?)b(?:[^a-z0-9]|$)/g);
    let best = null;
    for (const match of matches) {
        const numRaw = match[1];
        if (!numRaw) {
            continue;
        }
        const value = Number(numRaw);
        if (!Number.isFinite(value) || value <= 0) {
            continue;
        }
        if (best === null || value > best) {
            best = value;
        }
    }
    return best;
}
