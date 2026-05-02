"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.jsonUtf8Bytes = jsonUtf8Bytes;
function jsonUtf8Bytes(value) {
    try {
        return Buffer.byteLength(JSON.stringify(value), "utf8");
    }
    catch {
        return Buffer.byteLength(String(value), "utf8");
    }
}
