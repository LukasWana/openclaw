"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isExpectedResolvedSecretValue = isExpectedResolvedSecretValue;
exports.hasConfiguredPlaintextSecretValue = hasConfiguredPlaintextSecretValue;
exports.assertExpectedResolvedSecretValue = assertExpectedResolvedSecretValue;
const shared_js_1 = require("./shared.js");
function isExpectedResolvedSecretValue(value, expected) {
    if (expected === "string") {
        return (0, shared_js_1.isNonEmptyString)(value);
    }
    return (0, shared_js_1.isNonEmptyString)(value) || (0, shared_js_1.isRecord)(value);
}
function hasConfiguredPlaintextSecretValue(value, expected) {
    if (expected === "string") {
        return (0, shared_js_1.isNonEmptyString)(value);
    }
    return (0, shared_js_1.isNonEmptyString)(value) || ((0, shared_js_1.isRecord)(value) && Object.keys(value).length > 0);
}
function assertExpectedResolvedSecretValue(params) {
    if (!isExpectedResolvedSecretValue(params.value, params.expected)) {
        throw new Error(params.errorMessage);
    }
}
