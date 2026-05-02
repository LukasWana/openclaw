"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateDottedDecimalIPv4Input = validateDottedDecimalIPv4Input;
exports.validateIPv4AddressInput = validateIPv4AddressInput;
const ip_js_1 = require("./ip.js");
function validateDottedDecimalIPv4Input(value) {
    if (!value) {
        return "IP address is required for custom bind mode";
    }
    if ((0, ip_js_1.isCanonicalDottedDecimalIPv4)(value)) {
        return undefined;
    }
    return "Invalid IPv4 address (e.g., 192.168.1.100)";
}
// Backward-compatible alias for callers using the old helper name.
function validateIPv4AddressInput(value) {
    return validateDottedDecimalIPv4Input(value);
}
