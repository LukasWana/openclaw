"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isBlockedObjectKey = isBlockedObjectKey;
const BLOCKED_OBJECT_KEYS = new Set(["__proto__", "prototype", "constructor"]);
function isBlockedObjectKey(key) {
    return BLOCKED_OBJECT_KEYS.has(key);
}
