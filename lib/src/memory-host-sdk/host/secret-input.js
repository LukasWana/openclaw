"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasConfiguredMemorySecretInput = hasConfiguredMemorySecretInput;
exports.resolveMemorySecretInputString = resolveMemorySecretInputString;
const types_secrets_js_1 = require("../../config/types.secrets.js");
function hasConfiguredMemorySecretInput(value) {
    return (0, types_secrets_js_1.hasConfiguredSecretInput)(value);
}
function resolveMemorySecretInputString(params) {
    const { ref } = (0, types_secrets_js_1.resolveSecretInputRef)({ value: params.value });
    if (ref?.source === "env") {
        const envValue = (0, types_secrets_js_1.normalizeSecretInputString)(process.env[ref.id]);
        if (envValue) {
            return envValue;
        }
    }
    return (0, types_secrets_js_1.normalizeResolvedSecretInputString)({
        value: params.value,
        path: params.path,
    });
}
