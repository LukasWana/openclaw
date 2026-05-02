"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.replaceSensitiveValuesInRaw = replaceSensitiveValuesInRaw;
exports.shouldFallbackToStructuredRawRedaction = shouldFallbackToStructuredRawRedaction;
const node_util_1 = require("node:util");
const json5_1 = __importDefault(require("json5"));
function replaceSensitiveValuesInRaw(params) {
    // Empty string is not a valid replacement token here: replaceAll("", x)
    // matches every character boundary and corrupts the whole raw snapshot.
    const values = [...new Set(params.sensitiveValues)]
        .filter((value) => value !== "")
        .toSorted((a, b) => b.length - a.length);
    let result = params.raw;
    for (const value of values) {
        result = result.replaceAll(value, params.redactedSentinel);
    }
    return result;
}
function shouldFallbackToStructuredRawRedaction(params) {
    try {
        const parsed = json5_1.default.parse(params.redactedRaw);
        const restored = params.restoreParsed(parsed);
        if (!restored.ok) {
            return true;
        }
        return !(0, node_util_1.isDeepStrictEqual)(restored.result, params.originalConfig);
    }
    catch {
        return true;
    }
}
