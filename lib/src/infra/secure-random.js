"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateSecureUuid = generateSecureUuid;
exports.generateSecureToken = generateSecureToken;
exports.generateSecureHex = generateSecureHex;
exports.generateSecureFraction = generateSecureFraction;
exports.generateSecureInt = generateSecureInt;
const node_crypto_1 = require("node:crypto");
function generateSecureUuid() {
    return (0, node_crypto_1.randomUUID)();
}
function generateSecureToken(bytes = 16) {
    return (0, node_crypto_1.randomBytes)(bytes).toString("base64url");
}
function generateSecureHex(bytes = 16) {
    return (0, node_crypto_1.randomBytes)(bytes).toString("hex");
}
/** Returns a cryptographically secure fraction in the range [0, 1). */
function generateSecureFraction() {
    return (0, node_crypto_1.randomBytes)(4).readUInt32BE(0) / 4294967296;
}
function generateSecureInt(a, b) {
    return typeof b === "number" ? (0, node_crypto_1.randomInt)(a, b) : (0, node_crypto_1.randomInt)(a);
}
