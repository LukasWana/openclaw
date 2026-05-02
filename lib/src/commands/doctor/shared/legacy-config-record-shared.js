"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isRecord = void 0;
exports.cloneRecord = cloneRecord;
exports.ensureRecord = ensureRecord;
exports.hasOwnKey = hasOwnKey;
const utils_js_1 = require("../../../utils.js");
Object.defineProperty(exports, "isRecord", { enumerable: true, get: function () { return utils_js_1.isRecord; } });
function cloneRecord(value) {
    return { ...value };
}
function ensureRecord(target, key) {
    const current = target[key];
    if ((0, utils_js_1.isRecord)(current)) {
        return current;
    }
    const next = {};
    target[key] = next;
    return next;
}
function hasOwnKey(target, key) {
    return Object.prototype.hasOwnProperty.call(target, key);
}
