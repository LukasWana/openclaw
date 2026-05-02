"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSnakeCaseParamKey = resolveSnakeCaseParamKey;
exports.readSnakeCaseParamRaw = readSnakeCaseParamRaw;
const string_coerce_js_1 = require("./shared/string-coerce.js");
function toSnakeCaseKey(key) {
    const snakeKey = key
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
        .replace(/([a-z0-9])([A-Z])/g, "$1_$2");
    return (0, string_coerce_js_1.lowercasePreservingWhitespace)(snakeKey);
}
function resolveSnakeCaseParamKey(params, key) {
    if (Object.hasOwn(params, key)) {
        return key;
    }
    const snakeKey = toSnakeCaseKey(key);
    if (snakeKey !== key && Object.hasOwn(params, snakeKey)) {
        return snakeKey;
    }
    return undefined;
}
function readSnakeCaseParamRaw(params, key) {
    const resolvedKey = resolveSnakeCaseParamKey(params, key);
    if (resolvedKey) {
        return params[resolvedKey];
    }
    return undefined;
}
