"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXEC_SECRET_REF_ID_JSON_SCHEMA_PATTERN = exports.FILE_SECRET_REF_ID_PATTERN = exports.SINGLE_VALUE_FILE_REF_ID = exports.SECRET_PROVIDER_ALIAS_PATTERN = void 0;
exports.secretRefKey = secretRefKey;
exports.resolveDefaultSecretProviderAlias = resolveDefaultSecretProviderAlias;
exports.isValidFileSecretRefId = isValidFileSecretRefId;
exports.isValidSecretProviderAlias = isValidSecretProviderAlias;
exports.validateExecSecretRefId = validateExecSecretRefId;
exports.isValidExecSecretRefId = isValidExecSecretRefId;
exports.formatExecSecretRefIdValidationMessage = formatExecSecretRefIdValidationMessage;
const types_secrets_js_1 = require("../config/types.secrets.js");
const FILE_SECRET_REF_SEGMENT_PATTERN = /^(?:[^~]|~0|~1)*$/;
exports.SECRET_PROVIDER_ALIAS_PATTERN = /^[a-z][a-z0-9_-]{0,63}$/;
const EXEC_SECRET_REF_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,255}$/;
exports.SINGLE_VALUE_FILE_REF_ID = "value";
exports.FILE_SECRET_REF_ID_PATTERN = /^(?:value|\/(?:[^~]|~0|~1)*(?:\/(?:[^~]|~0|~1)*)*)$/;
exports.EXEC_SECRET_REF_ID_JSON_SCHEMA_PATTERN = "^(?!.*(?:^|/)\\.{1,2}(?:/|$))[A-Za-z0-9][A-Za-z0-9._:/-]{0,255}$";
function secretRefKey(ref) {
    return `${ref.source}:${ref.provider}:${ref.id}`;
}
function resolveDefaultSecretProviderAlias(config, source, options) {
    const configured = source === "env"
        ? config.secrets?.defaults?.env
        : source === "file"
            ? config.secrets?.defaults?.file
            : config.secrets?.defaults?.exec;
    if (configured?.trim()) {
        return configured.trim();
    }
    if (options?.preferFirstProviderForSource) {
        const providers = config.secrets?.providers;
        if (providers) {
            for (const [providerName, provider] of Object.entries(providers)) {
                if (provider?.source === source) {
                    return providerName;
                }
            }
        }
    }
    return types_secrets_js_1.DEFAULT_SECRET_PROVIDER_ALIAS;
}
function isValidFileSecretRefId(value) {
    if (value === exports.SINGLE_VALUE_FILE_REF_ID) {
        return true;
    }
    if (!value.startsWith("/")) {
        return false;
    }
    return value
        .slice(1)
        .split("/")
        .every((segment) => FILE_SECRET_REF_SEGMENT_PATTERN.test(segment));
}
function isValidSecretProviderAlias(value) {
    return exports.SECRET_PROVIDER_ALIAS_PATTERN.test(value);
}
function validateExecSecretRefId(value) {
    if (!EXEC_SECRET_REF_ID_PATTERN.test(value)) {
        return { ok: false, reason: "pattern" };
    }
    for (const segment of value.split("/")) {
        if (segment === "." || segment === "..") {
            return { ok: false, reason: "traversal-segment" };
        }
    }
    return { ok: true };
}
function isValidExecSecretRefId(value) {
    return validateExecSecretRefId(value).ok;
}
function formatExecSecretRefIdValidationMessage() {
    return [
        "Exec secret reference id must match /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,255}$/",
        'and must not include "." or ".." path segments',
        '(example: "vault/openai/api-key").',
    ].join(" ");
}
