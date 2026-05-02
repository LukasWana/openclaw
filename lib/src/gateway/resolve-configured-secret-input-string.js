"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConfiguredSecretInputString = resolveConfiguredSecretInputString;
exports.resolveConfiguredSecretInputWithFallback = resolveConfiguredSecretInputWithFallback;
exports.resolveRequiredConfiguredSecretRefInputString = resolveRequiredConfiguredSecretRefInputString;
const types_secrets_js_1 = require("../config/types.secrets.js");
const ref_contract_js_1 = require("../secrets/ref-contract.js");
const resolve_js_1 = require("../secrets/resolve.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function buildUnresolvedReason(params) {
    if (params.style === "generic") {
        return `${params.path} SecretRef is unresolved (${params.refLabel}).`;
    }
    if (params.kind === "non-string") {
        return `${params.path} SecretRef resolved to a non-string value.`;
    }
    if (params.kind === "empty") {
        return `${params.path} SecretRef resolved to an empty value.`;
    }
    return `${params.path} SecretRef is unresolved (${params.refLabel}).`;
}
async function resolveConfiguredSecretInputString(params) {
    const style = params.unresolvedReasonStyle ?? "generic";
    const { ref } = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: params.value,
        defaults: params.config.secrets?.defaults,
    });
    if (!ref) {
        return { value: (0, string_coerce_js_1.normalizeOptionalString)(params.value) };
    }
    const refLabel = `${ref.source}:${ref.provider}:${ref.id}`;
    try {
        const resolved = await (0, resolve_js_1.resolveSecretRefValues)([ref], {
            config: params.config,
            env: params.env,
        });
        const resolvedValue = resolved.get((0, ref_contract_js_1.secretRefKey)(ref));
        if (typeof resolvedValue !== "string") {
            return {
                unresolvedRefReason: buildUnresolvedReason({
                    path: params.path,
                    style,
                    kind: "non-string",
                    refLabel,
                }),
            };
        }
        const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(resolvedValue);
        if (!trimmed) {
            return {
                unresolvedRefReason: buildUnresolvedReason({
                    path: params.path,
                    style,
                    kind: "empty",
                    refLabel,
                }),
            };
        }
        return { value: trimmed };
    }
    catch {
        return {
            unresolvedRefReason: buildUnresolvedReason({
                path: params.path,
                style,
                kind: "unresolved",
                refLabel,
            }),
        };
    }
}
async function resolveConfiguredSecretInputWithFallback(params) {
    const { ref } = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: params.value,
        defaults: params.config.secrets?.defaults,
    });
    const configValue = !ref ? (0, string_coerce_js_1.normalizeOptionalString)(params.value) : undefined;
    if (configValue) {
        return {
            value: configValue,
            source: "config",
            secretRefConfigured: false,
        };
    }
    if (!ref) {
        const fallback = params.readFallback?.();
        if (fallback) {
            return {
                value: fallback,
                source: "fallback",
                secretRefConfigured: false,
            };
        }
        return { secretRefConfigured: false };
    }
    const resolved = await resolveConfiguredSecretInputString({
        config: params.config,
        env: params.env,
        value: params.value,
        path: params.path,
        unresolvedReasonStyle: params.unresolvedReasonStyle,
    });
    if (resolved.value) {
        return {
            value: resolved.value,
            source: "secretRef",
            secretRefConfigured: true,
        };
    }
    const fallback = params.readFallback?.();
    if (fallback) {
        return {
            value: fallback,
            source: "fallback",
            secretRefConfigured: true,
        };
    }
    return {
        unresolvedRefReason: resolved.unresolvedRefReason,
        secretRefConfigured: true,
    };
}
async function resolveRequiredConfiguredSecretRefInputString(params) {
    const { ref } = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: params.value,
        defaults: params.config.secrets?.defaults,
    });
    if (!ref) {
        return undefined;
    }
    const resolved = await resolveConfiguredSecretInputString({
        config: params.config,
        env: params.env,
        value: params.value,
        path: params.path,
        unresolvedReasonStyle: params.unresolvedReasonStyle,
    });
    if (resolved.value) {
        return resolved.value;
    }
    throw new Error(resolved.unresolvedRefReason ?? `${params.path} resolved to an empty value.`);
}
