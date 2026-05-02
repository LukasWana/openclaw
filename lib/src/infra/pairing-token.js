"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAIRING_TOKEN_BYTES = void 0;
exports.generatePairingToken = generatePairingToken;
exports.verifyPairingToken = verifyPairingToken;
const node_crypto_1 = require("node:crypto");
const secret_equal_js_1 = require("../security/secret-equal.js");
exports.PAIRING_TOKEN_BYTES = 32;
function generatePairingToken() {
    return (0, node_crypto_1.randomBytes)(exports.PAIRING_TOKEN_BYTES).toString("base64url");
}
function verifyPairingToken(provided, expected) {
    if (provided.trim().length === 0 || expected.trim().length === 0) {
        return false;
    }
    return (0, secret_equal_js_1.safeEqualSecret)(provided, expected);
}
