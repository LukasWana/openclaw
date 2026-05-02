"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ENV_SECRET_REF_ID_RE = exports.DEFAULT_SECRET_PROVIDER_ALIAS = void 0;
exports.isValidEnvSecretRefId = isValidEnvSecretRefId;
exports.isSecretRef = isSecretRef;
exports.parseEnvTemplateSecretRef = parseEnvTemplateSecretRef;
exports.coerceSecretRef = coerceSecretRef;
exports.hasConfiguredSecretInput = hasConfiguredSecretInput;
exports.normalizeSecretInputString = normalizeSecretInputString;
exports.assertSecretInputResolved = assertSecretInputResolved;
exports.resolveSecretInputString = resolveSecretInputString;
exports.normalizeResolvedSecretInputString = normalizeResolvedSecretInputString;
exports.resolveSecretInputRef = resolveSecretInputRef;
const utils_js_1 = require("../utils.js");
exports.DEFAULT_SECRET_PROVIDER_ALIAS = "default"; // pragma: allowlist secret
exports.ENV_SECRET_REF_ID_RE = /^[A-Z][A-Z0-9_]{0,127}$/;
const ENV_SECRET_TEMPLATE_RE = /^\$\{([A-Z][A-Z0-9_]{0,127})\}$/;
function isValidEnvSecretRefId(value) {
    return exports.ENV_SECRET_REF_ID_RE.test(value);
}
function isSecretRef(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return false;
    }
    if (Object.keys(value).length !== 3) {
        return false;
    }
    return ((value.source === "env" || value.source === "file" || value.source === "exec") &&
        typeof value.provider === "string" &&
        value.provider.trim().length > 0 &&
        typeof value.id === "string" &&
        value.id.trim().length > 0);
}
function isLegacySecretRefWithoutProvider(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return false;
    }
    return ((value.source === "env" || value.source === "file" || value.source === "exec") &&
        typeof value.id === "string" &&
        value.id.trim().length > 0 &&
        value.provider === undefined);
}
function parseEnvTemplateSecretRef(value, provider = exports.DEFAULT_SECRET_PROVIDER_ALIAS) {
    if (typeof value !== "string") {
        return null;
    }
    const match = ENV_SECRET_TEMPLATE_RE.exec(value.trim());
    if (!match) {
        return null;
    }
    return {
        source: "env",
        provider: provider.trim() || exports.DEFAULT_SECRET_PROVIDER_ALIAS,
        id: match[1],
    };
}
function coerceSecretRef(value, defaults) {
    if (isSecretRef(value)) {
        return value;
    }
    if (isLegacySecretRefWithoutProvider(value)) {
        const provider = value.source === "env"
            ? (defaults?.env ?? exports.DEFAULT_SECRET_PROVIDER_ALIAS)
            : value.source === "file"
                ? (defaults?.file ?? exports.DEFAULT_SECRET_PROVIDER_ALIAS)
                : (defaults?.exec ?? exports.DEFAULT_SECRET_PROVIDER_ALIAS);
        return {
            source: value.source,
            provider,
            id: value.id,
        };
    }
    const envTemplate = parseEnvTemplateSecretRef(value, defaults?.env);
    if (envTemplate) {
        return envTemplate;
    }
    return null;
}
function hasConfiguredSecretInput(value, defaults) {
    if (normalizeSecretInputString(value)) {
        return true;
    }
    return coerceSecretRef(value, defaults) !== null;
}
function normalizeSecretInputString(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}
function formatSecretRefLabel(ref) {
    return `${ref.source}:${ref.provider}:${ref.id}`;
}
function createUnresolvedSecretInputError(params) {
    return new Error(`${params.path}: unresolved SecretRef "${formatSecretRefLabel(params.ref)}". Resolve this command against an active gateway runtime snapshot before reading it.`);
}
function assertSecretInputResolved(params) {
    const { ref } = resolveSecretInputRef({
        value: params.value,
        refValue: params.refValue,
        defaults: params.defaults,
    });
    if (!ref) {
        return;
    }
    throw createUnresolvedSecretInputError({ path: params.path, ref });
}
function resolveSecretInputString(params) {
    const normalized = normalizeSecretInputString(params.value);
    if (normalized) {
        return {
            status: "available",
            value: normalized,
            ref: null,
        };
    }
    const { ref } = resolveSecretInputRef({
        value: params.value,
        refValue: params.refValue,
        defaults: params.defaults,
    });
    if (!ref) {
        return {
            status: "missing",
            value: undefined,
            ref: null,
        };
    }
    if ((params.mode ?? "strict") === "strict") {
        throw createUnresolvedSecretInputError({ path: params.path, ref });
    }
    return {
        status: "configured_unavailable",
        value: undefined,
        ref,
    };
}
function normalizeResolvedSecretInputString(params) {
    const resolved = resolveSecretInputString({
        ...params,
        mode: "strict",
    });
    if (resolved.status === "available") {
        return resolved.value;
    }
    return undefined;
}
function resolveSecretInputRef(params) {
    const explicitRef = coerceSecretRef(params.refValue, params.defaults);
    const inlineRef = explicitRef ? null : coerceSecretRef(params.value, params.defaults);
    return {
        explicitRef,
        inlineRef,
        ref: explicitRef ?? inlineRef,
    };
}
