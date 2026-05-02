"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sniffMimeFromBase64 = sniffMimeFromBase64;
const mime_js_1 = require("./mime.js");
async function sniffMimeFromBase64(base64) {
    const trimmed = base64.trim();
    if (!trimmed) {
        return undefined;
    }
    const take = Math.min(256, trimmed.length);
    const sliceLen = take - (take % 4);
    if (sliceLen < 8) {
        return undefined;
    }
    try {
        const head = Buffer.from(trimmed.slice(0, sliceLen), "base64");
        return await (0, mime_js_1.detectMime)({ buffer: head });
    }
    catch {
        return undefined;
    }
}
