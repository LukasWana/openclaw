"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.safeEqualSecret = safeEqualSecret;
const node_crypto_1 = require("node:crypto");
function safeEqualSecret(provided, expected) {
    if (typeof provided !== "string" || typeof expected !== "string") {
        return false;
    }
    const hash = (s) => (0, node_crypto_1.createHash)("sha256").update(s).digest();
    return (0, node_crypto_1.timingSafeEqual)(hash(provided), hash(expected));
}
