"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSecretRefShape = isSecretRefShape;
exports.redactSecretRefId = redactSecretRefId;
function isSecretRefShape(value) {
    return typeof value.source === "string" && typeof value.id === "string";
}
function redactSecretRefId(params) {
    const { value, values, redactedSentinel, isEnvVarPlaceholder } = params;
    const redacted = { ...value };
    if (!isEnvVarPlaceholder(value.id)) {
        values.push(value.id);
        redacted.id = redactedSentinel;
    }
    return redacted;
}
