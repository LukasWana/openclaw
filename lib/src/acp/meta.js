"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readString = readString;
exports.readBool = readBool;
exports.readNumber = readNumber;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function readString(meta, keys) {
    if (!meta) {
        return undefined;
    }
    for (const key of keys) {
        const value = (0, string_coerce_js_1.normalizeOptionalString)(meta[key]);
        if (value) {
            return value;
        }
    }
    return undefined;
}
function readBool(meta, keys) {
    if (!meta) {
        return undefined;
    }
    for (const key of keys) {
        const value = meta[key];
        if (typeof value === "boolean") {
            return value;
        }
    }
    return undefined;
}
function readNumber(meta, keys) {
    if (!meta) {
        return undefined;
    }
    for (const key of keys) {
        const value = meta[key];
        if (typeof value === "number" && Number.isFinite(value)) {
            return value;
        }
    }
    return undefined;
}
